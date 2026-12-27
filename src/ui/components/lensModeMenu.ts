import { t } from '../../i18n';
import { button, kitIcon, popover, setActionState, tooltip } from '../kit';
import type { LensMode, LensSession } from '../../features/kui/lensSession';

export function lensModeMenu(session: LensSession, expanded: boolean) {
  const title = t('kui.lens.modes');
  const trigger = tooltip(button({
    icon: 'chevron-down', variant: 'secondary', size: 'icon', ariaLabel: title, className: 'kui-action-btn',
  }), { text: title, side: 'bottom' });
  const list = document.createElement('div');
  Object.assign(list.style, { display: 'grid', gap: '4px', maxWidth: '80vw' });
  const menu = popover({ trigger, content: list, ariaLabel: title, align: expanded ? 'end' : 'start' });
  const modes: LensMode[] = ['all', 'ten', 'browse', 'inline', 'off'];
  const choices = modes.map(mode => {
    const choice = button({
      label: t(`kui.lens.mode.${mode}`), variant: 'ghost',
      onClick: () => { menu.close(); session.select(mode); },
    });
    Object.assign(choice.style, { justifyContent: 'flex-start', whiteSpace: 'normal', height: 'auto', textAlign: 'left' });
    list.append(choice);
    return choice;
  });
  const status = document.createElement('small');
  status.setAttribute('role', 'status');
  list.append(status);
  const update = () => {
    const active = session.mode !== 'off';
    setActionState(trigger, active);
    choices.forEach((choice, i) => {
      const selected = modes[i] === session.mode;
      if (choice.getAttribute('aria-pressed') === String(selected)) return;
      setActionState(choice, selected);
      choice.querySelector('svg')?.remove();
      if (selected) choice.prepend(kitIcon('check'));
    });
    status.textContent = session.total ? t('kui.lens.progress', {
      done: session.done, total: session.total, skipped: session.skipped,
    }) : '';
    status.hidden = !session.total;
    trigger.setAttribute('aria-label', status.textContent ? title + ' · ' + status.textContent : title);
    trigger.dataset.mode = session.mode;
  };
  const unsubscribe = session.subscribe(update);
  update();
  return { trigger, dispose: () => { unsubscribe(); menu.close(); } };
}
