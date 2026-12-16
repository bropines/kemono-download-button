import { keepInHead } from './page';
import { readStored } from '../state/gmStorage';
import { addKitStyles, getKitMotion, setKitMotion } from '../ui/kit';

let disabled = false;
export function reducedMotion(): boolean {
  return disabled || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
}

const rules = '{ animation: none !important; transition: none !important; scroll-behavior: auto !important; }';

export function applyMotion(off: boolean): void {
  disabled = off;
  document.documentElement.toggleAttribute('data-kdl-no-motion', off);
  if (!document.body) return;
  if (!off && getKitMotion() !== 'off') return;
  setKitMotion(off ? 'off' : null);
  if (off) addKitStyles('motion-off', ':host([data-motion="off"]) * ' + rules +
    ' :host([data-motion="off"]) *::before, :host([data-motion="off"]) *::after ' + rules);
}

export function initMotion(): void {
  const style = keepInHead(document.createElement('style'));
  style.id = 'kdl-motion';
  const scope = 'html[data-kdl-no-motion]';
  style.textContent = [scope, scope + ' *', scope + ' *::before', scope + ' *::after'].join(', ') + rules;
  (document.head || document.documentElement).appendChild(style);
  applyMotion(readStored('disableAnimations', false));
  if (!document.body) document.addEventListener('DOMContentLoaded', () => applyMotion(disabled), { once: true });
}
