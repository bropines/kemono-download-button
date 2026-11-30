export interface SavedTemplate {
  name: string;
  template: string;
}

export interface DownloaderSettings {
  savePostTags: boolean;
  savePostComments: boolean;
  sessionCookie: string;
  enableAPIFetch: boolean;
  enableDebugLogging: boolean;
  savePostContentAsText: boolean;
  maxConcurrentFileDownloadsInZip: number;
  maxConcurrentOperations: number;
  showZipButton: boolean;
  showImagesButton: boolean;
  showFilesButton: boolean;
  showCopyLinksButton: boolean;
  showShareButton: boolean;
  showTranslateButton: boolean;
  showImageTranslateButton: boolean;
  imageTranslateManga: boolean;
  imageTranslateErase: 'patch' | 'hull';
  imageTranslateMinPx: number;
  imageTranslateSharpness: number;
  imageTranslateReflow: boolean;
  imageTranslateFitToBox: boolean;
  imageTranslateLineSpacing: number;
  imageTranslatePersist: boolean;
  imageTranslateDrawBackground: boolean;
  imageTranslateHullPadding: number;
  imageTranslateOutline: number;
  imageTranslateAlign: 'auto' | 'left' | 'center' | 'right';
  imageTranslateVertical: 'auto' | 'keep' | 'horizontal';
  imageTranslateMangaGrowth: number;
  imageTranslateFont: string;
  translationProvider: 'none' | 'gemini' | 'openai' | 'deepl' | 'yandex' | 'google' | 'lara' | 'deeplfree';
  /** When the provider fails, try the ones in translationFallbackOrder */
  translationFallback: boolean;
  /** Provider ids in the order they are tried, comma-separated */
  translationFallbackOrder: string;
  translationLanguage: string;
  /** Target language of image translation (Lens) */
  imageTranslateLanguage: string;
  geminiApiKey: string;
  translationModelName: string;
  openaiBaseUrl: string;
  openaiApiKey: string;
  openaiModel: string;
  deeplApiKey: string;
  deeplApiTier: 'free' | 'pro';
  maxConcurrentIndividualDownloads: number;
  downloadPanelPosition: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'bottom-center';
  downloadPanelAutoOpen: boolean;
  downloadPanelAutoClear: boolean;
  enableDownloadRetries: boolean;
  downloadRetryCount: number;
  downloadRetryDelay: number;
  zipFileDownloadTimeout: number;
  zipCompressionLevel: number;
  addMetadataFile: boolean;
  addHtmlIndexInZip: boolean;
  fileNameTemplate: string;
  bulkDownloadMode: 'single' | 'multiple';
  bulkSingleSystemPathTemplate: string;
  bulkSingleInternalPathTemplate: string;
  cacheDurationHours: number;
  // Scales every API cache TTL (src/api/apiCache.ts); off disables the API cache
  apiCacheLifetime: 'off' | 'short' | 'normal' | 'long';
  bulkMultipleSystemPathTemplate: string;
  savedFileNameTemplates: SavedTemplate[];
  ignoredFileExtensions: string[];
  skipDownloadedFiles: boolean;
}

export type SupportedService =
  | 'patreon'
  | 'fanbox'
  | 'fantia'
  | 'boosty'
  | 'subscribestar'
  | 'dlsite'
  | 'gumroad'
  | 'afdian'
  | 'candystand'
  | 'pixiv'
  | 'onlyfans'
  | 'fansly'
  | 'candyfuns'
  | 'discord'
  | (string & {});

export interface PostDetails {
  service: SupportedService;
  userID: string;
  authorName: string;
  postID: string;
  postTitle: string;
  postDate?: string;
  postContent?: string;
  rawApiData?: any;
}

export interface FileItem {
  name: string;
  data: any;
  source: 'url' | 'text';
  isMedia?: boolean;
  isAttachment?: boolean;
}

export interface QueueTask {
  type: string;
  action: (pd: PostDetails) => Promise<any>;
  postDetails: PostDetails;
  buttonElement: HTMLElement | null;
  originalButtonText: string;
}

export interface AppState {
  globalMediaCounter: number;
  cachedPostFiles: FileItem[] | null;
  originalPostContentHTML: string | null;
  downloadQueue: QueueTask[];
  isQueueProcessing: boolean;
  activeOperations: number;
  selectedPostIds: Set<string>;
  translationCache: Record<string, string>;
  favoritedArtists: Set<string>;
  favoritedPosts: Set<string>;
  favoritesFetched: boolean;
  queueIndicatorElement: HTMLElement | null;
}

export type EmbedAction = 'button' | 'hide';
export type EmbedRules = Record<string, EmbedAction | string>;

export interface KuiAppState {
  isDebugModeEnabled: boolean;
  isVerboseDebugEnabled: boolean;
  isPreloadEnabled: boolean;
  isHideEmptySectionsEnabled: boolean;
  isPostPageModuleActive: boolean;
  embedRules: EmbedRules;
  sessionKey: string;
}

export interface VideoData {
  title: string;
  src: string;
}

export interface GalleryLayoutElement extends HTMLDivElement {
  navigate?: (direction: number) => void;
}

declare global {
  function GM_addStyle(css: string): HTMLStyleElement | undefined;
  function GM_download(options: {
    url: string;
    name: string;
    saveAs?: boolean;
    onload?: () => void;
    onerror?: (error: any) => void;
    ontimeout?: () => void;
    onprogress?: (event: any) => void;
  }): { abort: () => void } | undefined;
  // Tampermonkey/Violentmonkey GM_* storage is synchronous (only the GM.* dot API returns promises)
  function GM_getValue<T>(key: string, defaultValue?: T): T;
  function GM_setValue<T>(key: string, value: T): void;
  function GM_registerMenuCommand(name: string, fn: () => void): void;
  function GM_setClipboard(text: string): void;
  // The page's real window; the script's own `window` may be a sandbox
  var unsafeWindow: Window & typeof globalThis;
  // The callbacks are typed so handlers written inline get a response rather than an implicit any
  function GM_xmlhttpRequest(details: {
    onload?: (response: any) => void;
    onerror?: (response: any) => void;
    ontimeout?: (response?: any) => void;
    onprogress?: (event: any) => void;
    onreadystatechange?: (response: any) => void;
    onabort?: (response?: any) => void;
    [option: string]: any;
  }): any;

  class Plyr {
    constructor(targets: HTMLElement | string, options?: Record<string, any>);
    on(event: string, callback: (event: any) => void): void;
    destroy(): void;
    media?: HTMLVideoElement;
    elements: {
      container?: HTMLElement;
    };
    source: any;
  }
}

