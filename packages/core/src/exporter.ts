import type {
  AppLanguage,
  CommentRecord,
  CommentTag,
  ExportBundle,
  ExportOptions,
  ReviewSession,
  ScreenOverlayContext
} from './types.js';
import { deriveRelativePath, fileUrlToLocalPath, sanitizePageUrl, sanitizeTextPaths, sanitizeWindowTitle } from './sanitizer.js';

const TAG_LABELS: Record<AppLanguage, Record<CommentTag, string>> = {
  en: {
    copy: 'Copy',
    layout: 'Layout',
    data: 'Data',
    question: 'Question'
  },
  ko: {
    copy: '문구',
    layout: '레이아웃',
    data: '데이터',
    question: '질문'
  }
};

function formatTag(tag: CommentTag | null | undefined, lang: AppLanguage): string {
  if (!tag) return lang === 'ko' ? '일반' : 'General';
  return TAG_LABELS[lang][tag];
}

function formatSourceLabel(comment: CommentRecord, lang: AppLanguage): string {
  if (comment.captureSource === 'dom_booster') {
    if (lang === 'ko') {
      return comment.targetType === 'element' ? 'DOM 요소' : 'DOM 영역';
    }
    return comment.targetType === 'element' ? 'DOM Element' : 'DOM Area';
  }
  return lang === 'ko' ? '화면 캡처' : 'Screen Capture';
}

function formatSectionLabel(comment: CommentRecord, lang: AppLanguage): string {
  const sec = comment.sectionContext;
  if (!sec) {
    if (comment.captureSource === 'screen_overlay') {
      return lang === 'ko' ? '화면 영역 코멘트 (DOM 미수집)' : 'Screen Area Comment (No DOM)';
    }
    return lang === 'ko' ? '문서 전체' : 'Whole Document';
  }
  const parts: string[] = [];
  if (sec.identifier) parts.push(sec.identifier);
  if (sec.title && sec.title !== sec.identifier) parts.push(`"${sec.title}"`);
  return parts.length > 0 ? parts.join(' — ') : lang === 'ko' ? '문서 전체' : 'Whole Document';
}

function padNum(n: number): string {
  return String(n).padStart(2, '0');
}

function documentPath(session: ReviewSession): string | null {
  if (session.relativePath) return session.relativePath;
  if (!session.canonicalPath) return session.fileName;
  return deriveRelativePath(session.canonicalPath, session.projectRootPath, session.fileName);
}

function exportScreenContext(sc: ScreenOverlayContext, session: ReviewSession): ScreenOverlayContext {
  // Old/imported records may still contain raw browser URLs or local paths.
  const hint = sc.relativePathHint || sc.pageUrl;
  const localPath = hint && (fileUrlToLocalPath(hint) || (/^(?:[a-z]:)?[\\/]/i.test(hint) ? hint : null));
  return {
    ...sc,
    pageUrl: sanitizePageUrl(sc.pageUrl),
    relativePathHint: localPath ? deriveRelativePath(localPath, session.projectRootPath, null) : sc.relativePathHint,
    windowTitleHint: sanitizeWindowTitle(sc.windowTitleHint)
  };
}

function formatSelection(sc: ScreenOverlayContext): string {
  const rects = sc.selectionRects?.length ? sc.selectionRects : [sc.selectionRect];
  return rects.map((r, index) => {
    const coords = `(${Math.round(r.x)}, ${Math.round(r.y)}, ${Math.round(r.width)}x${Math.round(r.height)})`;
    return rects.length > 1 ? `#${index + 1} ${coords}` : coords;
  }).join(' · ');
}

function formatLayout(sc: ScreenOverlayContext): string | null {
  const wb = sc.windowBounds;
  return sc.layoutHint || (wb && `${Math.round(wb.width)}x${Math.round(wb.height)}`) || null;
}

