const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const vm = require('node:vm');

let current, setups = 0;
const kit = {
  configureKit() {},
  ensureKit() {
    setups++;
    current ??= { isConnected: true };
    return { host: current };
  },
};
const sandbox = {
  exports: {}, require: name => name === 'pinus-ui-kit' ? kit : {},
  document: { getElementById: id => id === 'kdl-root' ? current : null },
};
const source = fs.readFileSync('src/ui/kit.ts', 'utf8');
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, sandbox);
const { ensureKit } = sandbox.exports;
const root = ensureKit();
for (let i = 0; i < 50; i++) assert.equal(ensureKit(), root);
assert.equal(setups, 1, 'card controls reuse the mounted kit without measuring the viewport');
current.isConnected = false;
current = null;
assert.notEqual(ensureKit(), root);
assert.equal(setups, 2, 'a detached host is restored');
current = { isConnected: true };
assert.equal(ensureKit().host, current);
assert.equal(setups, 3, 'a replacement host is adopted');
console.log('kit mount checks passed');
