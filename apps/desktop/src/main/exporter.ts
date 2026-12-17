import archiver from 'archiver';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildExportBundle,
  generateSingleCommentMarkdown,
  type CommentRecord,
  type ExportOptions
} from '@html-review-bridge/core';
import type { ReviewStore } from './store.js';

export interface FolderExportResult {
  outputDir: string;
  reviewMdPath: string;
  reviewJsonPath: string;
  imagePaths: string[];
  includedCommentIds: string[];
}

export interface SingleItemExportResult {
  outputDir: string;
  markdown: string;
  imagePath: string | null;
}

export interface ZipExportResult {
  zipPath: string;
  includedCommentCount: number;
  includedCommentIds: string[];
}

/** Keep local clipboard references usable without exposing a username or volume prefix. */
export function clipboardPath(filePath: string, excludeAbsolutePaths: boolean): string {
  if (!excludeAbsolutePaths) return filePath;
  const relative = path.relative(os.homedir(), filePath);
  if (relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return path.basename(filePath);
  return `~/${relative.split(path.sep).join('/')}`;
}

function safeSlug(input: string): string {
  return input
    .normalize('NFC')
    .replace(/\.html?$/i, '')
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'review';
}

function localTimestampSlug(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds())
  ].join('-');
}

export function exportBundleToFolder(
  store: ReviewStore,
  sessionId: string,
  destinationRoot?: string,
  options: ExportOptions = {},
  trackForCleanup = true,
  graceMs = 5 * 60 * 1000
): FolderExportResult {
  const session = store.listSessions().find((s) => s.id === sessionId);
  if (!session) throw new Error(`Session not found: ${sessionId}`);

  const rootDir = destinationRoot || store.getExportRootDir();
  const comments = store.getComments(sessionId);
  const effectiveOptions: ExportOptions = {
    language: store.getSettings().language,
    ...options
  };
  const bundle = buildExportBundle(session, comments, effectiveOptions);

  const stamp = localTimestampSlug();
  const folderName = `review-bundle-${safeSlug(session.fileName || session.title)}-${stamp}`;
  const outputDir = path.join(rootDir, folderName);
  const imagesDir = path.join(outputDir, 'images');
  mkdirSync(imagesDir, { recursive: true });

  const reviewMdPath = path.join(outputDir, 'review.md');
  const reviewJsonPath = path.join(outputDir, 'review.json');
  writeFileSync(reviewMdPath, bundle.reviewMd, 'utf8');
  writeFileSync(reviewJsonPath, bundle.reviewJson, 'utf8');

  const imagePaths: string[] = [];
  for (const comment of bundle.includedComments) {
    const relImg = bundle.imageRelativePaths[comment.id];
    if (relImg && comment.capture) {
      const src = store.resolveCapturePath(sessionId, comment.capture.contextPngPath);
      if (existsSync(src)) {
        const dst = path.join(outputDir, relImg);
        copyFileSync(src, dst);
        imagePaths.push(dst);
      }
    }
    const refRels = bundle.attachmentRelativePaths?.[comment.id];
    if (refRels && comment.attachments) {
      comment.attachments.forEach((att, idx) => {
        const relAtt = refRels[idx];
        if (!relAtt) return;
        const src = store.resolveCapturePath(sessionId, att.contextPngPath);
        if (existsSync(src)) {
          const dst = path.join(outputDir, relAtt);
          copyFileSync(src, dst);
          imagePaths.push(dst);
        }
      });
    }
  }

  const includedCommentIds = bundle.includedComments.map((c) => c.id);
  if (trackForCleanup) {
    store.recordExportedBundle({
      dirPath: outputDir,
      rootDir,
      sessionId,
      commentIds: includedCommentIds,
      graceMs
    });
  }

  return {
    outputDir,
    reviewMdPath,
    reviewJsonPath,
    imagePaths,
    includedCommentIds
  };
}

/**
 * Exports a single comment + its screenshot PNG into a timestamped folder inside the configured
 * export root directory so single-item copy always carries a readable image path for AI agents.
 */
export function exportSingleCommentForCopy(
  store: ReviewStore,
  sessionId: string,
  comment: CommentRecord,
  excludeAbsolutePaths = true,
  graceMs = 5 * 60 * 1000
): SingleItemExportResult {
  const session = store.listSessions().find((s) => s.id === sessionId);
  if (!session) throw new Error(`Session not found: ${sessionId}`);

  const rootDir = store.getExportRootDir();
  const stamp = localTimestampSlug();
  const numStr = String(comment.number).padStart(2, '0');
  const outputDir = path.join(rootDir, `review-item-${numStr}-${stamp}`);
  mkdirSync(outputDir, { recursive: true });

  let imagePath: string | null = null;
  if (comment.capture?.contextPngPath) {
    const src = store.resolveCapturePath(sessionId, comment.capture.contextPngPath);
    if (existsSync(src)) {
      const dst = path.join(outputDir, `comment-${numStr}.png`);
      copyFileSync(src, dst);
      imagePath = dst;
    }
  }

  const markdown = generateSingleCommentMarkdown(
    session,
    comment,
    excludeAbsolutePaths,
    imagePath && clipboardPath(imagePath, excludeAbsolutePaths),
    store.getSettings().language
  );
  writeFileSync(path.join(outputDir, 'review.md'), markdown, 'utf8');

  store.recordExportedBundle({
    dirPath: outputDir,
    rootDir,
    sessionId,
    commentIds: [comment.id],
    graceMs
  });

  return {
    outputDir,
    markdown,
    imagePath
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
  const effectiveOptions: ExportOptions = {
    language: store.getSettings().language,
    ...options
  };
  const bundle = buildExportBundle(session, comments, effectiveOptions);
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
      if (relImg && comment.capture) {
        const src = store.resolveCapturePath(sessionId, comment.capture.contextPngPath);
        if (existsSync(src)) {
          archive.file(src, { name: relImg });
        }
      }
      const refRels = bundle.attachmentRelativePaths?.[comment.id];
      if (refRels && comment.attachments) {
        comment.attachments.forEach((att, idx) => {
          const relAtt = refRels[idx];
          if (!relAtt) return;
          const src = store.resolveCapturePath(sessionId, att.contextPngPath);
          if (existsSync(src)) {
            archive.file(src, { name: relAtt });
          }
        });
      }
    }

    void archive.finalize();
  });

  return {
    zipPath: zipFilePath,
    includedCommentCount: bundle.includedComments.length,
    includedCommentIds: bundle.includedComments.map((c) => c.id)
  };
}
