import type {
  CommentRecord,
  CommentTag,
  ExportBundle,
  ExportOptions,
  ReviewSession
} from './types.js';
import { deriveRelativePath, sanitizeTextPaths } from './sanitizer.js';

const TAG_LABELS: Record<CommentTag, string> = {
  copy: '문구',
  layout: '레이아웃',
  data: '데이터',
  question: '질문'
};

function formatTag(tag?: CommentTag | null): string {
  return tag ? TAG_LABELS[tag] : '일반';
}

function formatSourceLabel(comment: CommentRecord): string {
  if (comment.captureSource === 'dom_booster') {
    return comment.targetType === 'element' ? 'DOM 요소' : 'DOM 영역';
  }
  return '화면 캡처';
}

function formatSectionLabel(comment: CommentRecord): string {
  const sec = comment.sectionContext;
  if (!sec) {
    return comment.captureSource === 'screen_overlay' ? '화면 영역 코멘트 (DOM 미수집)' : '문서 전체';
  }
  const parts: string[] = [];
  if (sec.identifier) parts.push(sec.identifier);
  if (sec.title && sec.title !== sec.identifier) parts.push(`"${sec.title}"`);
  return parts.length > 0 ? parts.join(' — ') : '문서 전체';
}

function padNum(n: number): string {
  return String(n).padStart(2, '0');
}

export function selectExportComments(
  comments: CommentRecord[],
  options: ExportOptions = {}
): CommentRecord[] {
  const includeResolved = options.includeResolved ?? false;
  const selectedSet = options.selectedCommentIds ? new Set(options.selectedCommentIds) : null;

  return comments
    .filter((c) => {
      if (c.status === 'dismissed') return false;
      if (selectedSet) return selectedSet.has(c.id);
      if (!includeResolved && c.status === 'resolved') return false;
      return true;
    })
    .sort((a, b) => a.number - b.number);
}

export function generateSingleCommentMarkdown(
  session: ReviewSession,
  comment: CommentRecord,
  excludeAbsolutePaths = true,
  captureFilePath?: string | null
): string {
  const relPath =
    session.relativePath ?? deriveRelativePath(session.canonicalPath, session.projectRootPath, session.fileName);
  const pathCtx = {
    canonicalPath: session.canonicalPath,
    projectRootPath: session.projectRootPath,
    relativePath: relPath
  };
  const displayPath = excludeAbsolutePaths ? relPath : (session.canonicalPath || relPath);
  const sectionLabel = formatSectionLabel(comment);

  const lines = [
    `[HTML 요소 참조] \`${displayPath}\` · ${sectionLabel}`
  ];

  if (comment.elementAnchor) {
    const a = comment.elementAnchor;
    const textPart = a.textQuote?.exact ? ` | 텍스트: "${a.textQuote.exact}"` : '';
    lines.push(`- 요소: \`<${a.tagName}>\`${textPart}`);
    const idParts: string[] = [];
    if (a.stableId) idParts.push(`id="${a.stableId}"`);
    for (const [k, v] of Object.entries(a.stableAttributes)) {
      idParts.push(`${k}="${v}"`);
    }
    const idStr = idParts.length > 0 ? `${idParts.join(', ')} | ` : '';
    lines.push(`- 경로: ${idStr}\`${a.cssPath}\``);
  } else if (comment.screenContext?.ocr?.text) {
    lines.push(`- 인식 텍스트 (로컬 OCR): "${comment.screenContext.ocr.text}"`);
  }

  if (comment.domGeometry) {
    const r = comment.domGeometry.documentRect;
    const vp = comment.domGeometry.viewport;
    lines.push(`- 위치: (${Math.round(r.x)}, ${Math.round(r.y)}, ${Math.round(r.width)}x${Math.round(r.height)}) @ ${vp.width}x${vp.height}`);
  } else if (comment.screenContext) {
    const r = comment.screenContext.selectionRect;
    lines.push(`- 화면 선택 영역: (${Math.round(r.x)}, ${Math.round(r.y)}, ${Math.round(r.width)}x${Math.round(r.height)})`);
  }

  if (comment.body.trim()) {
    lines.push(`- 코멘트: ${comment.body.trim()}`);
  }

  const raw = lines.join('\n');
  const sanitized = excludeAbsolutePaths ? sanitizeTextPaths(raw, pathCtx) : raw;
  if (captureFilePath && captureFilePath.trim()) {
    return `${sanitized}\n- 캡처 이미지: \`${captureFilePath.trim()}\``;
  }
  return sanitized;
}

