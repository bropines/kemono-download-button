const assert = require('node:assert/strict');
const { browser } = require('./lib/load-ts.cjs');

// Simulate the site's second scan for <video> after a post has mounted.
const original = {
  src: '', poster: 'cover.jpg', dataset: {}, closest: () => null,
  classList: { add() {} }, style: { setProperty() {} }, getAttribute: () => null,
  querySelector: selector => selector === 'source[src]' ? { src: 'movie.webm', type: 'video/webm' } : null,
};
const body = {
  classList: { contains: () => false, add() {} },
  querySelector: () => null,
  querySelectorAll: selector => selector === 'video' ? [original] : [],
  appendChild() {},
};
let media, host, playlist, destroyed = false;
const video = {
  className: 'kdl-ui-player__video', style: {},
  replaceWith: replacement => { host = replacement; },
};
const document = {
  querySelector: () => body, querySelectorAll: () => [], addEventListener() {},
  createElement: () => ({
    appendChild() {},
    attachShadow: () => ({ append: child => { media = child; } }),
  }),
};
const { initializeVideoGallery, destroyVideoGallery } = browser({
  globals: { document },
  mocks: {
    'src/ui/kit.ts': {
      ensureKit() {},
      videoPlayer: options => {
        playlist = options.playlist;
        return { video, element: {}, destroy() { destroyed = true; } };
      },
    },
    'src/i18n/index.ts': {},
    'src/state/store.ts': { state: { settings: { replaceVideoPlayer: true } } },
    'src/features/kui/player.ts': { migratePlayerSettings() {} },
  },
}).require('src/features/kui/videoGallery.ts');
initializeVideoGallery();
assert.equal(playlist.length, 1);
assert.equal(playlist[0].src, 'movie.webm');
assert.equal(playlist[0].poster, 'cover.jpg');
assert.equal(playlist[0].type, 'video/webm');
assert.equal(host.className, video.className);
assert.equal(media, video);
assert.equal(video.style.height, '100%');
destroyVideoGallery();
assert.equal(destroyed, true);
console.log('video gallery checks passed');
