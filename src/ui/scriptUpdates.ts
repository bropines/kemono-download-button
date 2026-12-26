import { t } from '../i18n';
import { el } from '../utils/dom';
import { badge, button, dialog, setButtonLoading, toast, type ToastHandle } from './kit';
import { settingSwitch } from './settings/controls';
import {
  checkUpdates, deferRelease, installUrl, latestRelease, markNotified, newer, pendingRelease,
  startUpdateChecks, updateSchedule, type Release,
} from '../services/scriptUpdates';

let notice: ToastHandle | undefined;
let redraw: (() => void) | undefined;
let available: Release | null = null;
const title = (item: Release) => t('updates.available', { version: item.version });

export function markUpdate(link: HTMLElement): void {
  if (!available && !link.hasAttribute('data-kdl-update')) return;
  link.toggleAttribute('data-kdl-update', !!available);
  const label = available ? title(available) : t('settings.nav.title');
  if (link.title !== label) link.title = label;
}

function refresh(announce = false): void {
  const item = available = pendingRelease();
  document.querySelectorAll<HTMLElement>('#kdl-settings-btn-sidebar, #kdl-settings-btn-header').forEach(markUpdate);
  redraw?.();
  if (!item || announce) notice?.dismiss();
  if (announce && item) {
    notice = toast({
      title: title(item), duration: 10000,
      action: { label: t('updates.details'), onClick: () => showRelease(item) },
    });
  }
}

export function startUpdateNotifications(): void {
  startUpdateChecks(refresh);
}

function showRelease(item: Release): void {
  notice?.dismiss();
  markNotified(item.version);
  const postpone = (skip: boolean) => {
    deferRelease(item.version, skip);
    handle.close();
    refresh();
    updateSchedule();
    toast({ title: t(skip ? 'updates.skipped' : 'updates.snoozed'), duration: 3000 });
  };
  const handle = dialog({
    title: title(item),
    size: 'md',
    content: [
      el('div', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }, textContent: item.notes || t('updates.empty') }),
      el('p', { textContent: t('updates.source', { host: new URL(installUrl).hostname }) }),
    ],
    footer: [
      button({ label: t('updates.skip'), variant: 'ghost', onClick: () => postpone(true) }),
      button({ label: t('updates.later'), variant: 'outline', onClick: () => postpone(false) }),
      button({ label: t('updates.install'), href: installUrl, target: '_blank', icon: 'download' }),
    ],
  });
  handle.open();
}

export function updateControls(): HTMLElement {
  const status = el('span', { className: 'kdl-settings__note' });
  status.setAttribute('role', 'status');
  const actions = el('div', { className: 'kdl-settings__row' });
  const check: HTMLButtonElement = button({
    label: t('updates.check'), variant: 'outline', size: 'sm',
    onClick: async () => {
      setButtonLoading(check, true);
      status.textContent = t('updates.checking');
      try {
        const item = await checkUpdates();
        refresh();
        if (!newer(item.version)) status.textContent = t('updates.current');
        else if (check.isConnected) showRelease(item);
      } catch {
        status.textContent = t('updates.failed');
      } finally {
        setButtonLoading(check, false);
        updateSchedule();
      }
    },
  });
  const draw = () => {
    const item = latestRelease();
    actions.replaceChildren(check);
    if (item) status.textContent = '';
    if (item) actions.append(
      badge({ text: 'v' + item.version, variant: 'secondary' }),
      button({ label: t('updates.details'), variant: 'link', size: 'sm', onClick: () => showRelease(item) })
    );
    actions.append(status);
  };
  draw();
  redraw = () => { if (actions.isConnected) draw(); else redraw = undefined; };
  return el('div', {}, [
    // Keep the switch last in its own group so the kit omits the row divider.
    el('div', {}, [settingSwitch('autoCheckUpdates', t('updates.auto'), t('updates.hint'), updateSchedule)]),
    actions,
  ]);
}
