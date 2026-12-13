import { css } from '../../utils/cssBuilder';
import { THEME } from '../theme';
import { LAYERS } from '../../ui/kit';

/**
 * Kemono UI Refactor Application Styles.
 * Reuses central design tokens from THEME.
 */
export const kuiMainStyles = css({
  '.post__content > ._content_59c5c91': {
    marginTop: '0 !important',
    paddingTop: '0 !important',
  },

  /* User Profile Header */
  'h1.user-header__name': {
    display: 'flex',
    alignItems: 'center',
  },
  '#kui-copy-username-btn': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '28px',
    height: '28px',
    marginLeft: '10px',
    backgroundColor: THEME.colors.buttonGradStart,
    border: '1px solid #4b5563',
    color: '#d1d5db',
    borderRadius: '5px',
    cursor: 'pointer',
    fontSize: '14px',
    transition: THEME.transitions.fast,
    verticalAlign: 'middle',
  },
  '#kui-copy-username-btn:hover': {
    backgroundColor: '#4b5563',
    color: '#f9fafb',
  },
  '#kui-copy-username-btn:active': {
    transform: 'scale(0.95)',
  },

  /* Post Sections */
  // No frame of its own: boxed sections looked heavy; the heading underline separates them
  '.kui-post-section': {
    padding: '15px 0',
    marginTop: '20px',
  },
  // pawchive frames the comments footer itself (.post__footer { border: 0.125em solid grey; padding: 0.5em })
  '.kui-post-section > footer.post__footer': {
    border: 'none',
    borderRadius: 0,
    padding: 0,
  },
  '.kui-post-section h2': {
    marginTop: '0 !important',
    marginBottom: '15px !important',
    paddingBottom: '10px !important',
    borderBottom: `1px solid ${THEME.colors.borderLight} !important`,
  },

  /* Image Gallery Component */
  '.kui-gallery-layout': {
    display: 'flex',
    gap: '15px',
    alignItems: 'stretch',
    height: 'calc(80 * var(--kdl-vh, 1vh))',
    maxHeight: 'calc(80 * var(--kdl-vh, 1vh))',
  },
  '.kui-gallery-thumbnails': {
    width: '200px',
    flexShrink: 0,
    height: '100%',
    maxHeight: '100%',
    overflowY: 'auto',
    paddingRight: '5px',
  },
  // Animated only once the user toggles it (kui-anim), never while the gallery is built
  '.kui-gallery-thumbnails.kui-anim': {
    transition: 'width 0.3s ease, opacity 0.3s ease, margin-left 0.3s ease, padding 0.3s ease',
  },
  '.kui-gallery-thumbnails.kui-collapsed': {
    width: 0,
    opacity: 0,
    marginLeft: '-15px',
    paddingRight: 0,
    pointerEvents: 'none',
  },
  '.kui-gallery-thumbnails a': {
    display: 'block',
    marginBottom: '10px',
    border: '2px solid transparent',
    borderRadius: 'calc(var(--kdl-radius) - 2px)',
    overflow: 'hidden',
    transition: 'border-color 0.15s ease',
  },
  '.kui-gallery-thumbnails a:not(.kui-thumb-active):hover': {
    borderColor: 'var(--kdl-hover-ring)',
  },
  '.kui-gallery-thumbnails a:focus-visible': {
    outline: 'none',
    boxShadow: 'var(--kdl-focus-ring)',
  },
  '.kui-gallery-thumbnails img': {
    width: '100%',
    display: 'block',
  },
  '.kui-thumb-active': {
    borderColor: 'var(--kdl-ring) !important',
  },
  '.kui-gallery-preview': {
    flexGrow: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    height: '100%',
    width: '100%',
    minWidth: 0,
    overflow: 'hidden',
    // A stage: the image letterboxes inside it and the overlay buttons sit on its corners
    border: '1px solid var(--kdl-border)',
    borderRadius: 'var(--kdl-radius)',
    background: 'color-mix(in srgb, var(--kdl-muted) 40%, transparent)',
  },
  '.kui-gallery-preview-image': {
    maxWidth: '100%',
    maxHeight: '100%',
    width: 'auto',
    height: 'auto',
    objectFit: 'contain',
    cursor: 'zoom-in',
    touchAction: 'pan-y',
  },
  '.kui-gallery-preview-actions': {
    position: 'absolute',
    top: '10px',
    left: '10px',
    zIndex: 10,
    display: 'flex',
    gap: '6px',
  },
  // Overlay chrome on the preview and the video: the kit buttons, positioned
  '.kui-gallery-preview > .kui-gallery-thumb-toggle': {
    position: 'absolute',
    top: '10px',
    right: '10px',
    zIndex: 10,
  },
  // A translated image is showing
  '.kui-gallery-preview-actions .kdl-ui-btn[data-state="on"]': {
    background: 'var(--kdl-primary)',
    color: 'var(--kdl-primary-foreground)',
  },
  '.kui-thumb-wrapper': {
    position: 'relative',
  },
  '.kui-thumb-actions': {
    position: 'absolute',
    top: '4px',
    right: '4px',
    zIndex: 2,
    display: 'flex',
    gap: '4px',
    opacity: 0,
    transition: 'opacity 0.2s',
  },
  '.kui-thumb-wrapper:hover .kui-thumb-actions': {
    opacity: 1,
  },
  '.kui-thumb-actions .kdl-ui-btn': {
    width: '28px',
    height: '28px',
  },

  // The kit's video player (videoGallery.ts): no taller than most of the screen, as before
  '.kui-video-gallery-layout .kdl-ui-player': {
    maxHeight: 'calc(85 * var(--kdl-vh, 1vh))',
  },
  /* Embeds & Attachments Buttons (kit outline buttons; the host keeps only a favicon or a dot in its colour) */
  '.kui-embed-container': {
    display: 'flex !important',
    flexWrap: 'wrap !important',
    gap: '8px !important',
    listStyle: 'none !important',
    padding: '0 !important',
    margin: '10px 0 15px 0 !important',
  },
  '.post__attachments': {
    display: 'grid !important',
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))',
    gap: '6px !important',
    listStyle: 'none !important',
    padding: '0 !important',
    margin: '10px 0 15px 0 !important',
  },
  '.post__attachments.kui-attachments-collapsed > .post__attachment:nth-child(n + 13)': {
    display: 'none !important',
  },
  '.kui-attachments-bar': {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    marginBottom: '10px',
  },
  '.kui-attachments-summary': {
    fontSize: '12px',
    color: 'var(--kdl-muted-foreground, #9ca3af)',
  },
  '.post__attachments > .post__attachment': {
    display: 'grid !important',
    gridTemplateColumns: 'minmax(0, 1fr)',
    alignItems: 'center',
    gap: '6px',
    minWidth: '0',
    margin: '0 !important',
    padding: '0',
  },
  '.post__attachments > .post__attachment:has(> .kdl-hist-own)': {
    gridTemplateColumns: 'minmax(0, 1fr) auto',
  },
  '.post__attachment .kui-attachment-styled.kdl-ui-btn': {
    boxSizing: 'border-box',
    width: '100%',
    maxWidth: 'none',
    minWidth: '0',
    minHeight: '36px',
    height: 'auto',
    justifyContent: 'flex-start',
    padding: '6px 10px',
    textDecoration: 'none',
  },
  '.post__attachment .kui-attachment-styled > span:not(.kui-attachment-clock)': {
    minWidth: '0',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    textAlign: 'left',
    lineHeight: '1.35',
  },
  '.post__attachment .kui-attachment-clock': {
    display: 'inline-flex',
    alignItems: 'center',
    flexShrink: 0,
    marginLeft: 'auto',
    paddingLeft: '4px',
    color: 'var(--kdl-warning, #f59e0b)',
    opacity: 0.9,
  },
  '.post__attachment .kui-attachment-clock svg': {
    width: '14px',
    height: '14px',
  },
  '.post__missing-stats': {
    margin: '10px 0 0',
    padding: '10px 14px',
    border: '1px solid color-mix(in srgb, var(--kdl-warning, #f59e0b) 35%, var(--kdl-border, rgba(127, 127, 127, 0.3)))',
    borderLeft: '3px solid var(--kdl-warning, #f59e0b)',
    borderRadius: 'var(--kdl-radius, 8px)',
    background: 'color-mix(in srgb, var(--kdl-warning, #f59e0b) 8%, var(--kdl-muted, rgba(127, 127, 127, 0.1)))',
    color: 'var(--kdl-muted-foreground, #9ca3af)',
    fontSize: '13px',
    lineHeight: '1.5',
  },
  '.kui-embed-container .kui-embed-button': {
    maxWidth: '320px',
    textDecoration: 'none',
  },
  '.kui-embed-button img, .kui-embed-button .kui-embed-dot': {
    width: '16px',
    height: '16px',
    flexShrink: 0,
    borderRadius: '4px',
    objectFit: 'contain',
  },
  '.kui-embed-button .kui-embed-dot': {
    width: '8px',
    height: '8px',
    margin: '0 4px',
    borderRadius: '9999px',
    background: 'var(--kui-brand, var(--kdl-muted-foreground))',
  },
  '.kui-embed-button-text': {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  '@media (max-width: 600px), (pointer: coarse)': {
    '.post__attachment .kui-attachment-styled.kdl-ui-btn': { minHeight: '44px' },
  },
  '.kui-embed-button .kui-embed-password': {
    maxWidth: '140px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace',
    fontWeight: 500,
  },

  /* Custom Scrollbars */
  '.kui-gallery-thumbnails::-webkit-scrollbar': {
    width: THEME.scrollbars.width,
    height: THEME.scrollbars.width,
  },
  '.kui-gallery-thumbnails::-webkit-scrollbar-track': {
    background: THEME.scrollbars.trackBg,
    borderRadius: '10px',
  },
  '.kui-gallery-thumbnails::-webkit-scrollbar-thumb': {
    background: THEME.scrollbars.thumbBg,
    borderRadius: '10px',
  },
  '.kui-gallery-thumbnails::-webkit-scrollbar-thumb:hover': {
    background: THEME.scrollbars.thumbHoverBg,
  },

  /* Responsive Media Queries */
  '@media (max-width: 768px)': {
    '.kui-gallery-layout': {
      flexDirection: 'column',
      height: 'auto',
      maxHeight: 'none',
    },
    // Fits the image instead of a fixed 60vh stage with empty bars above and below it
    '.kui-gallery-preview': {
      height: 'auto',
      minHeight: '12rem',
      order: 1,
    },
    '.kui-gallery-preview-image': {
      maxHeight: 'calc(70 * var(--kdl-vh, 1vh))',
    },
    '.kui-gallery-thumbnails': {
      order: 2,
      width: '100%',
      height: '120px',
      overflowY: 'hidden',
      overflowX: 'auto',
      display: 'flex',
      flexDirection: 'row',
      gap: '10px',
      paddingRight: 0,
    },
    '.kui-gallery-thumbnails a': {
      marginBottom: 0,
      flexShrink: 0,
      width: '100px',
    },
    '.kui-gallery-preview > .kui-gallery-thumb-toggle': {
      display: 'none',
    },
    '.kui-thumb-actions': {
      flexDirection: 'column',
      gap: '2px',
    },
    '.kui-thumb-actions .kdl-ui-btn': {
      width: '22px',
      height: '22px',
    },
    '.kui-thumb-actions .kdl-ui-btn svg.kdl-ui-icon': {
      width: '14px',
      height: '14px',
    },
  },

  '.site-section--user .card-list__items, .site-section--user .card-list, .site-section--posts .card-list__items, .card-list__items:has(article.post-card), .card-list:has(article.post-card)': {
    gridTemplateColumns: 'repeat(auto-fill, minmax(var(--card-size, 180px), 1fr)) !important',
  },
  'article.post-card': {
    width: '100% !important',
    maxWidth: '100% !important',
    boxSizing: 'border-box !important',
  },
  '.kui-hidden-original': {
    display: 'none !important',
  },
});

