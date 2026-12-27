import { t } from '../../i18n';
import { lensModeStyles } from '../../styles/components/lensMode.styles';
import { addKitStyles, button, kitIcon, popover, setActionState, tooltip } from '../kit';
import type { LensMode, LensSession } from '../../features/kui/lensSession';

export function lensModeMenu(session: LensSession, expanded: boolean) {
  const title = t('kui.lens.modes');
  const trigger = tooltip(button({
    icon: 'chevron-down', variant: 'secondary', size: 'icon', ariaLabel: title, className: 'kui-action-btn',
  }), { text: title, side: 'bottom' });
  const list = document.createElement('div');
  addKitStyles('kui-lens-modes', lensModeStyles);
  const menu = popover({
    trigger, content: list, ariaLabel: title, align: expanded ? 'end' : 'start', className: 'kui-lens-modes',
    onOpenChange: open => {
      // The kit focuses the first action by default. Resume at the active mode instead.
      if (open) requestAnimationFrame(() => {
        if (menu.isOpen()) choices.get(session.mode)?.focus({ preventScroll: true });
      });
    },
  });
  const choices = new Map<LensMode, HTMLButtonElement>();
  const group = (name: string) => {
    const section = document.createElement('div');
    section.className = 'kui-lens-group';
    section.setAttribute('role', 'group');
    section.setAttribute('aria-label', name);
    const heading = document.createElement('div');
    heading.className = 'kui-lens-caption';
    heading.textContent = name;
    section.append(heading);
    list.append(section);
    return section;
  };
  const action = (mode: LensMode, icon: Parameters<typeof kitIcon>[0]) => button({
    label: t(`kui.lens.mode.${mode}`), icon, variant: 'ghost',
    iconRight: mode === 'off' ? undefined : 'check',
    onClick: () => { menu.close(); if (mode !== session.mode) session.select(mode); },
  });
  const batch = group(t('kui.lens.batch'));
  const paging = group(t('kui.lens.paging'));
  choices.set('all', action('all', 'images'));
  choices.set('ten', action('ten', 'list'));
  choices.set('browse', action('browse', 'gallery-horizontal-end'));
  choices.set('inline', action('inline', 'scroll-text'));
  choices.forEach((choice, mode) => (mode === 'all' || mode === 'ten' ? batch : paging).append(choice));

  const footer = document.createElement('footer');
  const status = document.createElement('div');
  status.className = 'kui-lens-caption';
  const label = document.createElement('span');
  const progress = document.createElement('progress');
  status.append(label, progress);
  footer.append(status, action('off', 'rotate-ccw'));
  list.append(footer);

  const update = () => {
    const active = session.mode !== 'off';
    footer.hidden = !active;
    setActionState(trigger, active);
    choices.forEach((choice, mode) => setActionState(choice, mode === session.mode));
    status.hidden = !session.total;
    label.textContent = session.total ? t(session.skipped ? 'kui.lens.progress' : 'kui.lens.processed', {
      done: session.done, total: session.total, skipped: session.skipped,
    }) : '';
    progress.max = session.total || 1;
    progress.value = session.done;
    progress.setAttribute('aria-label', title);
    trigger.setAttribute('aria-label', label.textContent ? title + ' · ' + label.textContent : title);
    trigger.dataset.mode = session.mode;
  };
  const unsubscribe = session.subscribe(update);
  update();
  return { trigger, dispose: () => { unsubscribe(); menu.close(); } };
}
