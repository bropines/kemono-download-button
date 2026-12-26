const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

let calls = 0, holds = 0, now = 0;
const errors = [];
let release;
const waiting = new Promise(resolve => { release = resolve; });
function load() { calls++; return waiting; }
const imports = {
  orderOptions: () => [], getSettings: async () => {}, getModuleSetting: () => true,
  isModuleEnabled: () => true, fetchAnnouncements: load, fetchCreatorTags: load, fetchCreatorLinks: load,
  holdCloak: () => holds++, getApiUrl: path => path, cached: () => waiting,
};
const ctx = { log: (...args) => errors.push(args), onCleanup() {}, settings: { onChange() {}, get: () => 12 } };
function read(name) {
  const source = fs.readFileSync('src/modules/' + name + '/index.ts', 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const sandbox = { exports: {}, require: () => imports, location: { pathname: '/test/user/123', search: '' },
    document: { querySelector: () => null }, AbortController, Date: { now: () => now } };
  vm.runInNewContext(js, sandbox);
  return sandbox.exports[name + 'Module'];
}
const tick = () => new Promise(resolve => setImmediate(resolve));
(async () => {
  const overview = read('creatorOverview');
  const similar = read('similarCreators');
  overview.early();
  overview.mount(ctx);
  overview.update(ctx);
  similar.mount(ctx);
  await tick();
  assert.equal(holds, 0, 'posts can appear while optional requests are pending');
  assert.equal(calls, 3, 'early and mount share one set of requests');
  release([]);
  await tick();
  function revisit() {
    overview.beforeSnapshot();
    overview.early();
    overview.mount(ctx);
    return tick();
  }
  await revisit();
  assert.equal(calls, 3, 'back navigation reuses the parsed overview');
  now += 181000;
  await revisit();
  assert.equal(calls, 6, 'old overview returns to the API cache for validation');
  assert.deepEqual(errors, []);
  console.log('creator profile checks passed');
})();
