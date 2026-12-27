import { css } from '../../utils/cssBuilder';

export const lensModeStyles = css({
  '.kdl-ui-popover.kui-lens-modes': { width: '300px', padding: '6px' },
  '.kui-lens-modes .kui-lens-group + .kui-lens-group, .kui-lens-modes footer': {
    marginTop: '6px', paddingTop: '6px', borderTop: '1px solid var(--kdl-border)',
  },
  '.kui-lens-modes .kui-lens-caption': {
    padding: '6px 12px 4px', fontSize: '12px', fontWeight: 500,
    lineHeight: '18px', color: 'var(--kdl-muted-foreground)',
  },
  '.kui-lens-modes .kdl-ui-btn': {
    display: 'grid', gridTemplateColumns: '16px minmax(0, 1fr) 16px', gap: '10px',
    padding: '9px 11px', minHeight: '40px', height: 'auto', width: '100%',
    textAlign: 'left', whiteSpace: 'normal', lineHeight: '20px', fontSize: '13px',
    overflowWrap: 'anywhere',
  },
  '.kui-lens-modes .kdl-ui-btn > svg:first-child': { color: 'var(--kdl-muted-foreground)' },
  '.kui-lens-modes .kdl-ui-btn[aria-pressed="false"] > svg:last-child': { visibility: 'hidden' },
  '.kui-lens-modes .kdl-ui-btn[aria-pressed="true"]': {
    background: 'var(--kdl-accent)', color: 'var(--kdl-accent-foreground)',
  },
  '.kui-lens-modes footer .kdl-ui-btn': { gridTemplateColumns: '16px minmax(0, 1fr)' },
  '.kui-lens-modes progress': {
    display: 'block', width: '100%', height: '4px', margin: '6px 0', appearance: 'none',
    background: 'var(--kdl-muted)', border: 'none', borderRadius: 'var(--kdl-radius)', overflow: 'hidden',
  },
  '.kui-lens-modes progress::-webkit-progress-bar': { background: 'var(--kdl-muted)' },
  '.kui-lens-modes progress::-webkit-progress-value': { background: 'var(--kdl-primary)' },
  '.kui-lens-modes progress::-moz-progress-bar': { background: 'var(--kdl-primary)' },
  '@media (pointer: coarse)': { '.kui-lens-modes .kdl-ui-btn': { minHeight: '46px' } },
});