function formatCaptureSummary(sc: ScreenOverlayContext): string {
  const page = sc.relativePathHint || sc.pageUrl;
  return [page, sc.windowTitleHint, formatLayout(sc)].filter(Boolean).join(' · ')
    || `${sc.displayBounds.width}x${sc.displayBounds.height}`;
}

export function selectExportComments(
  comments: CommentRecord[],
  options: ExportOptions = {}
): CommentRecord[] {
  const includeResolved = options.includeResolved ?? false;
  const includeSent = options.includeSent ?? false;
  const selectedSet = options.selectedCommentIds ? new Set(options.selectedCommentIds) : null;

  return comments
    .filter((c) => {
      if (c.status === 'dismissed') return false;
      if (selectedSet) return selectedSet.has(c.id);
      if (!includeResolved && c.status === 'resolved') return false;
      if (!includeSent && c.status === 'sent') return false;
      return true;
    })
    .sort((a, b) => a.number - b.number);
}

export function generateSingleCommentMarkdown(
  session: ReviewSession,
  comment: CommentRecord,
  excludeAbsolutePaths = true,
  captureFilePath?: string | null,
  language: AppLanguage = 'en'
): string {
  const ko = language === 'ko';
  const relPath = documentPath(session);
  const pathCtx = {
    canonicalPath: session.canonicalPath,
    projectRootPath: session.projectRootPath,
    relativePath: relPath
  };
  const sc = comment.screenContext && exportScreenContext(comment.screenContext, session);
  const displayPath = sc?.relativePathHint || sc?.pageUrl ||
    (!excludeAbsolutePaths && session.canonicalPath) || relPath || sanitizePageUrl(session.pageUrl) || session.title;
  const sectionLabel = formatSectionLabel(comment, language);

  const lines = [
    `${ko ? '[HTML 요소 참조]' : '[HTML Element Reference]'} \`${displayPath}\` · ${sectionLabel}`
  ];

  if (comment.elementAnchor) {
    const a = comment.elementAnchor;
    const textPart = a.textQuote?.exact
      ? ` | ${ko ? '텍스트' : 'Text'}: "${a.textQuote.exact}"`
      : '';
    lines.push(`- ${ko ? '요소' : 'Element'}: \`<${a.tagName}>\`${textPart}`);
    const idParts: string[] = [];
    if (a.stableId) idParts.push(`id="${a.stableId}"`);
    for (const [k, v] of Object.entries(a.stableAttributes)) {
      idParts.push(`${k}="${v}"`);
    }
    const idStr = idParts.length > 0 ? `${idParts.join(', ')} | ` : '';
    lines.push(`- ${ko ? '경로' : 'Path'}: ${idStr}\`${a.cssPath}\``);
  } else if (sc) {
    if (sc.windowTitleHint) lines.push(`- ${ko ? '창 제목' : 'Window'}: ${sc.windowTitleHint}`);
    if (sc.ocr?.text?.trim()) {
      lines.push(`- ${ko ? '인식 텍스트 (로컬 OCR)' : 'Recognized text (Local OCR)'}: "${sc.ocr.text}"`);
    }
  }

  if (comment.domGeometry) {
    const r = comment.domGeometry.documentRect;
    const vp = comment.domGeometry.viewport;
    lines.push(
      `- ${ko ? '위치' : 'Position'}: (${Math.round(r.x)}, ${Math.round(r.y)}, ${Math.round(r.width)}x${Math.round(r.height)}) @ ${vp.width}x${vp.height}`
    );
  } else if (sc) {
    const layout = formatLayout(sc);
    lines.push(
      `- ${ko ? '화면 선택 영역' : 'Screen selection'}: ${formatSelection(sc)}${layout ? ` @ ${layout}` : ''}`
    );
  }

  if (comment.body.trim()) {
    lines.push(`- ${ko ? '코멘트' : 'Comment'}: ${comment.body.trim()}`);
  }

  const raw = lines.join('\n');
  const sanitized = excludeAbsolutePaths ? sanitizeTextPaths(raw, pathCtx) : raw;
  const capturePath = captureFilePath?.trim();
  if (capturePath) {
    const image = excludeAbsolutePaths && /^(?:[a-z]:)?[\\/]/i.test(capturePath)
      ? capturePath.split(/[\\/]/).pop()
      : capturePath;
    return `${sanitized}\n- ${ko ? '캡처 이미지' : 'Screenshot'}: \`${image}\``;
  }
  return sanitized;
}

