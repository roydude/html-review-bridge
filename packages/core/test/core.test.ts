import { describe, expect, it } from 'vitest';
import {
  buildExportBundle,
  deriveRelativePath,
  fileUrlToLocalPath,
  generateSingleCommentMarkdown,
  isStableId,
  resolveReanchor,
  sanitizeTextPaths,
  type CommentRecord,
  type ElementAnchor,
  type ReanchorCandidate,
  type ReviewSession,
  type SectionContext
} from '../src/index.js';

describe('isStableId', () => {
  it('accepts semantic IDs and rejects generated/random IDs', () => {
    expect(isStableId('section-kpi')).toBe(true);
    expect(isStableId('kpi-active-teams')).toBe(true);
    expect(isStableId(':r1a:')).toBe(false);
    expect(isStableId('ember482')).toBe(false);
    expect(isStableId('el-9f8a7c6d')).toBe(false);
    expect(isStableId('550e8400-e29b-41d4-a716-446655440000')).toBe(false);
  });
});

describe('path sanitizer & Korean/space path normalization', () => {
  it('decodes macOS and Windows file:// URLs with Korean spaces cleanly', () => {
    const mac = fileUrlToLocalPath('file:///Users/alice/docs/%EB%B3%B4%EA%B3%A0%EC%84%9C%20%EC%83%98%ED%94%8C/2026%20%EC%9A%B4%EC%98%81.html');
    expect(mac).toBe('/Users/alice/docs/보고서 샘플/2026 운영.html');

    const win = fileUrlToLocalPath('file:///c:/Users/alice/Desktop/%EA%B0%80%EC%83%81%20%EB%B0%9C%ED%91%9C.html');
    expect(win).toBe('C:\\Users\\alice\\Desktop\\가상 발표.html');
  });

  it('derives relative path and strips absolute macOS/Windows paths', () => {
    const rel = deriveRelativePath(
      '/Users/alice/repo/fixtures/보고서 샘플/2026 보고서.html',
      '/Users/alice/repo',
      '2026 보고서.html'
    );
    expect(rel).toBe('fixtures/보고서 샘플/2026 보고서.html');

    const cleaned = sanitizeTextPaths(
      '원본 /Users/alice/repo/fixtures/보고서 샘플/2026 보고서.html 및 C:\\Users\\bob\\secret\\img.png',
      {
        canonicalPath: '/Users/alice/repo/fixtures/보고서 샘플/2026 보고서.html',
        projectRootPath: '/Users/alice/repo',
        relativePath: rel
      }
    );
    expect(cleaned).not.toContain('/Users/alice');
    expect(cleaned).not.toContain('C:\\Users\\bob');
    expect(cleaned).toContain('fixtures/보고서 샘플/2026 보고서.html');
  });
});