export function buildExportBundle(
  session: ReviewSession,
  comments: CommentRecord[],
  options: ExportOptions = {}
): ExportBundle {
  const excludeAbsolutePaths = options.excludeAbsolutePaths ?? true;
  const includeAgentInstructions = options.includeAgentInstructions ?? true;
  const exportedAt = options.exportedAt ?? new Date().toISOString();

  const relPath =
    session.relativePath ?? deriveRelativePath(session.canonicalPath, session.projectRootPath, session.fileName);
  const pathCtx = {
    canonicalPath: session.canonicalPath,
    projectRootPath: session.projectRootPath,
    relativePath: relPath
  };

  const includedComments = selectExportComments(comments, options);
  const imageRelativePaths: Record<string, string> = {};

  includedComments.forEach((c) => {
    if (c.capture) {
      imageRelativePaths[c.id] = `images/comment-${padNum(c.number)}.png`;
    }
  });

  const docTitle = session.fileName || session.title;
  const displayPath = excludeAbsolutePaths ? relPath : (session.canonicalPath || relPath);
  const hashShort = session.contentHash ? session.contentHash.slice(0, 12) : '미연결';
  const openCount = includedComments.filter((c) => c.status === 'open').length;
  const reconfirmCount = includedComments.filter((c) => c.status === 'needs_reconfirm').length;

  const mdLines: string[] = [
    `# HTML 검토 요청: ${docTitle}`,
    '',
    `- **상대 경로:** \`${displayPath}\``,
    `- **문서 지문 (SHA-256):** \`${hashShort}\``,
    `- **검토 시각:** ${exportedAt}`,
    `- **포함 코멘트:** ${includedComments.length}건 (열림 ${openCount}${reconfirmCount > 0 ? `, 재확인 필요 ${reconfirmCount}` : ''})`,
    ''
  ];

  if (includeAgentInstructions) {
    mdLines.push(
      '> **수정 지침:** 아래 각 코멘트의 위치 정보와 첨부 캡처를 참고해 원본 HTML을 수정해 주세요.',
      '> 위치가 모호하거나 여러 후보가 보이면 임의로 바꾸지 말고 먼저 확인해 주세요.',
      ''
    );
  }

  for (const c of includedComments) {
    mdLines.push('---', '');
    const statusNote = c.status === 'needs_reconfirm' ? ' [재확인 필요]' : '';
    mdLines.push(`## #${c.number} [${formatSourceLabel(c)} · ${formatTag(c.tag)}] ${formatSectionLabel(c)}${statusNote}`);
    mdLines.push('');
    mdLines.push(`- **코멘트:** ${c.body.trim()}`);

    if (c.captureSource === 'dom_booster' && c.elementAnchor) {
      const a = c.elementAnchor;
      const textInfo = a.textQuote?.exact ? ` (\`${a.textQuote.exact}\`)` : '';
      mdLines.push(`- **대상 요소:** \`<${a.tagName}>\`${textInfo}`);
      const stableEntries: string[] = [];
      if (a.stableId) stableEntries.push(`id="${a.stableId}"`);
      for (const [k, v] of Object.entries(a.stableAttributes)) {
        stableEntries.push(`${k}="${v}"`);
      }
      if (stableEntries.length > 0) {
        mdLines.push(`- **안정 식별자:** \`${stableEntries.join(' ')}\``);
      }
      mdLines.push(`- **CSS 경로:** \`${a.cssPath}\``);
      if (a.textQuote && (a.textQuote.prefix || a.textQuote.suffix)) {
        mdLines.push(`- **주변 문맥:** \`...${a.textQuote.prefix}\` **\`${a.textQuote.exact}\`** \`${a.textQuote.suffix}...\``);
      }
      if (a.overlappingElements && a.overlappingElements.length > 0) {
        mdLines.push(`- **겹치는 요소 후보:** ${a.overlappingElements.map((o) => `\`${o.cssPath}\``).join(', ')}`);
      }
    }

    if (c.captureSource === 'screen_overlay' && c.screenContext) {
      const sc = c.screenContext;
      if (sc.ocr?.text) {
        mdLines.push(`- **영역 내 인식 텍스트 (로컬 OCR):** \`${sc.ocr.text}\``);
      }
      if (sc.windowTitleHint) {
        mdLines.push(`- **창 제목 단서:** ${sc.windowTitleHint}`);
      }
      const r = sc.selectionRect;
      mdLines.push(`- **화면 위치:** 디스플레이 \`${sc.displayBounds.width}x${sc.displayBounds.height}\` (배율 ${sc.scaleFactor}x) · 선택 영역 \`(${Math.round(r.x)}, ${Math.round(r.y)}, ${Math.round(r.width)}x${Math.round(r.height)})\``);
    } else if (c.domGeometry) {
      const g = c.domGeometry;
      const r = g.documentRect;
      mdLines.push(`- **화면 위치:** 뷰포트 \`${g.viewport.width}x${g.viewport.height}\` (확대 ${Math.round(g.viewport.zoomFactor * 100)}%, DPR ${g.viewport.devicePixelRatio}) · 영역 \`(${Math.round(r.x)}, ${Math.round(r.y)}, ${Math.round(r.width)}x${Math.round(r.height)})\``);
    }

    const imgRel = imageRelativePaths[c.id];
    if (imgRel) {
      mdLines.push(`- **캡처:** \`${imgRel}\``);
    }
    mdLines.push('');
  }

  let reviewMd = mdLines.join('\n');
  if (excludeAbsolutePaths) {
    reviewMd = sanitizeTextPaths(reviewMd, pathCtx);
  }

  const jsonPayload = {
    schemaVersion: '1.0.0',
    exportedAt,
    privacy: {
      absolutePathsExcluded: excludeAbsolutePaths
    },
    document: {
      title: session.title,
      fileName: session.fileName,
      relativePath: relPath,
      ...(excludeAbsolutePaths ? {} : { canonicalPath: session.canonicalPath }),
      pageUrl: session.pageUrl && excludeAbsolutePaths ? sanitizeTextPaths(session.pageUrl, pathCtx) : session.pageUrl,
      contentHash: session.contentHash
    },
    comments: includedComments.map((c) => ({
      id: c.id,
      number: c.number,
      captureSource: c.captureSource,
      targetType: c.targetType,
      status: c.status,
      tag: c.tag ?? null,
      body: excludeAbsolutePaths ? sanitizeTextPaths(c.body, pathCtx) : c.body,
      sectionContext: c.sectionContext ?? null,
      elementAnchor: c.elementAnchor
        ? {
            ...c.elementAnchor,
            outerHtmlSnippet: excludeAbsolutePaths
              ? sanitizeTextPaths(c.elementAnchor.outerHtmlSnippet, pathCtx)
              : c.elementAnchor.outerHtmlSnippet
          }
        : null,
      domGeometry: c.domGeometry ?? null,
      screenContext: c.screenContext
        ? {
            ...c.screenContext,
            windowTitleHint:
              c.screenContext.windowTitleHint && excludeAbsolutePaths
                ? sanitizeTextPaths(c.screenContext.windowTitleHint, pathCtx)
                : c.screenContext.windowTitleHint ?? null
          }
        : null,
      capture: imageRelativePaths[c.id]
        ? {
            relativeFile: imageRelativePaths[c.id],
            width: c.capture?.width ?? null,
            height: c.capture?.height ?? null
          }
        : null,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt
    }))
  };

  let reviewJson = JSON.stringify(jsonPayload, null, 2);
  if (excludeAbsolutePaths) {
    reviewJson = sanitizeTextPaths(reviewJson, pathCtx);
  }

  return {
    reviewMd,
    reviewJson,
    includedComments,
    imageRelativePaths
  };
}
