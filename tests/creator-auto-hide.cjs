const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const vm = require('node:vm');

class Element extends EventTarget {
  attrs = new Map();
  style = { setProperty() {}, removeProperty() {} };
  setAttribute(k, v) { this.attrs.set(k, v); }
  removeAttribute(k) { this.attrs.delete(k); }
  prepend(item) { this.child = item; }
  remove() { this.removed = true; }
  contains(item) { return item === this || item === this.child; }
  matches() { return false; }
  querySelector() { return null; }
  fire(type, data = {}) { this.dispatchEvent(Object.assign(new Event(type), data)); }
}
const section = new Element(), row = new Element(), header = new Element();
const document = new Element(), window = new Element();
document.querySelector = () => section;
section.querySelector = selector => selector.includes('header') ? header : row;
const location = { pathname: '/svc/user/23' };
const imports = {
  LAYERS: { overlay: 100 }, button: () => new Element(), t: key => key,
  kitScope: ([child]) => Object.assign(new Element(), { child }),
};
const sandbox = { document, window, location, Node: Element, AbortController, require: () => imports, exports: {} };
const source = fs.readFileSync('src/modules/creatorAutoHide/index.ts', 'utf8');
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, sandbox);
const mod = sandbox.exports.creatorAutoHideModule;
let cleanup;
mod.mount({ onCleanup(fn) { cleanup = fn; } });
const state = () => section.attrs.get('data-kdl-auto-header');
assert.equal(state(), 'closed');
row.getBoundingClientRect = () => ({ bottom: -100 });
row.fire('pointerover', { pointerType: 'mouse', clientY: 1 });
assert.equal(state(), 'edge');
window.fire('scroll');
row.fire('pointerover', { pointerType: 'touch' });
assert.equal(state(), 'closed');
row.fire('pointerover', { pointerType: 'mouse' });
row.fire('pointerleave', { pointerType: 'mouse', relatedTarget: header });
assert.equal(state(), 'open');
window.fire('scroll');
assert.equal(state(), 'closed');
const arrow = row.child.child;
arrow.fire('click');
assert.equal(arrow.attrs.get('aria-expanded'), 'true');
document.fire('keydown', { key: 'Escape' });
assert.equal(state(), 'closed');
mod.beforeSnapshot();
assert.equal(state(), undefined);
arrow.fire('click');
assert.equal(state(), undefined);
mod.update();
assert.equal(state(), 'closed');
location.pathname += '/tags';
mod.update();
assert.equal(state(), undefined);
cleanup();
console.log('creator auto-hide checks passed');
