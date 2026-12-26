// Wait for the reader to stay on the post. Resolve the real link only at idle:
// HTMX can replace the post header, and the link carries the boost target.
export function warmPostCreator(prefetch: (link: HTMLAnchorElement) => void): () => void {
  const post = window.location.pathname;
  const creator = /^(\/[^/]+\/user\/[^/]+)\/post\/[^/]+\/?$/.exec(post)?.[1];
  if (!creator) return () => {};

  let stopped = false;
  let timer: number | undefined;
  let idle: number | undefined;

  function cancel(): void {
    window.clearTimeout(timer);
    if (idle !== undefined) window.cancelIdleCallback(idle);
    idle = undefined;
  }

  function stop(): void {
    stopped = true;
    cancel();
    document.removeEventListener('visibilitychange', schedule);
  }

  function run(): void {
    idle = undefined;
    if (stopped || document.hidden) return;
    stop();
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (window.location.pathname !== post || !navigator.onLine || connection?.saveData ||
        ['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '')) return;

    for (const link of document.querySelectorAll<HTMLAnchorElement>('.post__user a[href], a.post__user-name[href], a.post__user-profile[href]')) {
      if ((link.target && link.target !== '_self') || link.matches('[download], [hx-get], [hx-post]') ||
          link.closest('[hx-boost="false"]')) continue;
      if (link.origin !== window.location.origin || link.search || link.hash || link.pathname.replace(/\/$/, '') !== creator) continue;
      prefetch(link);
      break;
    }
  }

  function schedule(): void {
    cancel();
    if (document.hidden || stopped) return;
    timer = window.setTimeout(() => {
      if (window.requestIdleCallback) idle = window.requestIdleCallback(run);
      else run();
    }, 1200);
  }

  document.addEventListener('visibilitychange', schedule);
  schedule();
  return stop;
}
