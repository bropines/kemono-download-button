const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

// Exercise clone, commit and push against a disposable local remote. External Git
// transports are disabled here even if the publisher changes its target URL.
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kdl-mirror-test-'));
const remote = path.join(root, 'mirror.git');
const file = 'kemono-download-button.user.js';
const env = { ...process.env, GIT_ALLOW_PROTOCOL: 'file', GIT_CONFIG_GLOBAL: path.join(root, 'gitconfig') };
const run = (bin, ...args) => execFileSync(bin, args, { env, windowsHide: true, encoding: 'utf8', stdio: 'pipe' }).trim();
const git = (...args) => run('git', ...args);
try {
  git('config', '--global', 'url.' + remote.replaceAll('\\', '/') + '.insteadOf', 'https://gist.github.com/d95924125e05f376d5bab737e1ed7463.git');
  git('init', '-b', 'main', root);
  fs.writeFileSync(path.join(root, file), '// @version 1.0.0\n');
  git('-C', root, 'add', file);
  git('-C', root, '-c', 'user.name=Test', '-c', 'user.email=test@example.org', 'commit', '-m', 'Initial');
  git('clone', '--bare', root, remote);
  const mock = path.join(root, 'release.mjs');
  fs.writeFileSync(mock, `
    import { createHash } from 'node:crypto';
    const body = '// @version 2.0.0\\n';
    const digest = 'sha256:' + createHash('sha256').update(body).digest('hex');
    globalThis.fetch = async url => url.endsWith('/latest')
      ? Response.json({ tag_name: 'v2.0.0', assets: [{ name: 'kemono-download-button.gist.user.js', digest }] })
      : new Response(body);
  `);
  const sync = () => run(process.execPath, '--import', require('node:url').pathToFileURL(mock).href, 'scripts/publish-gist.mjs');
  assert.match(sync(), /updated to v2\.0\.0/);
  assert.equal(git('-C', remote, 'show', 'HEAD:' + file), '// @version 2.0.0');
  assert.match(sync(), /already matches/);
  assert.equal(git('-C', remote, 'rev-list', '--count', 'HEAD'), '2');
  console.log('Gist mirror checks passed');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
