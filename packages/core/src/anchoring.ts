import type {
  ElementAnchor,
  NormalizedRect,
  ReanchorCandidate,
  ReanchorResult,
  SectionContext,
  TextQuoteSelector
} from './types.js';
import { sanitizeTextPaths } from './sanitizer.js';

const UNSTABLE_ID_PATTERNS: RegExp[] = [
  /^:r[0-9a-z]+:$/i,           // React useId()
  /^ember\d+$/i,
  /^mui-\d+$/i,
  /^radix-:/i,
  /^(el|node|id|item)[-_]?[0-9a-f]{6,}$/i,
  /^[0-9a-f]{8}-[0-9a-f]{4}-/i, // UUID
  /^\d+$/
];

const STABLE_ATTR_NAMES = [
  'data-testid',
  'data-test-id',
  'data-id',
  'data-anchor',
  'data-slide',
  'data-section',
  'aria-label',
  'name',
  'role'
] as const;

export function isStableId(id: string | null | undefined): boolean {
  if (!id) return false;
  const trimmed = id.trim();
  if (!trimmed || trimmed.length > 80) return false;
  return !UNSTABLE_ID_PATTERNS.some((re) => re.test(trimmed));
}

export function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function stringSimilarity(a: string, b: string): number {
  const na = normalizeWhitespace(a).toLowerCase();
  const nb = normalizeWhitespace(b).toLowerCase();
  if (!na && !nb) return 1;
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  // Bigram Dice coefficient (fast, deterministic, Korean-friendly)
  const bigrams = (s: string): Map<string, number> => {
    const map = new Map<string, number>();
    if (s.length < 2) {
      map.set(s, 1);
      return map;
    }
    for (let i = 0; i < s.length - 1; i++) {
      const bg = s.slice(i, i + 2);
      map.set(bg, (map.get(bg) ?? 0) + 1);
    }
    return map;
  };

  const mapA = bigrams(na);
  const mapB = bigrams(nb);
  let overlap = 0;
  let totalA = 0;
  let totalB = 0;
  for (const v of mapA.values()) totalA += v;
  for (const v of mapB.values()) totalB += v;
  for (const [k, v] of mapA.entries()) {
    const bv = mapB.get(k);
    if (bv) overlap += Math.min(v, bv);
  }
  return (2 * overlap) / (totalA + totalB);
}

function sectionMatches(a: SectionContext | null | undefined, b: SectionContext | null | undefined): boolean {
  if (!a || !b) return false;
  // Untitled documents have nothing else to compare, but both anchors still sit outside any section.
  if (a.kind === 'document' && b.kind === 'document') return true;
  if (a.identifier && b.identifier) {
    return a.identifier === b.identifier;
  }
  if (a.title && b.title) {
    return normalizeWhitespace(a.title) === normalizeWhitespace(b.title);
  }
  if (a.index !== null && b.index !== null && a.kind === b.kind) {
    return a.index === b.index;
  }
  return false;
}

function rectCenterDistance(a: NormalizedRect | null | undefined, b: NormalizedRect | null | undefined): number | null {
  if (!a || !b) return null;
  const ax = a.normX + a.normW / 2;
  const ay = a.normY + a.normH / 2;
  const bx = b.normX + b.normW / 2;
  const by = b.normY + b.normH / 2;
  return Math.hypot(ax - bx, ay - by);
}

export interface ScoreBreakdown {
  score: number;
  hasStructuralOrIdEvidence: boolean;
  hasSectionAndContextEvidence: boolean;
}

