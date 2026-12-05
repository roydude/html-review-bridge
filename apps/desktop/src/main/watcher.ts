import chokidar, { type FSWatcher } from 'chokidar';
import path from 'node:path';

export class DocumentWatcher {
  private watcher: FSWatcher | null = null;
  private watchedFile: string | null = null;

  watch(localHtmlPath: string, onChange: (changedPath: string) => void): void {
    const resolved = path.resolve(localHtmlPath);
    if (this.watchedFile === resolved && this.watcher) return;
    this.stop();

    this.watchedFile = resolved;
    this.watcher = chokidar.watch(resolved, {
      ignoreInitial: true,
      awaitWriteFinish: { stabilityThreshold: 220, pollInterval: 80 }
    });

    this.watcher.on('change', () => {
      onChange(resolved);
    });
  }

  stop(): void {
    if (this.watcher) {
      void this.watcher.close();
      this.watcher = null;
    }
    this.watchedFile = null;
  }
}
