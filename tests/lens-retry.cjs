const assert = require('node:assert/strict');
const { browser } = require('./lib/load-ts.cjs');

const incomplete = { blocks: [], ocr: [{ lines: [{}] }], contentLanguage: 'ja' };
const translated = { ...incomplete, blocks: [{}] };
const calls = [];
const saved = [];
let encodes = 0;
let tiled = false;
let replies = [];
const b = browser({
  globals: { window: {}, Image: class { set src(value) { this.onload(); } } },
  mocks: {
    'src/state/store.ts': { state: { settings: {} } },
    'src/i18n/index.ts': { t: key => key },
    'src/services/translators.ts': { resolveLanguage: () => ({ code: 'ru' }) },
    'src/vendor/lens/image.ts': { sourceSize: () => ({}), encodeRect: () => ({}), encodeForUpload: () => ++encodes,
      acquireSource: () => ({ width: 100, height: 100 }), fingerprint: () => 'hash' },
    'src/vendor/lens/cache.ts': { cacheKey: url => url, getCached: () => incomplete, putCached: (_, r) => saved.push(r) },
    'src/vendor/lens/store.ts': { getStored: () => incomplete, putStored: (_, r) => saved.push(r) },
    'src/vendor/lens/lens/tiles.ts': { planTiles: () => tiled ? { tiles: [{}] } : null, mergeTiles: (_, results) => results[0],
      tilingTag: () => tiled ? '.tiled' : '' },
    'src/vendor/lens/lens/client.ts': { callLens: (_, options) => {
      calls.push(options.sourceLang);
      const reply = replies.shift();
      if (reply instanceof Error) throw reply;
      return reply;
    } },
    'src/vendor/lens/render/canvas.ts': { renderToCanvas: () => 'canvas' },
  },
});
const { renderTranslation } = b.require('src/services/lensImages.ts');
(async () => {
  replies = [incomplete, translated];
  assert.equal(await renderTranslation('img'), 'canvas');
  assert.deepEqual(calls.splice(0), ['', 'ja']);
  assert.equal(encodes, 1);
  assert.deepEqual(saved.splice(0), [translated, translated]);
  for (const [language, strip, count] of [['ja', false, 2], ['ru-RU', false, 1], ['', false, 1], ['ja', true, 1]]) {
    tiled = strip;
    replies = [{ ...incomplete, contentLanguage: language }, incomplete];
    await assert.rejects(renderTranslation('img'), /noTranslation/);
    assert.equal(calls.splice(0).length, count);
    assert.equal(saved.length, 0);
  }
  tiled = false;
  replies = [incomplete, new Error('HTTP 503')];
  await assert.rejects(renderTranslation('img'), /noTranslation/);
  assert.deepEqual(calls.splice(0), ['', 'ja']);
  assert.equal(saved.length, 0);
  replies = [{ ...incomplete, ocr: [] }];
  await assert.rejects(renderTranslation('img'), /noText/);
  assert.equal(saved.length, 2);
  console.log('lens retry checks passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
