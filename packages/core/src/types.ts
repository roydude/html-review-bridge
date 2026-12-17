export type AppLanguage = 'en' | 'ko';
export type CaptureSource = 'screen_overlay' | 'dom_booster';
export type TargetType = 'element' | 'area' | 'pin';
export type CommentStatus = 'open' | 'sent' | 'needs_reconfirm' | 'resolved' | 'dismissed';
export type CommentTag = 'copy' | 'layout' | 'data' | 'question';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NormalizedRect extends Rect {
  normX: number;
  normY: number;
  normW: number;
  normH: number;
}

export interface LinkedAgentSession {
  agent: 'claude-code' | 'codex' | 'antigravity' | 'custom';
  projectPath: string;
  sessionId: string;
  linkedAt: string;
}

export interface ReviewSession {
  id: string;
  title: string;
  targetKind: 'local_html' | 'web_url' | 'screen_only';
  canonicalPath: string | null;
  fileName: string | null;
  projectRootPath: string | null;
  relativePath: string | null;
  pageUrl: string | null;
  contentHash: string | null;
  linkedAgentSession: LinkedAgentSession | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScreenOverlayContext {
  displayId: number;
  displayBounds: Rect;
  scaleFactor: number;
  selectionRect: Rect;
  selectionRects?: Rect[];
  contextCropRect: Rect;
  highlightNormalizedRect: Rect;
  highlightNormalizedRects?: Rect[];
  pageUrl?: string | null;
  relativePathHint?: string | null;
  layoutHint?: string | null;
  ocr?: {
    text: string;
    engine: 'macos-vision' | 'windows-ocr' | 'local-wasm' | 'none';
    confidence: number | null;
  } | null;
  windowTitleHint?: string | null;
  windowBounds?: Rect | null;
}

export interface SectionContext {
  kind: 'slide' | 'section' | 'heading' | 'document';
  identifier: string | null;
  title: string | null;
  index: number | null;
  urlHash: string | null;
}

export interface TextQuoteSelector {
  exact: string;
  prefix: string;
  suffix: string;
}

export interface OverlappingElementHint {
  tagName: string;
  cssPath: string;
  textPreview: string;
}

export interface ElementAnchor {
  stableId: string | null;
  stableAttributes: Record<string, string>;
  cssPath: string;
  sectionRelativeCssPath: string | null;
  tagName: string;
  classList: string[];
  textQuote: TextQuoteSelector | null;
  outerHtmlSnippet: string;
  overlappingElements?: OverlappingElementHint[];
}

export interface DomViewportGeometry {
  documentRect: Rect;
  sectionRelativeRect: NormalizedRect | null;
  viewport: {
    width: number;
    height: number;
    scrollX: number;
    scrollY: number;
    zoomFactor: number;
    devicePixelRatio: number;
  };
}

export interface CaptureAsset {
  contextPngPath: string;
  width: number;
  height: number;
}

export interface CommentRecord {
  id: string;
  sessionId: string;
  number: number;
  captureSource: CaptureSource;
  targetType: TargetType;
  status: CommentStatus;
  tag?: CommentTag | null;
  body: string;
  documentHashAtCreation: string | null;
  screenContext?: ScreenOverlayContext | null;
  sectionContext?: SectionContext | null;
  elementAnchor?: ElementAnchor | null;
  domGeometry?: DomViewportGeometry | null;
  capture: CaptureAsset | null;
  attachments?: CaptureAsset[] | null;
  agentNote?: string | null;
  sentAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReanchorCandidate {
  candidateId: string;
  sectionContext: SectionContext | null;
  stableId: string | null;
  stableAttributes: Record<string, string>;
  cssPath: string;
  sectionRelativeCssPath: string | null;
  tagName: string;
  textQuote: TextQuoteSelector | null;
  sectionRelativeRect: NormalizedRect | null;
}

export interface ReanchorResult {
  status: 'anchored' | 'needs_reconfirm';
  matchedCandidateId: string | null;
  bestScore: number;
  runnerUpScore: number;
  reason: string;
}

export interface ExportOptions {
  excludeAbsolutePaths?: boolean;
  includeResolved?: boolean;
  includeSent?: boolean;
  includeAgentInstructions?: boolean;
  selectedCommentIds?: string[];
  exportedAt?: string;
  language?: AppLanguage;
  customNote?: string;
}

export interface ExportBundle {
  reviewMd: string;
  reviewJson: string;
  includedComments: CommentRecord[];
  imageRelativePaths: Record<string, string>;
  attachmentRelativePaths?: Record<string, string[]>;
}

export type NativeBridgeMessage =
  | { type: 'ping'; timestamp: number }
  | { type: 'pong'; version: string; desktopReady: boolean }
  | { type: 'tab_focus_state'; active: boolean; url: string | null; title: string | null; fileUrlAllowed: boolean }
  | { type: 'command_toggle_annotate'; mode?: 'auto' | 'element' | 'area' }
  | { type: 'comment_created'; sessionHint: { url: string | null; title: string | null }; comment: CommentRecord; captureDataUrl?: string | null }
  | { type: 'comment_reanchor_status'; commentId: string; status: CommentStatus }
  | { type: 'document_changed'; canonicalPath: string; contentHash: string };