export function scoreReanchorCandidate(
  stored: {
    sectionContext: SectionContext | null;
    elementAnchor: ElementAnchor;
    sectionRelativeRect?: NormalizedRect | null;
  },
  candidate: ReanchorCandidate
): ScoreBreakdown {
  let score = 0;
  let hasStructuralOrIdEvidence = false;
  let hasSectionAndContextEvidence = false;

  const anchor = stored.elementAnchor;

  // 1. Stable ID or stable attributes (+50)
  const idMatch = Boolean(anchor.stableId && candidate.stableId && anchor.stableId === candidate.stableId);
  const attrKeys = Object.keys(anchor.stableAttributes);
  const attrMatch =
    attrKeys.length > 0 &&
    attrKeys.some((k) => candidate.stableAttributes[k] && candidate.stableAttributes[k] === anchor.stableAttributes[k]);

  if (idMatch || attrMatch) {
    score += 50;
    hasStructuralOrIdEvidence = true;
  }

  // 2. Section / Slide context (+20)
  const secMatch = sectionMatches(stored.sectionContext, candidate.sectionContext);
  if (secMatch) {
    score += 20;
  }

  // 3. Structural CSS path + tag match (+20)
  const tagMatch = anchor.tagName.toLowerCase() === candidate.tagName.toLowerCase();
  const pathMatch =
    anchor.cssPath === candidate.cssPath ||
    Boolean(anchor.sectionRelativeCssPath && anchor.sectionRelativeCssPath === candidate.sectionRelativeCssPath);
  if (tagMatch && pathMatch) {
    score += 20;
    hasStructuralOrIdEvidence = true;
  }

  // 4. W3C TextQuoteSelector exact & surrounding prefix/suffix
  let quoteMatched = false;
  if (anchor.textQuote && candidate.textQuote) {
    const exactSim = stringSimilarity(anchor.textQuote.exact, candidate.textQuote.exact);
    if (exactSim === 1) {
      score += 25;
      quoteMatched = true;
    } else if (exactSim >= 0.85) {
      score += 12;
      quoteMatched = true;
    }

    const prefixSim = anchor.textQuote.prefix
      ? stringSimilarity(anchor.textQuote.prefix, candidate.textQuote.prefix)
      : 0;
    const suffixSim = anchor.textQuote.suffix
      ? stringSimilarity(anchor.textQuote.suffix, candidate.textQuote.suffix)
      : 0;

    if (prefixSim >= 0.7 || suffixSim >= 0.7) {
      score += 10;
      if (secMatch && quoteMatched) {
        hasSectionAndContextEvidence = true;
      }
    }
  }

  // 5. Normalized geometry proximity (+10)
  const dist = rectCenterDistance(stored.sectionRelativeRect, candidate.sectionRelativeRect);
  if (dist !== null && dist < 0.15) {
    score += 10;
  }

  return {
    score: Math.min(100, score),
    hasStructuralOrIdEvidence,
    hasSectionAndContextEvidence
  };
}

/**
 * Conservative re-anchoring resolver.
 * Guarantees we NEVER silently move a comment to a wrong or ambiguous element:
 * - Best score must be >= 75
 * - Margin over runner-up must be >= 20
 * - Must satisfy structural/ID evidence OR section+context evidence
 */
export function resolveReanchor(
  stored: {
    sectionContext: SectionContext | null;
    elementAnchor: ElementAnchor;
    sectionRelativeRect?: NormalizedRect | null;
  },
  candidates: ReanchorCandidate[]
): ReanchorResult {
  if (candidates.length === 0) {
    return {
      status: 'needs_reconfirm',
      matchedCandidateId: null,
      bestScore: 0,
      runnerUpScore: 0,
      reason: 'no_candidates'
    };
  }

  const scored = candidates
    .map((candidate) => ({
      candidate,
      ...scoreReanchorCandidate(stored, candidate)
    }))
    .sort((a, b) => b.score - a.score);

  const best = scored[0];
  const runnerUp = scored[1];
  const runnerUpScore = runnerUp ? runnerUp.score : 0;
  const gap = best.score - runnerUpScore;

  if (best.score < 75) {
    return {
      status: 'needs_reconfirm',
      matchedCandidateId: null,
      bestScore: best.score,
      runnerUpScore,
      reason: 'below_confidence_threshold'
    };
  }

  if (runnerUp && gap < 20) {
    return {
      status: 'needs_reconfirm',
      matchedCandidateId: null,
      bestScore: best.score,
      runnerUpScore,
      reason: 'ambiguous_multiple_candidates'
    };
  }

  if (!best.hasStructuralOrIdEvidence && !best.hasSectionAndContextEvidence) {
    return {
      status: 'needs_reconfirm',
      matchedCandidateId: null,
      bestScore: best.score,
      runnerUpScore,
      reason: 'insufficient_anchor_evidence'
    };
  }

  return {
    status: 'anchored',
    matchedCandidateId: best.candidate.candidateId,
    bestScore: best.score,
    runnerUpScore,
    reason: 'confident_match'
  };
}