describe('conservative re-anchoring (non-silent mis-anchoring guarantee)', () => {
  const storedSection: SectionContext = {
    kind: 'section',
    identifier: '#section-summary',
    title: '1. 핵심 운영 지표',
    index: 0,
    urlHash: '#section-summary'
  };

  const storedAnchor: ElementAnchor = {
    stableId: null,
    stableAttributes: { 'data-testid': 'kpi-active-teams' },
    cssPath: 'section#section-summary > div.kpi-grid > div:nth-of-type(1) > p.kpi-delta',
    sectionRelativeCssPath: 'div.kpi-grid > div:nth-of-type(1) > p.kpi-delta',
    tagName: 'p',
    classList: ['kpi-delta'],
    textQuote: {
      exact: '전년 대비 +12%',
      prefix: '142명',
      suffix: '세부 보기'
    },
    outerHtmlSnippet: '<p class="kpi-delta">전년 대비 +12%</p>'
  };

  it('distinguishes identical text across different sections and anchors confidently', () => {
    const candidates: ReanchorCandidate[] = [
      {
        candidateId: 'sec1-card1',
        sectionContext: storedSection,
        stableId: null,
        stableAttributes: { 'data-testid': 'kpi-active-teams' },
        cssPath: 'section#section-summary > div.kpi-grid > div:nth-of-type(1) > p.kpi-delta',
        sectionRelativeCssPath: 'div.kpi-grid > div:nth-of-type(1) > p.kpi-delta',
        tagName: 'p',
        textQuote: { exact: '전년 대비 +12%', prefix: '142명', suffix: '세부 보기' },
        sectionRelativeRect: { x: 20, y: 80, width: 120, height: 20, normX: 0.05, normY: 0.3, normW: 0.15, normH: 0.08 }
      },
      {
        candidateId: 'sec3-row1',
        sectionContext: { kind: 'section', identifier: '#section-teams', title: '3. 가상 팀별 세부 현황', index: 2, urlHash: null },
        stableId: null,
        stableAttributes: {},
        cssPath: 'section#section-teams > table > tbody > tr:nth-of-type(1) > td:nth-of-type(3)',
        sectionRelativeCssPath: 'table > tbody > tr:nth-of-type(1) > td:nth-of-type(3)',
        tagName: 'td',
        textQuote: { exact: '전년 대비 +12%', prefix: '64건', suffix: '세부 보기' },
        sectionRelativeRect: null
      }
    ];

    const res = resolveReanchor({ sectionContext: storedSection, elementAnchor: storedAnchor }, candidates);
    expect(res.status).toBe('anchored');
    expect(res.matchedCandidateId).toBe('sec1-card1');
    expect(res.bestScore).toBeGreaterThanOrEqual(75);
  });

  it('refuses to silently move to another element when two candidates are ambiguous', () => {
    const noIdAnchor: ElementAnchor = {
      ...storedAnchor,
      stableAttributes: {},
      cssPath: 'div > p.kpi-delta',
      sectionRelativeCssPath: 'div > p.kpi-delta'
    };

    const ambiguousCandidates: ReanchorCandidate[] = [
      {
        candidateId: 'dup-a',
        sectionContext: storedSection,
        stableId: null,
        stableAttributes: {},
        cssPath: 'div > p.kpi-delta',
        sectionRelativeCssPath: 'div > p.kpi-delta',
        tagName: 'p',
        textQuote: { exact: '전년 대비 +12%', prefix: '142명', suffix: '세부 보기' },
        sectionRelativeRect: null
      },
      {
        candidateId: 'dup-b',
        sectionContext: storedSection,
        stableId: null,
        stableAttributes: {},
        cssPath: 'div > p.kpi-delta',
        sectionRelativeCssPath: 'div > p.kpi-delta',
        tagName: 'p',
        textQuote: { exact: '전년 대비 +12%', prefix: '142명', suffix: '세부 보기' },
        sectionRelativeRect: null
      }
    ];

    const res = resolveReanchor({ sectionContext: storedSection, elementAnchor: noIdAnchor }, ambiguousCandidates);
    expect(res.status).toBe('needs_reconfirm');
    expect(res.matchedCandidateId).toBeNull();
    expect(res.reason).toBe('ambiguous_multiple_candidates');
  });

  it('treats untitled documents as one section, without lowering the bar for ambiguous text', () => {
    const untitled: SectionContext = { kind: 'document', identifier: null, title: null, index: null, urlHash: null };
    const anchor: ElementAnchor = {
      stableId: null, stableAttributes: {}, cssPath: 'html > body > p:nth-of-type(1)', sectionRelativeCssPath: null,
      tagName: 'p', classList: [], textQuote: { exact: 'Total 142', prefix: 'Summary', suffix: 'Details' }, outerHtmlSnippet: '<p>Total 142</p>'
    };
    const candidate = (candidateId: string, cssPath: string): ReanchorCandidate => ({
      candidateId, sectionContext: untitled, stableId: null, stableAttributes: {}, cssPath,
      sectionRelativeCssPath: null, tagName: 'p', textQuote: anchor.textQuote, sectionRelativeRect: null
    });
    const same = candidate('same', anchor.cssPath);
    expect(resolveReanchor({ sectionContext: untitled, elementAnchor: anchor }, [same]).matchedCandidateId).toBe('same');
    const moved = [candidate('a', 'html > body > p:nth-of-type(2)'), candidate('b', 'html > body > p:nth-of-type(3)')];
    expect(resolveReanchor({ sectionContext: untitled, elementAnchor: anchor }, moved).status).toBe('needs_reconfirm');
  });

  it('marks needs_reconfirm when target text and structure changed substantially', () => {
    const mutatedCandidate: ReanchorCandidate[] = [
      {
        candidateId: 'mutated',
        sectionContext: { kind: 'section', identifier: '#other', title: '다른 섹션', index: 5, urlHash: null },
        stableId: null,
        stableAttributes: {},
        cssPath: 'section#other > span',
        sectionRelativeCssPath: 'span',
        tagName: 'span',
        textQuote: { exact: '완전히 바뀐 문구', prefix: '', suffix: '' },
        sectionRelativeRect: null
      }
    ];

    const res = resolveReanchor({ sectionContext: storedSection, elementAnchor: storedAnchor }, mutatedCandidate);
    expect(res.status).toBe('needs_reconfirm');
    expect(res.matchedCandidateId).toBeNull();
  });
});

