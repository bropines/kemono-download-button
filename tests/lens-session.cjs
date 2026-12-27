const assert = require('node:assert/strict');
const { browser } = require('./lib/load-ts.cjs');
const links = Array.from({ length: 14 }, (_, i) => ({ href: String(i), dataset: {} }));
links[2].dataset.originalPath = 'original';
const calls = [];
let prepare = async () => {};
class NothingToTranslate extends Error {}
const gm = new Map();
const { LensSession } = browser({ gm, mocks: {
  'src/services/lensImages.ts': {
    NothingToTranslate,
    prepareTranslation: url => { calls.push(url); return prepare(url); },
  },
} }).require('src/features/kui/lensSession.ts');
const settle = () => new Promise(resolve => setImmediate(resolve));
(async () => {
  let connected = true;
  const session = new LensSession(links, () => connected);
  assert.equal(session.includes(0, false), false);
  const nextPost = () => new LensSession(links, () => true);
  session.select('browse');
  assert.equal(nextPost().mode, 'browse');
  assert.ok(session.includes(12, true) && session.includes(2, false));
  session.select('inline');
  assert.equal(nextPost().mode, 'inline');
  assert.ok(!session.includes(0, true) && session.includes(3, false));
  assert.equal(calls.length, 0);
  prepare = async url => { if (url === '4') throw new NothingToTranslate(); };
  session.select('ten');
  assert.equal(nextPost().mode, 'inline');
  await settle();
  assert.ok(session.includes(9, true) && !session.includes(10, false));
  assert.deepEqual(calls.splice(0), ['0', '1', 'original', '3', '4', '5', '6', '7', '8', '9']);
  assert.equal(session.skipped, 1);
  session.select('all');
  await settle();
  assert.equal(calls.splice(0).length, 14);
  let release;
  prepare = () => new Promise(resolve => { release = resolve; });
  session.select('all');
  session.select('off');
  assert.equal(nextPost().mode, 'off');
  gm.set('kui_lens_browse_mode', 'all');
  assert.equal(nextPost().mode, 'off');
  release();
  await settle();
  assert.equal(session.done, 0);
  assert.equal(calls.splice(0).length, 1);
  session.select('ten');
  connected = false;
  release();
  await settle();
  assert.equal(calls.splice(0).length, 1);
  connected = true;
  prepare = async () => { throw new Error('HTTP 429'); };
  session.select('all');
  await settle();
  assert.equal(calls.length, 1);
  assert.equal(session.skipped, 14);
  console.log('lens session checks passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