/* =========================================================
   Browser DOM Helpers (Used by the HTML viewer and the extension)
   ========================================================= */

export function inferSectionFromElement(el: Element): SectionContext {
  const slideEl = el.closest('[data-slide], [data-slide-id], .slides > section, section.slide');
  if (slideEl) {
    const id =
      slideEl.getAttribute('data-slide-id') ||
      slideEl.getAttribute('data-slide') ||
      slideEl.id ||
      null;
    const heading = slideEl.querySelector('h1, h2, h3');
    const title =
      slideEl.getAttribute('data-section') ||
      (heading ? normalizeWhitespace(heading.textContent || '').slice(0, 60) : null);
    const parent = slideEl.parentElement;
    const siblings = parent ? Array.from(parent.children).filter((c) => c.tagName === slideEl.tagName) : [];
    const index = siblings.length > 0 ? siblings.indexOf(slideEl) : null;
    return {
      kind: 'slide',
      identifier: id ? `slide-${id}`.replace(/^slide-slide-/, 'slide-') : null,
      title,
      index,
      urlHash: typeof location !== 'undefined' && location.hash ? location.hash : null
    };
  }

  const sectionEl = el.closest('[data-section], section[id], article[id], [role="tabpanel"], [role="region"][aria-label]');
  if (sectionEl) {
    const id = sectionEl.id ? `#${sectionEl.id}` : sectionEl.getAttribute('data-section');
    const heading = sectionEl.querySelector('h1, h2, h3');
    const title =
      sectionEl.getAttribute('data-section') ||
      sectionEl.getAttribute('aria-label') ||
      (heading ? normalizeWhitespace(heading.textContent || '').slice(0, 60) : null);
    const parent = sectionEl.parentElement;
    const siblings = parent ? Array.from(parent.children).filter((c) => c.tagName === sectionEl.tagName) : [];
    const index = siblings.length > 0 ? siblings.indexOf(sectionEl) : null;
    return {
      kind: 'section',
      identifier: id,
      title,
      index,
      urlHash: typeof location !== 'undefined' && location.hash ? location.hash : null
    };
  }

  return {
    kind: 'document',
    identifier: null,
    title: typeof document !== 'undefined' && document.title ? document.title.slice(0, 60) : null,
    index: null,
    urlHash: typeof location !== 'undefined' && location.hash ? location.hash : null
  };
}

export function buildCssPath(el: Element, stopAt?: Element | null): string {
  const parts: string[] = [];
  let cur: Element | null = el;
  while (cur && cur.nodeType === 1 && cur !== stopAt) {
    const tag = cur.tagName.toLowerCase();
    if (isStableId(cur.id)) {
      parts.unshift(`${tag}#${CSS.escape(cur.id)}`);
      break;
    }
    const parent: Element | null = cur.parentElement;
    if (!parent) {
      parts.unshift(tag);
      break;
    }
    const sameTagSiblings = Array.from(parent.children).filter((c) => c.tagName === cur!.tagName);
    const nth = sameTagSiblings.length > 1 ? `:nth-of-type(${sameTagSiblings.indexOf(cur) + 1})` : '';
    const stableClasses = Array.from(cur.classList)
      // Utility classes such as "md:w-1/2" would make the path an invalid selector.
      .filter((c) => c.length < 32 && /^[a-z_][\w-]*$/i.test(c) && !/^(active|hover|focus|selected|open|is-|has-)/.test(c))
      .slice(0, 2);
    const classSuffix = stableClasses.length > 0 ? `.${stableClasses.join('.')}` : '';
    parts.unshift(`${tag}${classSuffix}${nth}`);
    cur = parent;
  }
  return parts.join(' > ');
}

function elementText(el: Element): string {
  return normalizeWhitespace(el.textContent || '').slice(0, 160);
}

