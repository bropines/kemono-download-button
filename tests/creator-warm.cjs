const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const js = ts.transpileModule(fs.readFileSync('src/modules/navPrefetch/creatorWarm.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText;

function mount({ hidden = false, connection, onLine = true, idle = true } = {}) {
  const origin = 'https://example.test';
  const location = { origin, pathname: '/svc/user/1/post/2' };
  const links = ['https://other.test/svc/user/1', '/svc/user/11', '/svc/user/1?q=x', '/svc/user/1/', '/svc/user/1'].map(path => new URL(path, origin));
  // Pawchive's avatar opens another tab. The adjacent name navigates in place.
  links.splice(3, 0, ...['_blank', 'download', 'hx-post', 'hx-get', 'opt-out'].map(skip =>
    Object.assign(new URL('/svc/user/1/', origin), { skip, target: skip === '_blank' ? skip : '' })));
  for (const link of links) {
    link.matches = selector => selector.includes('[' + link.skip + ']');
    link.closest = selector => selector === '[hx-boost="false"]' && link.skip === 'opt-out';
  }
  const calls = [];
  let delay, task, visibility;
  const document = {
    hidden,
    addEventListener: (_, fn) => visibility = fn,
    removeEventListener: () => visibility = undefined,
    querySelectorAll: () => links,
  };
  const window = {
    location,
    setTimeout: fn => { delay = fn; return 1; },
    clearTimeout: () => delay = undefined,
    requestIdleCallback: idle ? fn => { task = fn; return 2; } : undefined,
    cancelIdleCallback: () => task = undefined,
  };
  const context = { exports: {}, document, window, navigator: { connection, onLine } };
  vm.runInNewContext(js, context);
  const stop = context.exports.warmPostCreator(link => calls.push(link.skip || link.pathname));
  return { calls, location, stop, delay: () => delay?.(), idle: () => task?.(), hide(value) { document.hidden = value; visibility?.(); } };
}

const post = mount({ hidden: true });
post.delay();
post.idle();
assert.deepEqual(post.calls, []);
post.hide(false);
post.delay();
assert.deepEqual(post.calls, []);
post.hide(true);
post.idle();
assert.deepEqual(post.calls, []);
post.hide(false);
post.delay();
post.idle();
post.hide(false);
post.delay();
post.idle();
assert.deepEqual(post.calls, ['/svc/user/1/']);
for (const options of [{ connection: { saveData: true } }, { connection: { effectiveType: '3g' } }, { onLine: false }]) {
  const p = mount(options);
  p.delay();
  p.idle();
  assert.deepEqual(p.calls, []);
}
const stale = mount();
stale.delay();
stale.location.pathname += '3';
stale.idle();
assert.deepEqual(stale.calls, []);
const removed = mount();
removed.delay();
removed.stop();
removed.idle();
assert.deepEqual(removed.calls, []);
const fallback = mount({ idle: false });
fallback.delay();
assert.deepEqual(fallback.calls, ['/svc/user/1/']);
console.log('creator warm checks passed');
