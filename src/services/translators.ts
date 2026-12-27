import { DownloaderSettings } from '../types';
import { abortError, gmXmlhttpRequestWithRetries, isAbortError } from '../utils/http';
import { getLanguage, t } from '../i18n';

export type TranslationProvider = Exclude<DownloaderSettings['translationProvider'], 'none'>;

/** How a request is sent: cancelling, and the limits that let a chain of providers move on */
interface Transport {
  signal?: AbortSignal;
  timeout?: number;
  retryLimit?: number;
}

export interface TranslationLanguage {
  value: string;
  name: string;
  code: string;
}

// Stored setting value -> English name for LLM prompts and ISO code for machine translators
export const TRANSLATION_LANGUAGES: TranslationLanguage[] = [
  { value: 'auto', name: 'Auto', code: '' },
  { value: 'russian', name: 'Russian', code: 'ru' },
  { value: 'english', name: 'English', code: 'en' },
  { value: 'ukrainian', name: 'Ukrainian', code: 'uk' },
  { value: 'chinese', name: 'Chinese (Simplified)', code: 'zh-CN' },
  { value: 'chinese_traditional', name: 'Chinese (Traditional)', code: 'zh-TW' },
  { value: 'japanese', name: 'Japanese', code: 'ja' },
  { value: 'korean', name: 'Korean', code: 'ko' },
  { value: 'german', name: 'German', code: 'de' },
  { value: 'french', name: 'French', code: 'fr' },
  { value: 'spanish', name: 'Spanish', code: 'es' },
  { value: 'portuguese', name: 'Portuguese', code: 'pt' },
  { value: 'italian', name: 'Italian', code: 'it' },
  { value: 'polish', name: 'Polish', code: 'pl' },
  { value: 'turkish', name: 'Turkish', code: 'tr' },
  { value: 'vietnamese', name: 'Vietnamese', code: 'vi' },
  { value: 'indonesian', name: 'Indonesian', code: 'id' },
  { value: 'thai', name: 'Thai', code: 'th' },
  { value: 'arabic', name: 'Arabic', code: 'ar' },
];

