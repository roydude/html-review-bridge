import archiver from 'archiver';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildExportBundle, type ExportOptions } from '@html-review-bridge/core';
import type { ReviewStore } from './store.js';

export interface FolderExportResult {
  outputDir: string;
  reviewMdPath: string;
  reviewJsonPath: string;
  imagePaths: string[];
}

export interface ZipExportResult {
  zipPath: string;
  includedCommentCount: number;
}

function safeSlug(input: string): string {
  return input
    .normalize('NFC')
    .replace(/\.html?$/i, '')
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'review';
}

export function exportBundleToFolder(
  store: ReviewStore,
  sessionId: string,
  destinationRoot: string,
  options: ExportOptions = {}
): FolderExportResult {
  const session = store.listSessions().find((s) => s.id === sessionId);
  if (!session) throw new Error(`Session not found: ${sessionId}`);

  const comments = store.getComments(sessionId);
  const bundle = buildExportBundle(session, comments, options);

  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
  const folderName = `review-bundle-${safeSlug(session.fileName || session.title)}-${stamp}`;
  const outputDir = path.join(destinationRoot, folderName);
  const imagesDir = path.join(outputDir, 'images');
  mkdirSync(imagesDir, { recursive: true });

  const reviewMdPath = path.join(outputDir, 'review.md');
  const reviewJsonPath = path.join(outputDir, 'review.json');
  writeFileSync(reviewMdPath, bundle.reviewMd, 'utf8');
  writeFileSync(reviewJsonPath, bundle.reviewJson, 'utf8');

  const imagePaths: string[] = [];
  for (const comment of bundle.includedComments) {
    const relImg = bundle.imageRelativePaths[comment.id];
    if (!relImg || !comment.capture) continue;
    const src = store.resolveCapturePath(sessionId, comment.capture.contextPngPath);
    if (!existsSync(src)) continue;
    const dst = path.join(outputDir, relImg);
    copyFileSync(src, dst);
    imagePaths.push(dst);
  }

  return {
    outputDir,
    reviewMdPath,
    reviewJsonPath,
    imagePaths
  };
}

export async function exportBundleToZip(
  store: ReviewStore,
  sessionId: string,
  zipFilePath: string,
  options: ExportOptions = {}
): Promise<ZipExportResult> {
  const session = store.listSessions().find((s) => s.id === sessionId);
  if (!session) throw new Error(`Session not found: ${sessionId}`);

  const comments = store.getComments(sessionId);
  const bundle = buildExportBundle(session, comments, options);
  mkdirSync(path.dirname(zipFilePath), { recursive: true });

  await new Promise<void>((resolve, reject) => {
    const output = createWriteStream(zipFilePath);
    const archive = archiver('zip', { zlib: { level: 6 } });

    output.on('close', () => resolve());
    archive.on('error', (err) => reject(err));
    archive.pipe(output);

    archive.append(bundle.reviewMd, { name: 'review.md' });
    archive.append(bundle.reviewJson, { name: 'review.json' });

    for (const comment of bundle.includedComments) {
      const relImg = bundle.imageRelativePaths[comment.id];
      if (!relImg || !comment.capture) continue;
      const src = store.resolveCapturePath(sessionId, comment.capture.contextPngPath);
      if (existsSync(src)) {
        archive.file(src, { name: relImg });
      }
    }

    void archive.finalize();
  });

  return {
    zipPath: zipFilePath,
    includedCommentCount: bundle.includedComments.length
  };
}
