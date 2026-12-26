import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

const script = fileURLToPath(import.meta.url);
const repo = 'bropines/kemono-download-button';
const gist = 'https://gist.github.com/d95924125e05f376d5bab737e1ed7463.git';
const file = 'kemono-download-button.user.js';
const asset = 'kemono-download-button.gist.user.js';
const tagPattern = /^v\d+\.\d+\.\d+$/;
const options = { windowsHide: true, timeout: 90000, encoding: 'utf8' };
const localGit = (...args) => execFileSync('git', args, options).trim();

function installHook() {
  const hooks = path.resolve(localGit('rev-parse', '--git-path', 'hooks'));
  if (path.resolve(localGit('rev-parse', '--git-common-dir'), 'hooks') !== hooks)
    throw new Error('Custom hooks directory. Keep existing hooks and run the publisher manually.');
  fs.mkdirSync(hooks, { recursive: true });
  const hook = path.join(hooks, 'pre-push');
  const marker = '# kdl-gist-mirror';
  if (fs.existsSync(hook) && !fs.readFileSync(hook, 'utf8').startsWith('#!/bin/sh\n' + marker + '\n'))
    throw new Error('Existing pre-push hook left intact');
  // Run a trusted copy outside the checkout, even when pushing another branch.
  fs.copyFileSync(script, path.join(hooks, 'kdl-gist.mjs'));
  const node = process.execPath.replaceAll('\\', '/').replaceAll("'", "'\\''");
  fs.writeFileSync(hook, [
    '#!/bin/sh', marker,
    "if command -v node >/dev/null 2>&1; then runtime=node; else runtime='" + node + "'; fi",
    '"$runtime" "$(dirname "$0")/kdl-gist.mjs" --pre-push "$2" || echo "Gist watcher unavailable" >&2',
    'exit 0', '',
  ].join('\n'), { mode: 0o755 });
  console.log('Installed ' + hook);
}

function onPush(remote) {
  if (!['https://github.com/', 'git@github.com:', 'ssh://git@github.com/'].some(prefix => remote.replace(/\.git$/, '') === prefix + repo)) return;
  for (const line of fs.readFileSync(0, 'utf8').split(/\r?\n/)) {
    const [, sha, ref] = line.split(' ');
    const tag = ref?.replace(/^refs\/tags\//, '');
    if (!ref?.startsWith('refs/tags/') || !tagPattern.test(tag) || /^0+$/.test(sha)) continue;
    const log = fs.openSync(path.join(path.dirname(script), 'kdl-gist.log'), 'a');
    const child = spawn(process.execPath, [script, '--wait', tag], {
      detached: true, windowsHide: true, stdio: ['ignore', log, log],
    });
    fs.closeSync(log);
    child.unref();
    console.log('Waiting for release ' + tag + ' in the background. See .git/hooks/kdl-gist.log');
  }
}

// Only publish the official release asset. Never mirror an unpushed local build,
// a failed tag push, a draft, or an older release that finished out of order.
async function released(tag) {
  console.log(new Date().toISOString(), tag ?? 'latest');
  const deadline = Date.now() + (tag ? 15 * 60_000 : 0);
  do {
    if (tag) await sleep(20000);
    try {
      const response = await fetch('https://api.github.com/repos/' + repo + '/releases/latest', {
        headers: { 'User-Agent': 'kdl-gist-mirror' }, signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error('GitHub release lookup: ' + response.status);
      const latest = await response.json();
      if (tag && latest.tag_name !== tag) {
        continue;
      }
      const item = latest.assets.find(a => a.name === asset);
      const version = latest.tag_name;
      if (!tagPattern.test(version) || !item) throw new Error('Missing release build');
      const url = 'https://github.com/' + repo + '/releases/download/' + version + '/' + asset;
      const download = await fetch(url, { signal: AbortSignal.timeout(45000) });
      if (!download.ok) throw new Error('Download failed: ' + download.status);
      const data = Buffer.from(await download.arrayBuffer());
      if ('sha256:' + createHash('sha256').update(data).digest('hex') !== item.digest ||
          'v' + data.toString('utf8').match(/^\/\/ @version\s+(\S+)/m)?.[1] !== version)
        throw new Error('Release digest or version mismatch');
      return { data, version };
    } catch (error) {
      if (!tag) throw error;
      console.warn(error.message);
    }
  } while (Date.now() < deadline);
  throw new Error('No verified latest release for ' + tag);
}

function publish({ data, version }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kdl-gist-'));
  // A Git hook exports the source repository's index and object directory.
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' };
  for (const key of localGit('rev-parse', '--local-env-vars').split(/\r?\n/)) delete env[key];
  const git = (...args) => execFileSync('git', ['-c', 'core.autocrlf=false', ...args], { ...options, cwd: dir, env }).trim();
  try {
    git('clone', '--quiet', '--depth=1', gist, '.');
    const target = path.join(dir, file);
    if (!fs.lstatSync(target).isFile()) throw new Error('Unexpected Gist file');
    const previous = fs.readFileSync(target, 'utf8').match(/^\/\/ @version\s+(\S+)/m)?.[1];
    if (!previous || version.slice(1).localeCompare(previous, 'en', { numeric: true }) < 0)
      throw new Error('Refusing to overwrite an unknown or newer mirror');
    fs.writeFileSync(target, data);
    git('add', '--', file);
    if (!git('diff', '--cached', '--name-only')) return console.log('Gist already matches ' + version);
    git('-c', 'user.name=bropines', '-c', 'user.email=bropines@users.noreply.github.com', 'commit', '-m', 'Update mirror to ' + version);
    git('push', 'origin', 'HEAD');
    console.log('Gist updated to ' + version);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const [mode, arg] = process.argv.slice(2);
if (mode === '--install-hook') installHook();
else if (mode === '--pre-push') onPush(arg);
else if (!mode || (mode === '--wait' && tagPattern.test(arg))) publish(await released(arg));
else throw new Error('Expected --install-hook or --wait vX.Y.Z');
