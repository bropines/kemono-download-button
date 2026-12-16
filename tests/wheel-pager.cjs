const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync('src/features/kui/wheelPager.ts', 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const api = {};
new Function('exports', js)(api);
const pages = [];
const wheel = api.wheelPager(() => pages.push(-1), () => pages.push(1));
function send(timeStamp, deltaY, overrides = {}) {
  let stopped = false;
  wheel({ timeStamp, deltaY, deltaMode: 0, deltaX: 0, preventDefault() {}, stopImmediatePropagation() { stopped = true; }, ...overrides });
  return stopped;
}
assert.equal(send(0, 100, { ctrlKey: true }), false);
assert.equal(send(1, 0), false);
assert.equal(send(2, 4, { deltaX: 15 }), false);
assert.equal(send(10, 100), true);
send(30, 100);
send(50, -3, { deltaMode: 1 });
assert.deepEqual(pages, [1, 1, -1]);
for (let t = 250; t < 450; t += 10) send(t, 12);
assert.deepEqual(pages, [1, 1, -1, 1]);
send(450, -50);
send(650, -50);
assert.deepEqual(pages, [1, 1, -1, 1, -1, -1]);
console.log('wheel paging checks passed');
