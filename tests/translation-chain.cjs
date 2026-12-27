const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

// src/services/translators.ts: the chosen provider first, then (only when switched on) the others in their order
const js = ts.transpileModule(fs.readFileSync('src/services/translators.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
let requests = [];
let answer = () => { throw new Error('down'); };
const abortError = () => Object.assign(new Error('cancelled'), { name: 'AbortError' });
let uiLanguage = 'ru';
const sandbox = {
  exports: {}, URLSearchParams, navigator: { language: 'de-DE' },
  require: (id) => ({
    '../utils/http': {
      abortError,
      isAbortError: (e) => e?.name === 'AbortError',
      gmXmlhttpRequestWithRetries: async (details) => { requests.push(details); return answer(details); },
    },
    '../i18n': { getLanguage: () => uiLanguage, t: (key) => key },
  })[id],
};
vm.runInNewContext(js, sandbox);
const { translateText, translationChain, isTranslationConfigured, splitText, resolveLanguage } = sandbox.exports;

const settings = (extra) => ({ translationProvider: 'google', translationFallback: false, translationFallbackOrder: 'google,yandex,lara,deeplfree', translationLanguage: 'russian', openaiBaseUrl: 'http://localhost:11434/v1', openaiModel: 'm', ...extra });
const chain = (extra) => [...translationChain(settings(extra))].join();
const hosts = () => requests.map((r) => new URL(r.url).hostname).join();
const lara = (text) => ({ response: { content: { translation: text } } });

(async () => {
  assert.equal(chain({}), 'google', 'fallbacks are off unless switched on');
  assert.equal(chain({ translationProvider: 'none', translationFallback: true }), '', 'no provider: translation stays off');
  assert.equal(isTranslationConfigured(settings({ translationProvider: 'none', translationFallback: true })), false);
  assert.equal(chain({ translationProvider: 'lara', translationFallback: true }), 'lara,google,yandex,deeplfree', 'the chosen one first, and once');
  assert.equal(chain({ translationFallback: true, translationFallbackOrder: 'gemini, bogus,lara,lara' }), 'google,lara', 'unknown, repeated and unset ones are skipped');

  // A local model without fallbacks: its failure never sends the text anywhere else
  await assert.rejects(translateText('secret', settings({ translationProvider: 'openai' })), /down/);
  assert.equal(hosts(), 'localhost');
  assert.equal(requests[0].timeout, undefined, 'a single provider keeps the usual limits');
  assert.ok(!('retryLimit' in requests[0]));

  // Google and Yandex fail, Lara answers, DeepL is never asked
  requests = [];
  answer = (d) => { if (d.url.includes('lara')) return lara('Привет\n\nмир'); throw new Error('HTTP 429'); };
  assert.equal(await translateText('Hello\n\nworld\n', settings({ translationFallback: true })), 'Привет\n\nмир\n');
  assert.equal(hosts(), 'translate-pa.googleapis.com,browser.translate.yandex.net,webapi.laratranslate.com');
  assert.ok(requests.every((r) => r.retryLimit === 0 && r.timeout > 0), 'the next provider is the retry, and none may stall');

  // All fail: every reason is named, and only the last has the usual retries
  requests = [];
  answer = (d) => { throw new Error(`HTTP ${d.url.includes('deepl') ? 451 : 500}`); };
  await assert.rejects(translateText('x', settings({ translationFallback: true })), (e) => (e.message.match(/HTTP 500/g) || []).length === 3 && /HTTP 451/.test(e.message));
  assert.ok(!('retryLimit' in requests.at(-1)));

  // Cancelling stops the chain
  requests = [];
  answer = () => { throw abortError(); };
  await assert.rejects(translateText('x', settings({ translationFallback: true })), { name: 'AbortError' });
  assert.equal(requests.length, 1);

  // Chinese variants
  requests = [];
  answer = () => lara('ok');
  await translateText('x', settings({ translationProvider: 'lara', translationLanguage: 'chinese_traditional' }));
  assert.equal(JSON.parse(requests[0].data).target, 'zh-Hant');
  // Free DeepL: exact codes (in another case it silently answers in English), and Thai moves on to the next one
  answer = (d) => (d.url.includes('lara') ? lara('ok') : { response: { translations: [{ text: 'ok' }] } });
  for (const [language, code] of [['russian', 'ru'], ['english', 'en-US'], ['portuguese', 'pt-PT'], ['chinese', 'zh-Hans'], ['chinese_traditional', 'zh-Hant']]) {
    requests = [];
    await translateText('x', settings({ translationProvider: 'deeplfree', translationLanguage: language }));
    assert.equal(JSON.parse(requests[0].data).target_lang, code);
  }
  requests = [];
  await translateText('x', settings({ translationProvider: 'deeplfree', translationLanguage: 'thai', translationFallback: true, translationFallbackOrder: 'lara' }));
  assert.equal(hosts(), 'webapi.laratranslate.com');
  sandbox.navigator.languages = ['en-US'];
  assert.equal(resolveLanguage('auto').code, 'ru');
  assert.equal(resolveLanguage('English').code, 'en');
  uiLanguage = 'zh-Hant-TW';
  assert.equal(resolveLanguage('auto').code, 'zh-TW');
  uiLanguage = 'xx';
  sandbox.navigator.languages = ['xx', 'fr-CA'];
  assert.equal(resolveLanguage('auto').code, 'fr');
  sandbox.navigator.languages = [];
  assert.equal(resolveLanguage('auto').code, 'de');
  sandbox.navigator.language = 'xx';
  assert.equal(resolveLanguage('auto').code, 'en');
  uiLanguage = 'ru';

  // Pieces join back into the text, fit the limit and never cut an emoji in two
  for (const text of ['a\nb'.repeat(50), 'One. Two three! '.repeat(20), '漢字。'.repeat(40), '😀'.repeat(60), ' \n ', '']) {
    const pieces = splitText(text, 31);
    assert.equal(pieces.join(''), text);
    assert.ok(pieces.every((p) => p.length <= 31 && p.length > 0));
    assert.ok(pieces.every((p) => !/[\uD800-\uDBFF]$/.test(p)));
  }
  console.log('translation-chain: all checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