export function buildExportBundle(
  session: ReviewSession,
  comments: CommentRecord[],
  options: ExportOptions = {}
): ExportBundle {
  const language: AppLanguage = options.language ?? 'en';
  const ko = language === 'ko';
  const excludeAbsolutePaths = options.excludeAbsolutePaths ?? true;
  const includeAgentInstructions = options.includeAgentInstructions ?? true;
  const exportedAt = options.exportedAt ?? new Date().toISOString();

  const relPath = documentPath(session);
  const pathCtx = {
    canonicalPath: session.canonicalPath,
    projectRootPath: session.projectRootPath,
    relativePath: relPath
  };

  const includedComments = selectExportComments(comments, options).map((c) =>
    c.screenContext ? { ...c, screenContext: exportScreenContext(c.screenContext, session) } : c
  );
  const imageRelativePaths: Record<string, string> = {};
  const attachmentRelativePaths: Record<string, string[]> = {};

  includedComments.forEach((c) => {
    if (c.capture) {
      imageRelativePaths[c.id] = `images/comment-${padNum(c.number)}.png`;
    }
    if (c.attachments && c.attachments.length > 0) {
      attachmentRelativePaths[c.id] = c.attachments.map(
        (_att, idx) => `images/comment-${padNum(c.number)}-ref-${idx + 1}.png`
      );
    }
  });

  const docTitle = session.fileName || session.title;
  const displayPath = excludeAbsolutePaths ? relPath : (session.canonicalPath || relPath);
  const captures = [...new Set(includedComments.flatMap((c) =>
    c.screenContext ? [formatCaptureSummary(c.screenContext)] : []
  ))];
  const pageUrl = sanitizePageUrl(session.pageUrl);
  const sourceLines: string[] = [];
  if (displayPath) {
    sourceLines.push(`- **${ko ? '상대 경로' : 'Relative Path'}:** \`${displayPath}\``);
    if (session.contentHash) {
      sourceLines.push(`- **${ko ? '문서 지문' : 'Document Fingerprint'} (SHA-256):** \`${session.contentHash.slice(0, 12)}\``);
    }
  } else if (captures.length > 0) {
    const more = captures.length > 1 ? (ko ? ` 외 ${captures.length - 1}개` : ` (+${captures.length - 1} more)`) : '';
    sourceLines.push(`- **${ko ? '캡처 화면' : 'Captured Screen'}:** \`${captures[0]}\`${more}`);
  } else if (pageUrl) {
    sourceLines.push(`- **${ko ? '페이지' : 'Page'}:** \`${pageUrl}\``);
  }
  const openCount = includedComments.filter((c) => c.status === 'open').length;
  const reconfirmCount = includedComments.filter((c) => c.status === 'needs_reconfirm').length;

  const mdLines: string[] = ko
    ? [
        `# HTML 검토 요청: ${docTitle}`,
        '',
        ...sourceLines,
        `- **검토 시각:** ${exportedAt}`,
        `- **포함 코멘트:** ${includedComments.length}건 (열림 ${openCount}${reconfirmCount > 0 ? `, 재확인 필요 ${reconfirmCount}` : ''})`,
        ''
      ]
    : [
        `# HTML Review Request: ${docTitle}`,
        '',
        ...sourceLines,
        `- **Reviewed At:** ${exportedAt}`,
        `- **Included Comments:** ${includedComments.length} (${openCount} open${reconfirmCount > 0 ? `, ${reconfirmCount} needs reconfirm` : ''})`,
        ''
      ];

  if (includeAgentInstructions) {
    if (ko) {
      mdLines.push(
        '> **수정 지침:** 아래 각 코멘트의 위치 정보와 첨부 캡처를 참고해 원본 HTML을 수정해 주세요.',
        '> 위치가 모호하거나 여러 후보가 보이면 임의로 바꾸지 말고 먼저 확인해 주세요.',
        ''
      );
    } else {
      mdLines.push(
        '> **Instructions:** Use the location metadata and attached screenshots below to update the source HTML.',
        '> If a target is ambiguous or matches multiple elements, ask for confirmation instead of guessing.',
        ''
      );
    }
  }

  if (options.customNote?.trim()) {
    mdLines.push(
      `> **${ko ? '추가 지침' : 'Additional Instructions'}:** ${options.customNote.trim()}`,
      ''
    );
  }

  for (const c of includedComments) {
    mdLines.push('---', '');
    const statusNote =
      c.status === 'needs_reconfirm' ? (ko ? ' [재확인 필요]' : ' [Needs Reconfirm]') : '';
    mdLines.push(
      `## #${c.number} [${formatSourceLabel(c, language)} · ${formatTag(c.tag, language)}] ${formatSectionLabel(c, language)}${statusNote}`
    );
    mdLines.push('');
    mdLines.push(`- **${ko ? '코멘트' : 'Comment'}:** ${c.body.trim()}`);

    if (c.captureSource === 'dom_booster' && c.elementAnchor) {
      const a = c.elementAnchor;
      const textInfo = a.textQuote?.exact ? ` (\`${a.textQuote.exact}\`)` : '';
      mdLines.push(`- **${ko ? '대상 요소' : 'Target Element'}:** \`<${a.tagName}>\`${textInfo}`);
      const stableEntries: string[] = [];
      if (a.stableId) stableEntries.push(`id="${a.stableId}"`);
      for (const [k, v] of Object.entries(a.stableAttributes)) {
        stableEntries.push(`${k}="${v}"`);
      }
      if (stableEntries.length > 0) {
        mdLines.push(`- **${ko ? '안정 식별자' : 'Stable Identifier'}:** \`${stableEntries.join(' ')}\``);
      }
      mdLines.push(`- **${ko ? 'CSS 경로' : 'CSS Path'}:** \`${a.cssPath}\``);
      if (a.textQuote && (a.textQuote.prefix || a.textQuote.suffix)) {
        mdLines.push(
          `- **${ko ? '주변 문맥' : 'Surrounding Context'}:** \`...${a.textQuote.prefix}\` **\`${a.textQuote.exact}\`** \`${a.textQuote.suffix}...\``
        );
      }
      if (a.overlappingElements && a.overlappingElements.length > 0) {
        mdLines.push(
          `- **${ko ? '겹치는 요소 후보' : 'Overlapping Elements'}:** ${a.overlappingElements.map((o) => `\`${o.cssPath}\``).join(', ')}`
        );
      }
    }

    if (c.captureSource === 'screen_overlay' && c.screenContext) {
      const sc = c.screenContext;
      const page = sc.relativePathHint || sc.pageUrl;
      if (page) mdLines.push(`- **${ko ? '캡처 페이지' : 'Captured Page'}:** \`${page}\``);
      if (sc.ocr?.text?.trim()) {
        mdLines.push(`- **${ko ? '영역 내 인식 텍스트 (로컬 OCR)' : 'Recognized Text (Local OCR)'}:** \`${sc.ocr.text}\``);
      }
      if (sc.windowTitleHint) {
        mdLines.push(`- **${ko ? '창 제목 단서' : 'Window Title Hint'}:** ${sc.windowTitleHint}`);
      }
      const layout = formatLayout(sc);
      const layoutLabel = sc.windowBounds ? (ko ? '창 크기' : 'Window') : (ko ? '레이아웃' : 'Layout');
      const winPart = layout ? ` · ${layoutLabel} \`${layout}\`` : '';
      mdLines.push(
        `- **${ko ? '화면 위치' : 'Screen Position'}:** ${ko ? '디스플레이' : 'Display'} \`${sc.displayBounds.width}x${sc.displayBounds.height}\` (${ko ? '배율 ' : ''}${sc.scaleFactor}x)${winPart} · ${ko ? '선택 영역' : 'Selection'} \`${formatSelection(sc)}\``
      );
    } else if (c.domGeometry) {
      const g = c.domGeometry;
      const r = g.documentRect;
      if (ko) {
        mdLines.push(
          `- **화면 위치:** 뷰포트 \`${g.viewport.width}x${g.viewport.height}\` (확대 ${Math.round(g.viewport.zoomFactor * 100)}%, DPR ${g.viewport.devicePixelRatio}) · 영역 \`(${Math.round(r.x)}, ${Math.round(r.y)}, ${Math.round(r.width)}x${Math.round(r.height)})\``
        );
      } else {
        mdLines.push(
          `- **Screen Position:** Viewport \`${g.viewport.width}x${g.viewport.height}\` (Zoom ${Math.round(g.viewport.zoomFactor * 100)}%, DPR ${g.viewport.devicePixelRatio}) · Bounds \`(${Math.round(r.x)}, ${Math.round(r.y)}, ${Math.round(r.width)}x${Math.round(r.height)})\``
        );
      }
    }

    const imgRel = imageRelativePaths[c.id];
    if (imgRel) {
      mdLines.push(`- **${ko ? '캡처' : 'Screenshot'}:** \`${imgRel}\``);
    }
    const refRels = attachmentRelativePaths[c.id];
    if (refRels && refRels.length > 0) {
      mdLines.push(
        `- **${ko ? '첨부 참고 이미지' : 'Reference Images'}:** ${refRels.map((p) => `\`${p}\``).join(', ')}`
      );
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
    language,
    privacy: {
      absolutePathsExcluded: excludeAbsolutePaths
    },
    document: {
      title: session.title,
      fileName: session.fileName,
      relativePath: relPath,
      ...(excludeAbsolutePaths ? {} : { canonicalPath: session.canonicalPath }),
      pageUrl,
      contentHash: session.contentHash
    },
    comments: includedComments.map((c) => ({
      id: c.id,
      number: c.number,
      captureSource: c.captureSource,
      targetType: c.targetType,
      status: c.status,
      tag: c.tag ?? null,
      body: c.body,
      sectionContext: c.sectionContext ?? null,
      elementAnchor: c.elementAnchor ?? null,
      domGeometry: c.domGeometry ?? null,
      screenContext: c.screenContext ?? null,
      capture: imageRelativePaths[c.id]
        ? {
            relativeFile: imageRelativePaths[c.id],
            width: c.capture?.width ?? null,
            height: c.capture?.height ?? null
          }
        : null,
      attachments: (attachmentRelativePaths[c.id] ?? []).map((relFile, idx) => ({
        relativeFile: relFile,
        width: c.attachments?.[idx]?.width ?? null,
        height: c.attachments?.[idx]?.height ?? null
      })),
      createdAt: c.createdAt,
      updatedAt: c.updatedAt
    }))
  };

  // Sanitize each value before encoding, so decoded filenames cannot break JSON escaping.
  const reviewJson = JSON.stringify(
    jsonPayload,
    (_key, value) => excludeAbsolutePaths && typeof value === 'string' ? sanitizeTextPaths(value, pathCtx) : value,
    2
  );

  return {
    reviewMd,
    reviewJson,
    includedComments,
    imageRelativePaths,
    attachmentRelativePaths
  };
}
