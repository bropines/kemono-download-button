import { KUI_STORAGE_KEYS } from '../../config/storage';
import { readStored, writeStored } from '../../state/gmStorage';
import { NothingToTranslate, prepareTranslation } from '../../services/lensImages';

export type LensMode = 'all' | 'ten' | 'browse' | 'inline' | 'off';

/** One post owns the queue. Background work only prepares answers, never full-size canvases. */
export class LensSession {
  mode: LensMode;
  done = 0;
  skipped = 0;
  total = 0;
  private generation = 0;
  private listeners = new Set<(changed: boolean) => void>();

  constructor(private links: HTMLAnchorElement[], private connected: () => boolean) {
    const saved = readStored<string>(KUI_STORAGE_KEYS.LENS_BROWSE_MODE, 'off');
    this.mode = saved === 'inline' || saved === 'browse' ? saved : 'off';
  }

  includes(index: number, expanded: boolean): boolean {
    if (this.mode === 'inline') return !expanded;
    if (this.mode === 'ten') return index < 10;
    return this.mode === 'all' || this.mode === 'browse';
  }

  subscribe(listener: (changed: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(changed: boolean) {
    this.listeners.forEach(listener => listener(changed));
  }

  select(mode: LensMode) {
    const generation = ++this.generation;
    // Batch jobs are one-off actions. Restoring originals also clears the saved preference.
    if (mode === 'browse' || mode === 'inline' || mode === 'off') {
      writeStored(KUI_STORAGE_KEYS.LENS_BROWSE_MODE, mode);
    }
    this.mode = mode;
    this.done = this.skipped = 0;
    this.total = mode === 'all' ? this.links.length : mode === 'ten' ? Math.min(10, this.links.length) : 0;
    this.notify(true);
    if (this.total) void this.run(generation);
  }

  private async run(generation: number) {
    const active = () => generation === this.generation && this.connected();
    for (let i = 0; i < this.total && active(); i++) {
      const link = this.links[i];
      try {
        await prepareTranslation(link.dataset.originalPath || link.href);
      } catch (error) {
        if (!active()) return;
        this.skipped++;
        // Don't hammer Lens after a rate limit.
        if (!(error instanceof NothingToTranslate) && /HTTP 429/.test(String(error))) {
          this.skipped += this.total - i - 1;
          this.done = this.total;
          this.notify(false);
          return;
        }
      }
      if (!active()) return;
      this.done++;
      this.notify(false);
    }
  }
}