describe('unified Markdown + JSON export bundle', () => {
  const session: ReviewSession = {
    id: 'sess-1',
    title: '2026 상반기 가상 운영 보고서.html',
    targetKind: 'local_html',
    canonicalPath: '/Users/alice/projects/hrb/fixtures/보고서 샘플/2026 상반기 가상 운영 보고서.html',
    fileName: '2026 상반기 가상 운영 보고서.html',
    projectRootPath: '/Users/alice/projects/hrb',
    relativePath: 'fixtures/보고서 샘플/2026 상반기 가상 운영 보고서.html',
    pageUrl: 'file:///Users/alice/projects/hrb/fixtures/%EB%B3%B4%EA%B3%A0%EC%84%9C%20%EC%83%98%ED%94%8C/2026%20%EC%83%81%EB%B0%98%EA%B8%B0%20%EA%B0%80%EC%83%81%20%EC%9A%B4%EC%98%81%20%EB%B3%B4%EA%B3%A0%EC%84%9C.html',
    contentHash: 'a3f9c21e88b4deadbeef',
    linkedAgentSession: null,
    createdAt: '2026-12-05T10:00:00+09:00',
    updatedAt: '2026-12-05T10:15:00+09:00'
  };

  const comments: CommentRecord[] = [
    {
      id: 'c1',
      sessionId: 'sess-1',
      number: 1,
      captureSource: 'dom_booster',
      targetType: 'element',
      status: 'open',
      body: "수치 단위 '명'을 '팀'으로 변경해 주세요.",
      documentHashAtCreation: session.contentHash,
      sectionContext: { kind: 'section', identifier: '#section-summary', title: '1. 핵심 운영 지표', index: 0, urlHash: null },
      elementAnchor: {
        stableId: null,
        stableAttributes: { 'data-testid': 'kpi-active-teams' },
        cssPath: 'section#section-summary > div.kpi-grid > div:nth-of-type(1) > p.kpi-value',
        sectionRelativeCssPath: 'div.kpi-grid > div:nth-of-type(1) > p.kpi-value',
        tagName: 'p',
        classList: ['kpi-value'],
        textQuote: { exact: '142명', prefix: '활성 프로젝트 팀', suffix: '전년 대비 +12%' },
        outerHtmlSnippet: '<p class="kpi-value">142명</p>'
      },
      domGeometry: {
        documentRect: { x: 100, y: 240, width: 120, height: 32 },
        sectionRelativeRect: null,
        viewport: { width: 1440, height: 900, scrollX: 0, scrollY: 0, zoomFactor: 1, devicePixelRatio: 2 }
      },
      capture: { contextPngPath: 'c1-context.png', width: 420, height: 180 },
      createdAt: '2026-12-05T10:10:00+09:00',
      updatedAt: '2026-12-05T10:10:00+09:00'
    },
    {
      id: 'c2',
      sessionId: 'sess-1',
      number: 2,
      captureSource: 'screen_overlay',
      targetType: 'area',
      status: 'open',
      body: '차트 우측 상단 범례가 막대와 겹칩니다. 하단으로 이동해 주세요.',
      documentHashAtCreation: session.contentHash,
      screenContext: {
        displayId: 1,
        displayBounds: { x: 0, y: 0, width: 1440, height: 900 },
        scaleFactor: 2,
        selectionRect: { x: 680, y: 410, width: 320, height: 110 },
        contextCropRect: { x: 600, y: 330, width: 480, height: 270 },
        highlightNormalizedRect: { x: 0.16, y: 0.29, width: 0.66, height: 0.4 },
        ocr: { text: '목표 기준선 (범례 겹침)', engine: 'macos-vision', confidence: 0.94 },
        windowTitleHint: '2026 상반기 가상 운영 보고서'
      },
      capture: { contextPngPath: 'c2-context.png', width: 480, height: 270 },
      createdAt: '2026-12-05T10:12:00+09:00',
      updatedAt: '2026-12-05T10:12:00+09:00'
    }
  ];

  it('exports both DOM and screen overlay comments in English by default and supports Korean switching while excluding absolute paths', () => {
    const enBundle = buildExportBundle(session, comments);
    expect(enBundle.includedComments).toHaveLength(2);
    expect(enBundle.reviewMd).toContain('# HTML Review Request:');
    expect(enBundle.reviewMd).toContain('fixtures/보고서 샘플/2026 상반기 가상 운영 보고서.html');
    expect(enBundle.reviewMd).toContain('## #1 [DOM Element] ');
    expect(enBundle.reviewMd).toContain('## #2 [Screen Capture] ');

    // Comments saved by earlier versions may still carry the removed category field.
    const legacy = comments.map((c) => ({ ...c, tag: 'layout' }));
    expect(buildExportBundle(session, legacy).reviewJson).not.toContain('"tag"');
    expect(enBundle.reviewMd).toContain('목표 기준선 (범례 겹침)');
    expect(enBundle.reviewMd).toContain('images/comment-01.png');
    expect(enBundle.reviewMd).toContain('images/comment-02.png');
    expect(enBundle.reviewMd).not.toContain('/Users/alice');
    expect(enBundle.reviewJson).not.toContain('/Users/alice');

    const koBundle = buildExportBundle(session, comments, { language: 'ko' });
    expect(koBundle.reviewMd).toContain('# HTML 검토 요청:');
    expect(koBundle.reviewMd).toContain('## #1 [DOM 요소] ');
    expect(koBundle.reviewMd).toContain('## #2 [화면 캡처] ');

    const singleEn = generateSingleCommentMarkdown(session, comments[0]);
    expect(singleEn).toContain('[HTML Element Reference]');
    expect(singleEn).toContain('data-testid="kpi-active-teams"');
    expect(singleEn).not.toContain('/Users/alice');

    const singleKo = generateSingleCommentMarkdown(session, comments[0], null, 'ko');
    expect(singleKo).toContain('[HTML 요소 참조]');
  });

  it('excludes sent (Verify queue) comments from next default export and includes customNote & windowBounds', () => {
    const withSentAndBounds: CommentRecord[] = [
      { ...comments[0], status: 'sent', sentAt: '2026-12-06T01:00:00Z' },
      {
        ...comments[1],
        screenContext: {
          ...comments[1].screenContext!,
          windowBounds: { x: 100, y: 50, width: 1280, height: 840 }
        }
      }
    ];
    const bundle = buildExportBundle(session, withSentAndBounds, {
      customNote: 'Keep existing color tokens and verify at 1280px width'
    });
    expect(bundle.includedComments).toHaveLength(1);
    expect(bundle.includedComments[0].id).toBe('c2');
    expect(bundle.reviewMd).toContain('Additional Instructions:');
    expect(bundle.reviewMd).toContain('Keep existing color tokens');
    expect(bundle.reviewMd).toContain('Window `1280x840`');
  });

  const screenSession: ReviewSession = {
    ...session, title: 'Acme Review', targetKind: 'screen_only', canonicalPath: null,
    projectRootPath: null, relativePath: null, fileName: null, pageUrl: null, contentHash: null
  };
  const screen = comments[1].screenContext!;

  it('exports all numbered areas and keeps a single area concise, with or without OCR', () => {
    const selectionRects = [screen.selectionRect, { x: 710, y: 390, width: 45, height: 12 }];
    const highlightNormalizedRects = [screen.highlightNormalizedRect, { x: 0.23, y: 0.22, width: 0.09, height: 0.04 }];
    const multi = {
      ...comments[1],
      screenContext: { ...screen, selectionRects, highlightNormalizedRects, ocr: null }
    };
    const { reviewMd, reviewJson } = buildExportBundle(session, [multi]);
    for (const md of [reviewMd, generateSingleCommentMarkdown(session, multi)]) {
      expect(md).toContain('#1 (680, 410, 320x110) · #2 (710, 390, 45x12)');
      expect(md).not.toContain('OCR');
    }
    expect(JSON.parse(reviewJson).comments[0].screenContext).toMatchObject({
      selectionRect: screen.selectionRect, highlightNormalizedRect: screen.highlightNormalizedRect,
      selectionRects, highlightNormalizedRects
    });
    for (const md of [buildExportBundle(session, [comments[1]]).reviewMd, generateSingleCommentMarkdown(session, comments[1])]) {
      expect(md).toContain('(680, 410, 320x110)');
      expect(md).not.toContain('#1 (680');
      expect(md).toContain(screen.ocr!.text);
    }
  });

  it('uses only included captures for the header and strips credentials, queries and fragments in both languages', () => {
    const web = {
      ...comments[1],
      screenContext: {
        ...screen,
        pageUrl: 'http://tester:secret@localhost:5173/cart?token=secret#secret',
        windowTitleHint: 'Acme Cart — http://localhost:5173/cart?token=secret',
        windowBounds: { x: 0, y: 0, width: 390, height: 844 },
        layoutHint: '390x844 · Mobile',
        ocr: { text: '', engine: 'none' as const, confidence: null }
      }
    };
    const other = { ...comments[1], number: 1, id: 'other', screenContext: { ...screen, pageUrl: 'https://acme.test/other' } };
    for (const language of ['en', 'ko'] as const) {
      const bundle = buildExportBundle(screenSession, [other, web], { language, selectedCommentIds: [web.id] });
      const copy = generateSingleCommentMarkdown(screenSession, web, null, language);
      for (const output of [...bundle.reviewMd.split('---'), bundle.reviewJson, copy]) {
        expect(output).toContain('http://localhost:5173/cart');
        expect(output).toContain('Acme Cart');
        expect(output).toContain('390x844 · Mobile');
        expect(output).not.toMatch(/untitled\.html|secret|tester|token|other|SHA-256|OCR/);
      }
      expect(JSON.parse(bundle.reviewJson).document.relativePath).toBeNull();
    }
    expect(web.screenContext.pageUrl).toContain('secret');
  });

  it('keeps linked document identity, per-capture paths and valid JSON without absolute prefixes', () => {
    const local = {
      ...comments[1],
      screenContext: {
        ...screen,
        pageUrl: 'file:///Users/alice/projects/hrb/fixtures/acme%20cart.html?token=secret',
        windowTitleHint: 'Editor — /private/tmp/acme-web/acme cart.html',
        ocr: { ...screen.ocr!, text: 'file:///tmp/acme-web/test%22file.html' }
      }
    };
    const bundle = buildExportBundle(session, [local]);
    expect(bundle.reviewMd).toContain(session.relativePath);
    expect(bundle.reviewMd).toContain(session.contentHash!.slice(0, 12));
    const copy = generateSingleCommentMarkdown(session, local, '/Users/alice/exports/comment.png');
    expect(copy).toContain('comment.png');
    for (const output of [bundle.reviewMd, bundle.reviewJson, copy]) {
      expect(output).toContain('fixtures/acme cart.html');
      expect(output).not.toMatch(/file:\/\/|\/Users|\/private|\/tmp|secret/);
    }
    expect(JSON.parse(bundle.reviewJson).comments[0].screenContext.ocr.text).toBe('test"file.html');
  });

  it('falls back to non-browser window context when no page URL is available', () => {
    const editor = {
      ...comments[1],
      screenContext: { ...screen, windowTitleHint: 'Acme Editor', layoutHint: '1440x900 · Desktop' }
    };
    const bundle = buildExportBundle(screenSession, [editor]);
    for (const md of bundle.reviewMd.split('---')) {
      expect(md).toContain('Acme Editor');
      expect(md).toContain('1440x900 · Desktop');
      expect(md).not.toContain('untitled.html');
    }
  });
});