export const OPENAI_COMPATIBLE_PRESETS = [
  { id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { id: 'gemini', name: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' },
  { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash' },
  { id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { id: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  { id: 'mistral', name: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', model: 'mistral-small-latest' },
  { id: 'ollama', name: 'Ollama (local)', baseUrl: 'http://localhost:11434/v1', model: '' },
  { id: 'lmstudio', name: 'LM Studio (local)', baseUrl: 'http://localhost:1234/v1', model: '' },
];

// Public key of Google's own website translator widget (also used by Chrome and FOSWLY/translate)
const GOOGLE_API_URL = 'https://translate-pa.googleapis.com/v1/translateHtml';
const GOOGLE_API_KEY = 'AIzaSyATBXajvzQLTDHEQbcpq0Ihe0vWDHmO520';
// Yandex Browser's translation endpoint (FOSWLY/translate "yandexbrowser" provider)
const YANDEX_API_URL = 'https://browser.translate.yandex.net/api/v1/tr.json/translate';
const YANDEX_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 YaBrowser/26.6.0.0 Safari/537.36';

// Keyless public endpoints, as in Glossa (github.com/bropines/glossa): Lara's web page and DeepL's free "one-shot"
const LARA_API_URL = 'https://webapi.laratranslate.com/translate';
const DEEPL_FREE_API_URL = 'https://oneshot-free.www.deepl.com/v1/translate';
const LARA_MAX_CHARS = 4500;
const DEEPL_FREE_MAX_CHARS = 1500;

// With other providers to try, a stalled one must not hold the text up (a local model may need its time)
const CHAIN_TIMEOUT_MS = 15000;
const CHAIN_LLM_TIMEOUT_MS = 120000;

const MACHINE_BATCH_CHARS = 4000;
const MACHINE_BATCH_LINES = 100;

// Gemini 1.5 models are retired; the old default must not keep failing for existing installs
const LEGACY_GEMINI_MODEL = 'gemini-1.5-flash-latest';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

const NAMED_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function resolveLanguage(value: string): TranslationLanguage {
  const normalized = (value || '').toLowerCase();
  const known = TRANSLATION_LANGUAGES.find((lang) => lang.value === normalized && lang.code);
  if (known) return known;
  // Page language preferences can differ from the language of the script UI.
  for (const tag of [getLanguage(), ...(navigator.languages || []), navigator.language]) {
    if (!tag) continue;
    const parts = tag.toLowerCase().split(/[-_]/);
    const code = parts[0] === 'zh'
      ? (parts.some(part => ['hant', 'tw', 'hk', 'mo'].includes(part)) ? 'zh-TW' : 'zh-CN')
      : parts[0];
    const match = TRANSLATION_LANGUAGES.find(lang => lang.code && lang.code === code);
    if (match) return match;
  }
  return TRANSLATION_LANGUAGES.find(lang => lang.code === 'en')!;
}

/** Every provider, in the order the settings list them */
export const TRANSLATION_PROVIDERS: TranslationProvider[] = ['google', 'yandex', 'lara', 'deeplfree', 'openai', 'gemini', 'deepl'];

export function providerLabel(provider: TranslationProvider): string {
  switch (provider) {
    case 'google': return t('settings.translation.providerGoogle');
    case 'yandex': return t('settings.translation.providerYandex');
    case 'lara': return t('settings.translation.providerLara');
    case 'deeplfree': return t('settings.translation.providerDeeplFree');
    case 'openai': return t('settings.translation.providerOpenai');
    case 'gemini': return t('settings.translation.providerGemini');
    default: return t('settings.translation.providerDeepl');
  }
}

/** The public services that need no key */
export const isFreeProvider = (provider: string): boolean => ['google', 'yandex', 'lara', 'deeplfree'].includes(provider);

/** Has what it needs to translate (a key, an address) */
export function isProviderReady(provider: TranslationProvider, settings: DownloaderSettings): boolean {
  switch (provider) {
    case 'gemini':
      return !!settings.geminiApiKey;
    case 'deepl':
      return !!settings.deeplApiKey;
    case 'openai':
      return !!settings.openaiBaseUrl && !!settings.openaiModel;
    default:
      return isFreeProvider(provider);
  }
}

/** The stored fallback order: known providers, each once */
export function fallbackOrder(settings: DownloaderSettings): TranslationProvider[] {
  const ids = String(settings.translationFallbackOrder || '').split(',').map((id) => id.trim());
  return [...new Set(ids)].filter((id): id is TranslationProvider => (TRANSLATION_PROVIDERS as string[]).includes(id));
}

/** The providers a text is tried with: the chosen one, then (when switched on) the others in their order */
export function translationChain(settings: DownloaderSettings): TranslationProvider[] {
  if (settings.translationProvider === 'none') return [];
  const chain = [settings.translationProvider, ...(settings.translationFallback ? fallbackOrder(settings) : [])];
  return [...new Set(chain)].filter((provider) => isProviderReady(provider, settings));
}

export const isTranslationConfigured = (settings: DownloaderSettings): boolean => translationChain(settings).length > 0;

function translateWith(provider: TranslationProvider, text: string, settings: DownloaderSettings, transport: Transport): Promise<string> {
  const language = resolveLanguage(settings.translationLanguage);
  switch (provider) {
    case 'google':
      return translateByLines(text, (lines) => translateGoogle(lines, language.code, transport));
    case 'yandex':
      return translateByLines(text, (lines) => translateYandex(lines, language.code, transport));
    case 'lara':
      return translateByPieces(text, LARA_MAX_CHARS, (piece) => translateLara(piece, language.code, transport));
    case 'deeplfree':
      return translateByPieces(text, DEEPL_FREE_MAX_CHARS, (piece) => translateDeepLFree(piece, language.code, transport));
    case 'deepl':
      return translateDeepL(text, language.code, settings, transport);
    case 'gemini':
      return translateGemini(text, language.name, settings, transport);
    case 'openai':
      return translateOpenAiCompatible(text, language.name, settings, transport);
    default:
      throw new Error(t('kui.translate.error.unsupported', { provider }));
  }
}

/** Translates with the chosen provider; when it fails and fallbacks are on, with the next ones. The whole text is
    always one provider's work. Cancelling stops the chain. */
export async function translateText(text: string, settings: DownloaderSettings, signal?: AbortSignal): Promise<string> {
  const chain = translationChain(settings);
  if (!chain.length) throw new Error(t('kui.translate.error.unsupported', { provider: settings.translationProvider }));
  if (chain.length === 1) return translateWith(chain[0], text, settings, { signal });

  const failures: string[] = [];
  for (const [index, provider] of chain.entries()) {
    if (signal?.aborted) throw abortError();
    try {
      const translated = await translateWith(provider, text, settings, {
        signal,
        timeout: provider === 'openai' || provider === 'gemini' ? CHAIN_LLM_TIMEOUT_MS : CHAIN_TIMEOUT_MS,
        // The next provider is the retry; the last one has the usual retries
        ...(index < chain.length - 1 ? { retryLimit: 0 } : {}),
      });
      if (translated.trim()) return translated;
      failures.push(`${providerLabel(provider)}: ${t('kui.translate.error.empty')}`);
    } catch (error: any) {
      if (signal?.aborted || isAbortError(error)) throw error;
      failures.push(`${providerLabel(provider)}: ${error?.message || error}`);
    }
  }
  throw new Error(failures.join('; '));
}

const escapeHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const codePoint = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

const llmInstruction = (languageName: string): string =>
  `You are a professional translator. Translate the text from the user into ${languageName}. ` +
  'Preserve line breaks, formatting, URLs, names and emoji. Reply with the translation only, without explanations or quotes.';

// Machine translators get the non-empty lines in batches, so line breaks and blank lines survive exactly
async function translateByLines(text: string, translateBatch: (lines: string[]) => Promise<string[]>): Promise<string> {
  const lines = text.split('\n');
  const pending = lines.map((line, index) => ({ line, index })).filter(({ line }) => line.trim());

  for (let start = 0; start < pending.length; ) {
    let end = start;
    let chars = 0;
    while (end < pending.length && end - start < MACHINE_BATCH_LINES && (end === start || chars + pending[end].line.length <= MACHINE_BATCH_CHARS)) {
      chars += pending[end].line.length;
      end++;
    }
    const batch = pending.slice(start, end);
    const translated = await translateBatch(batch.map(({ line }) => line));
    batch.forEach(({ index }, i) => {
      if (translated[i]) lines[index] = translated[i];
    });
    start = end;
  }

  return lines.join('\n');
}

/** Cuts a text into pieces of at most `max` characters that join back into it: at a line break, else after a
    sentence or a space */
export function splitText(text: string, max: number): string[] {
  const pieces: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const head = rest.slice(0, max);
    let cut = head.lastIndexOf('\n') + 1;
    for (const pattern of [/[.!?。！？]+\s*/g, /\s+/g]) {
      if (cut) break;
      const last = [...head.matchAll(pattern)].pop();
      if (last) cut = last.index! + last[0].length;
    }
    // Never through a surrogate pair (an emoji)
    if (!cut) cut = /[\uD800-\uDBFF]$/.test(head) ? max - 1 : max;
    pieces.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) pieces.push(rest);
  return pieces;
}

// Services that keep line breaks get whole paragraphs (more context); the space around a piece is put back as it was
async function translateByPieces(text: string, max: number, translatePiece: (piece: string) => Promise<string>): Promise<string> {
  let result = '';
  for (const piece of splitText(text, max)) {
    const body = piece.trim();
    if (!body) {
      result += piece;
      continue;
    }
    const start = piece.indexOf(body);
    result += piece.slice(0, start) + (await translatePiece(body)).trim() + piece.slice(start + body.length);
  }
  return result;
}

/** Google machine translation of up to ~100 short lines, one answer per line (search uses it for names) */
export function translateLinesGoogle(lines: string[], targetCode: string, signal?: AbortSignal): Promise<string[]> {
  return translateGoogle(lines, targetCode, { signal });
}

async function translateGoogle(lines: string[], targetCode: string, transport: Transport): Promise<string[]> {
  const response = await gmXmlhttpRequestWithRetries({
    method: 'POST',
    url: GOOGLE_API_URL,
    ...transport,
    headers: { 'Content-Type': 'application/json+protobuf', 'X-Goog-API-Key': GOOGLE_API_KEY },
    // translateHtml parses markup: escape the plain text going in, decode entities coming out
    data: JSON.stringify([[lines.map(escapeHtml), 'auto', targetCode], 'wt_lib']),
  });
  const translations = JSON.parse(response.responseText)?.[0];
  if (!Array.isArray(translations)) throw new Error('Unexpected response from Google Translate');
  return translations.map((item: unknown) => decodeHtmlEntities(String(item ?? '')));
}

async function translateYandex(lines: string[], targetCode: string, transport: Transport): Promise<string[]> {
  // Only the target language is passed, so Yandex detects the source; it has no Traditional Chinese
  const lang = targetCode.split('-')[0];
  const response = await gmXmlhttpRequestWithRetries({
    method: 'POST',
    url: `${YANDEX_API_URL}?srv=browser_video_translation&lang=${encodeURIComponent(lang)}`,
    ...transport,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': YANDEX_USER_AGENT },
    // Text goes in the body: long posts would exceed URL limits as query parameters
    data: new URLSearchParams(lines.map((line) => ['text', line])).toString(),
  });
  const data = JSON.parse(response.responseText);
  if (data?.code !== 200 || !Array.isArray(data.text)) {
    throw new Error(data?.message || `Yandex Translate error ${data?.code}`);
  }
  return data.text;
}

function deeplTargetCode(code: string): string {
  const upper = code.toUpperCase();
  if (upper === 'EN') return 'EN-US';
  if (upper === 'PT') return 'PT-PT';
  if (upper.startsWith('ZH')) return upper === 'ZH-TW' ? 'ZH-HANT' : 'ZH-HANS';
  return upper;
}

async function translateLara(text: string, targetCode: string, transport: Transport): Promise<string> {
  const target = targetCode === 'zh-CN' ? 'zh-Hans' : targetCode === 'zh-TW' ? 'zh-Hant' : targetCode;
  const response = await gmXmlhttpRequestWithRetries({
    method: 'POST',
    url: LARA_API_URL,
    ...transport,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    // An empty source: detect it
    data: JSON.stringify({ q: text, source: '', target, instructions: [] }),
    responseType: 'json',
  });
  const output = response.response?.content?.translation;
  if (typeof output !== 'string' || !output) throw new Error(response.response?.error?.message || 'Unexpected response from Lara');
  return output;
}

// The codes are case-sensitive here (unlike the API with a key): for a target it does not know, the service answers
// with English and no error, so the one language of ours it lacks (Thai) is refused before asking.
// It answers 429 after a burst of requests.
const DEEPL_FREE_CODES: Record<string, string> = { en: 'en-US', pt: 'pt-PT', 'zh-CN': 'zh-Hans', 'zh-TW': 'zh-Hant' };
async function translateDeepLFree(text: string, targetCode: string, transport: Transport): Promise<string> {
  if (targetCode === 'th') throw new Error(t('kui.translate.error.language'));
  const response = await gmXmlhttpRequestWithRetries({
    method: 'POST',
    url: DEEPL_FREE_API_URL,
    ...transport,
    headers: { 'Content-Type': 'application/json' },
    data: JSON.stringify({ text: [text], target_lang: DEEPL_FREE_CODES[targetCode] ?? targetCode, usage_type: 'translate' }),
    responseType: 'json',
  });
  const output = response.response?.translations?.[0]?.text;
  if (typeof output !== 'string' || !output) throw new Error(response.response?.message || 'Unexpected response from DeepL');
  return output;
}

async function translateDeepL(text: string, targetCode: string, settings: DownloaderSettings, transport: Transport): Promise<string> {
  if (!settings.deeplApiKey) throw new Error(t('kui.translate.error.deeplKey'));
  const baseUrl = settings.deeplApiTier === 'pro' ? 'https://api.deepl.com' : 'https://api-free.deepl.com';
  const response = await gmXmlhttpRequestWithRetries({
    method: 'POST',
    url: `${baseUrl}/v2/translate`,
    ...transport,
    headers: { Authorization: `DeepL-Auth-Key ${settings.deeplApiKey}`, 'Content-Type': 'application/json' },
    data: JSON.stringify({ text: [text], target_lang: deeplTargetCode(targetCode) }),
    responseType: 'json',
  });
  const output = response.response?.translations?.[0]?.text;
  if (!output) throw new Error('Invalid response structure from DeepL API');
  return output.trim();
}

async function translateGemini(text: string, languageName: string, settings: DownloaderSettings, transport: Transport): Promise<string> {
  if (!settings.geminiApiKey) throw new Error(t('kui.translate.error.geminiKey'));
  const storedModel = settings.translationModelName?.trim();
  const model = !storedModel || storedModel === LEGACY_GEMINI_MODEL ? DEFAULT_GEMINI_MODEL : storedModel;
  const response = await gmXmlhttpRequestWithRetries({
    method: 'POST',
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    ...transport,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.geminiApiKey },
    data: JSON.stringify({
      systemInstruction: { parts: [{ text: llmInstruction(languageName) }] },
      contents: [{ role: 'user', parts: [{ text }] }],
    }),
    responseType: 'json',
  });
  const output = response.response?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || '').join('');
  if (!output) throw new Error('Invalid response structure from Gemini API');
  return output.trim();
}

async function translateOpenAiCompatible(text: string, languageName: string, settings: DownloaderSettings, transport: Transport): Promise<string> {
  const baseUrl = (settings.openaiBaseUrl || '').trim().replace(/\/+$/, '');
  if (!baseUrl) throw new Error(t('kui.translate.error.openaiUrl'));
  if (!settings.openaiModel) throw new Error(t('kui.translate.error.openaiModel'));

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  // Local servers (Ollama, LM Studio) work without a key
  if (settings.openaiApiKey) headers.Authorization = `Bearer ${settings.openaiApiKey}`;

  const response = await gmXmlhttpRequestWithRetries({
    method: 'POST',
    url: `${baseUrl}/chat/completions`,
    ...transport,
    headers,
    data: JSON.stringify({
      model: settings.openaiModel,
      temperature: 0.2,
      messages: [
        { role: 'system', content: llmInstruction(languageName) },
        { role: 'user', content: text },
      ],
    }),
    responseType: 'json',
  });
  const output = response.response?.choices?.[0]?.message?.content;
  if (typeof output !== 'string' || !output.trim()) throw new Error('Invalid response from the OpenAI-compatible API');
  // Reasoning models (DeepSeek R1, Qwen3...) may prepend their thinking
  return output.replace(/^\s*<think>[\s\S]*?<\/think>/i, '').trim();
}