export function extractTextQuote(el: Element, scopeRoot?: Element | null): TextQuoteSelector | null {
  const exact = elementText(el);
  if (!exact) return null;
  const container = scopeRoot || el.closest('section, article, main') || el.parentElement;
  if (!container) {
    return { exact, prefix: '', suffix: '' };
  }
  const full = normalizeWhitespace(container.textContent || '');
  const idx = full.indexOf(exact);
  if (idx === -1) {
    return { exact, prefix: '', suffix: '' };
  }
  const prefix = full.slice(Math.max(0, idx - 40), idx).trim();
  const suffix = full.slice(idx + exact.length, idx + exact.length + 40).trim();
  return { exact, prefix, suffix };
}

export function buildElementAnchor(el: Element): ElementAnchor {
  const stableId = isStableId(el.id) ? el.id : null;
  const stableAttributes: Record<string, string> = {};
  for (const attr of STABLE_ATTR_NAMES) {
    const val = el.getAttribute(attr);
    if (val && val.trim()) {
      stableAttributes[attr] = val.trim().slice(0, 120);
    }
  }

  const sectionContainer = el.closest('[data-slide], [data-section], section[id], article[id]');
  const cssPath = buildCssPath(el);
  const sectionRelativeCssPath = sectionContainer ? buildCssPath(el, sectionContainer) : null;
  const classList = Array.from(el.classList).slice(0, 8);
  const textQuote = extractTextQuote(el, sectionContainer);
  const rawOuter = el.outerHTML || `<${el.tagName.toLowerCase()}>`;
  const outerHtmlSnippet = sanitizeTextPaths(normalizeWhitespace(rawOuter).slice(0, 240));

  return {
    stableId,
    stableAttributes,
    cssPath,
    sectionRelativeCssPath,
    tagName: el.tagName.toLowerCase(),
    classList,
    textQuote,
    outerHtmlSnippet
  };
}

function queryPath(cssPath: string, doc: Document): Element[] {
  try {
    return Array.from(doc.querySelectorAll(cssPath));
  } catch {
    return [];
  }
}

/** Skips elements that share no ID, attribute, path or text with the anchor, since they cannot reach the threshold. */
export function collectReanchorCandidates(
  anchor: ElementAnchor,
  doc: Document = document
): { candidate: ReanchorCandidate; el: Element }[] {
  const byPath = new Set(queryPath(anchor.cssPath, doc));
  const attrs = Object.entries(anchor.stableAttributes);
  return Array.from(doc.querySelectorAll(anchor.tagName))
    .filter((el) =>
      byPath.has(el) ||
      (anchor.stableId !== null && el.id === anchor.stableId) ||
      attrs.some(([name, value]) => el.getAttribute(name)?.trim().slice(0, 120) === value) ||
      (anchor.textQuote !== null && elementText(el) === anchor.textQuote.exact)
    )
    .map((el, idx) => {
      const { stableId, stableAttributes, cssPath, sectionRelativeCssPath, tagName, textQuote } = buildElementAnchor(el);
      return {
        el,
        candidate: {
          candidateId: `cand_${idx}`,
          sectionContext: inferSectionFromElement(el),
          stableId,
          stableAttributes,
          cssPath,
          sectionRelativeCssPath,
          tagName,
          textQuote,
          sectionRelativeRect: null
        }
      };
    });
}

/**
 * Finds a commented element in the current page, or returns null rather than guess.
 * Pass sameDocument when the file has not changed since the comment was written.
 */
export function locateAnchoredElement(
  stored: { sectionContext: SectionContext | null; elementAnchor: ElementAnchor },
  sameDocument: boolean,
  doc: Document = document
): Element | null {
  const anchor = stored.elementAnchor;
  const matches = queryPath(anchor.cssPath, doc);
  const only = matches.length === 1 ? matches[0] : null;
  if (only && (only === doc.body || only === doc.documentElement)) return only;
  if (only && sameDocument && anchor.textQuote && elementText(only) === anchor.textQuote.exact) return only;
  // Images, icons and empty boxes have no text to score, so require identical markup at the same path.
  if (only && !anchor.textQuote && buildElementAnchor(only).outerHtmlSnippet === anchor.outerHtmlSnippet) return only;

  const pool = collectReanchorCandidates(anchor, doc);
  const result = resolveReanchor(stored, pool.map((p) => p.candidate));
  return pool.find((p) => p.candidate.candidateId === result.matchedCandidateId)?.el ?? null;
}
