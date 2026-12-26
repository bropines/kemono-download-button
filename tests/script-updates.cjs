const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const js = ts.transpileModule(fs.readFileSync('src/services/scriptUpdates.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText;
const hours = 3600000;
let now = 100 * hours;
const storage = new Map(), requests = [], notices = [];
let manifest = { version: '2.10.0', notes: '<b>plain text</b>', url: 'https://example.invalid' };
const imports = {
  PROJECT_REPO_URL: 'https://github.com/test/repo',
  scriptVersion: () => '2.9.9',
  readStored: (key, fallback) => storage.get(key) ?? fallback,
  writeStored: (key, value) => storage.set(key, value),
  gmXmlhttpRequestWithRetries: async options => {
    requests.push(options);
    return { responseText: JSON.stringify(manifest) };
  },
};
function tab() {
  const events = {};
  let timeout, idle;
  const window = {
    addEventListener: (key, fn) => events[key] = fn,
    setTimeout: (fn, delay) => { timeout = { fn, delay }; return 1; },
    clearTimeout: () => timeout = null, requestIdleCallback: fn => idle = fn,
  };
  const document = { readyState: 'loading', hidden: false, addEventListener: window.addEventListener };
  const context = { exports: {}, Date: { now: () => now }, window, document, navigator: { onLine: true }, require: () => imports };
  vm.runInNewContext(js, context);
  const api = context.exports;
  api.startUpdateChecks(show => notices.push(show));
  api.startUpdateChecks(() => assert.fail('duplicate startup'));
  return { api, document, events, load() { document.readyState = 'complete'; events.load(); },
    timeout: () => timeout, idle: () => idle() };
}
(async () => {
  const a = tab(), b = tab();
  const api = a.api;
  assert.equal(a.timeout(), undefined);
  assert.equal(api.newer('2.10.0'), true);
  for (const v of ['2.9.9','2.1.30','2.10.0-alpha','9.0','2.10.0/evil']) assert.equal(api.newer(v), false);
  a.load(); b.load();
  assert.ok(a.timeout().delay >= 10000);
  a.timeout().fn(); b.timeout().fn();
  assert.equal(requests.length, 0, 'wait for idle');
  await Promise.all([a.idle(), b.idle()]);
  assert.equal(requests.length, 1, 'another tab sees the pending attempt');
  assert.equal(requests[0].anonymous, true);
  assert.equal(requests[0].retryLimit, 0);
  assert.equal(notices.filter(Boolean).length, 1);
  assert.equal(api.pendingRelease().url, undefined);
  assert.equal(a.timeout().delay, 6 * hours);
  now += hours;
  api.deferRelease(manifest.version, false);
  assert.equal(api.pendingRelease(), null);
  now += 5 * hours;
  a.timeout().fn(); await a.idle();
  assert.equal(a.timeout().delay, hours, 'reminder uses the click time');
  now += hours;
  a.timeout().fn(); await a.idle();
  assert.equal(notices.filter(Boolean).length, 2);
  assert.equal(requests.length, 2, 'reminder reuses the saved notes');
  api.deferRelease(manifest.version, true);
  assert.equal(api.pendingRelease(), null);
  assert.equal(api.latestRelease().version, manifest.version);
  storage.set('autoCheckUpdates', false);
  api.updateSchedule();
  assert.equal(a.timeout(), null);
  manifest.version = '3.0.0';
  const manual = api.checkUpdates();
  assert.equal(manual, api.checkUpdates());
  await manual;
  assert.equal(api.pendingRelease().version, '3.0.0');
  manifest.version = 'not-a-version';
  await assert.rejects(api.checkUpdates());
  assert.equal(api.latestRelease().version, '3.0.0', 'failed checks keep good data');
  assert.match(requests.at(-1).url, /cdn\.jsdelivr\.net/);
  storage.clear();
  const hidden = tab();
  hidden.document.hidden = true;
  hidden.load();
  assert.equal(hidden.timeout(), null);
  hidden.document.hidden = false;
  hidden.events.visibilitychange();
  assert.ok(hidden.timeout().delay >= 10000);
  console.log('script update checks passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
