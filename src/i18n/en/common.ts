// English source strings (shared: kit, API messages, language settings). See src/i18n/README.md.
export default {
  'creator.headerToggle': 'Toggle creator profile',

  // Kit
  'common.close': 'Close',
  'common.dismiss': 'Dismiss',
  'common.notifications': 'Notifications',

  // API (src/api)
  'common.api.fetchingPage': '{count, plural, one{Fetching page {page}... Found # post.} other{Fetching page {page}... Found # posts.}}',
  'common.api.fetchListFailed': 'Error fetching full post list.',
  'common.api.fetchPostsError': 'Error fetching posts: {error}',
  'common.api.fetchComplete': '{count, plural, one{Complete! Found # post.} other{Complete! Found # posts.}}',
  'common.api.favAuthFailed': 'Favorites: not signed in. Log in on the site, or check the session cookie in the settings.',
  'common.api.favNeedsSession': 'Log in on the site (or add a session cookie in the settings) to manage favorites.',
  'common.api.favAdded': 'Successfully added to favorites!',
  'common.api.favRemoved': 'Successfully removed from favorites!',
  'common.api.favFailed': 'Failed to update favorites.',

  // Language (General tab)
  'common.lang.section': 'Language',
  'common.lang.label': 'Interface language',
  'common.lang.description': 'For the script and, with the switch below, the site itself.',
  'common.lang.auto': 'Automatic ({name})',
  'common.lang.site.label': 'Translate the site',
  'common.lang.site.description': 'Menus, headings, buttons and pagination of the site. Posts, comments, names and tags stay as written.',
  'common.lang.update': 'Update translations',
  'common.lang.status.english': 'English is built in.',
  'common.lang.status.bundled': '{name}, version {version}: built-in copy.',
  'common.lang.status.downloaded': '{name}, version {version}: downloaded and checked ✓',
  'common.lang.status.missing': '{name}: not downloaded yet.',
  'common.lang.status.never': 'Never checked for updates.',
  'common.lang.status.checked': 'Last check: {time}.',
  'common.lang.status.rejected': 'Last update was an invalid file ✗: {error}',
  'common.lang.status.dropped': '{count, plural, one{# entry was invalid and shows in English.} other{# entries were invalid and show in English.}}',
  'common.lang.status.failed': 'Last update failed: {error}',
  'common.lang.result.updated': 'Translations updated',
  'common.lang.result.current': 'Translations are up to date',
  'common.lang.result.rejected': 'Downloaded translation is invalid: {error}',
  'common.lang.result.failed': 'Could not update translations: {error}',

} as const;
