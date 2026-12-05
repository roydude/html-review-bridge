# 03. 데이터 모델, 앵커링·캡처 및 내보내기 스펙

## 1. 로컬 저장소 구조 (`userData`)

원본 HTML과 사용자 작업 폴더를 건드리지 않기 위해 모든 검토 데이터는 OS별 앱 데이터 디렉터리(`app.getPath('userData')`) 내부에만 저장한다. 화면 오버레이 모드와 DOM 부스트 모드의 코멘트는 **하나의 통합 저장소**에 기록된다.

```text
<userData>/
├── review.db                       # SQLite (WAL 모드) — 검토 세션, 코멘트, 문서 지문, 에이전트 세션 매핑
├── settings.json                   # 단축키, OCR 옵션, 기본 내보내기 설정, 확장 연결 상태
└── captures/
    └── <sessionId>/
        ├── <commentId>-context.png # 문맥 패딩 + 대상 강조 박스/핀 합성 캡처
        └── <commentId>-raw.png     # (선택) 강조선 없는 원본 크롭 (OCR 재실행/비교용)
```

---

## 2. 통합 검토 세션 모델 (`ReviewSession`)

화면 오버레이 모드에서는 **파일을 먼저 지정하지 않아도** 즉시 코멘트를 남길 수 있어야 하므로, 문서 단위가 아니라 `ReviewSession`을 최상위 단위로 두고 로컬 HTML 문서 정보를 선택적으로 연결(또는 DOM 부스트 모드에서 자동 연결)한다.

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `id` | `string (UUID)` | 검토 세션 고유 ID |
| `title` | `string` | 세션 표시명 (연결된 파일명 또는 자동 생성 `"화면 검토 2026-12-05 10:15"`) |
| `targetKind` | `'local_html' \| 'web_url' \| 'screen_only'` | 검토 대상 유형 |
| `canonicalPath` | `string \| null` | 로컬 HTML 절대 경로 (**내부 전용, 기본 내보내기 제외**; macOS NFD/NFC·Windows 대소문자 정규화) |
| `fileName` | `string \| null` | 파일명 (예: `2026 상반기 채용 보고서.html`) |
| `projectRootPath` | `string \| null` | 추론(상위 `.git`/`package.json`) 또는 사용자 지정 프로젝트 루트 (**내부 전용**) |
| `relativePath` | `string \| null` | 프로젝트 기준 상대 경로 (예: `reports/2026 상반기 채용 보고서.html`) |
| `pageUrl` | `string \| null` | 웹 URL(`http://localhost:...` 등; `file://` 경로는 `relativePath`로 치환해 절대 경로 노출 방지) |
| `contentHash` | `string \| null` | 로컬 HTML의 SHA-256 해시 (버전 지문) |
| `linkedAgentSession` | `object \| null` | (Phase 2) 사용자가 명시적으로 연결한 에이전트·프로젝트·세션 ID |
| `createdAt` / `updatedAt` | `string (ISO-8601)` | 생성·갱신 시각 |

---

## 3. 통합 코멘트 모델 (`CommentRecord`)

하나의 검토 세션 안에 `screen_overlay`(화면 오버레이 모드) 코멘트와 `dom_booster`(DOM 부스트 모드) 코멘트가 자연스럽게 공존할 수 있다.

```typescript
interface CommentRecord {
  id: string;
  sessionId: string;
  number: number;                                 // 세션 내 표시 번호 (1, 2, 3...)
  captureSource: 'screen_overlay' | 'dom_booster';
  targetType: 'element' | 'area' | 'pin';
  status: 'open' | 'resolved' | 'needs_reconfirm' | 'dismissed';
  tag?: 'copy' | 'layout' | 'data' | 'question' | null;
  body: string;                                   // 사용자 코멘트 본문
  documentHashAtCreation: string | null;          // 작성 시점 HTML SHA-256

  // Tier 1 (화면 오버레이 모드) 단서
  screenContext?: ScreenOverlayContext | null;

  // Tier 2 (DOM 부스트 모드) 정밀 앵커
  sectionContext?: SectionContext | null;
  elementAnchor?: ElementAnchor | null;
  domGeometry?: DomViewportGeometry | null;

  // 공통 시각 캡처
  capture: {
    contextPngPath: string;                       // 내부 파일명
    width: number;
    height: number;
  };
  createdAt: string;
  updatedAt: string;
}
```

---

## 4. Tier 1: 화면 오버레이 모드 위치·캡처·로컬 OCR 스펙

확장 없이 동작하는 기본 모드에서는 **시각적 문맥 + 오프라인 로컬 OCR**로 AI가 수정 위치를 정확히 찾게 돕는다.

```typescript
interface ScreenOverlayContext {
  displayId: number;
  displayBounds: { x: number; y: number; width: number; height: number };
  scaleFactor: number;                            // macOS Retina 2.0, Windows 1.25/1.5 등
  // 모니터 논리 좌표(DIP) 기준 선택 영역
  selectionRect: { x: number; y: number; width: number; height: number };
  // 문맥 패딩이 포함된 캡처 영역
  contextCropRect: { x: number; y: number; width: number; height: number };
  // 선택 영역이 문맥 캡처 내부에서 차지하는 상대 좌표 (0.0~1.0)
  highlightNormalizedRect: { x: number; y: number; width: number; height: number };
  // OS 로컬 오프라인 OCR 결과 (선택 영역 + 근접 주변 텍스트)
  ocr?: {
    text: string;                                 // 인식된 한국어/영어 텍스트 (최대 200자)
    engine: 'macos-vision' | 'windows-ocr' | 'local-wasm' | 'none';
    confidence: number | null;
  } | null;
  // 보조 단서 (취득 가능한 경우만, 실패 시 null)
  windowTitleHint?: string | null;
}
```

### 로컬 OCR 설계 원칙
- **100% 오프라인 실행:** 민감 문서(채용 자료 등)가 외부 API로 나가지 않도록 OS 내장 엔진을 최우선 사용한다.
  - **macOS:** `VNRecognizeTextRequest` (Apple Vision Framework — 한국어/영어 정확도 최상, 번들 용량 0 추가)
  - **Windows:** `Windows.Media.Ocr` (WinRT OCR — 한국어 언어 팩 지원, 번들 용량 0 추가)
  - **폴백:** OS 언어 팩 미설치 시 선택적으로 로컬 경량 OCR 또는 OCR 생략(이미지 캡처만 저장)
- OCR은 선택 직후 비동기로 실행되며(목표 < 250ms), 실패해도 코멘트 저장을 막지 않는다.

---

## 5. Tier 2: DOM 부스트 모드 다계층 앵커링 & 보수적 재매칭 스펙

Chrome/Edge 선택 확장이 활성화된 경우, W3C Web Annotation 및 Hypothesis 재앵커링 철학을 적용해 **같은 문구가 여러 섹션에 있어도 구분**하고 **문서 수정 시 절대 조용히 오매칭하지 않도록** 한다.

### 5.1 섹션 / 슬라이드 컨텍스트 (`SectionContext`)
조상 트리 탐색 우선순위:
1. 명시적 슬라이드/섹션 속성: `[data-slide]`, `[data-slide-id]`, `[data-section]`, reveal.js `.slides > section.present`, Marp `section[id]`
2. 시맨틱 랜드마크: `section[id]`, `article[id]`, `[role="tabpanel"]`, `[role="region"][aria-label]`
3. 가장 가까운 선행 제목(`h1`/`h2`/`h3` 텍스트 최대 60자 + 인덱스)
4. 현재 `location.hash` (`#/2`, `#section-kpi`) 및 스크롤 스냅 인덱스

```typescript
interface SectionContext {
  kind: 'slide' | 'section' | 'heading' | 'document';
  identifier: string | null;
  title: string | null;
  index: number | null;
  urlHash: string | null;
}
```

### 5.2 4계층 요소 앵커 (`ElementAnchor`)
```typescript
interface ElementAnchor {
  // Tier 1: 안정 식별자 (랜덤/프레임워크 자동생성 ID 패턴 제외)
  stableId: string | null;
  stableAttributes: Record<string, string>;       // data-testid, data-id, data-anchor, name, aria-label, role

  // Tier 2: 구조 경로
  cssPath: string;                                // 문서 유일성 검증 CSS 경로
  sectionRelativeCssPath: string | null;          // 섹션 내부 상대 CSS 경로
  tagName: string;
  classList: string[];

  // Tier 3: W3C TextQuoteSelector
  textQuote: {
    exact: string;                                // 정규화 요소 텍스트 (최대 160자)
    prefix: string;                               // 섹션 내 직전 문맥 (최대 40자)
    suffix: string;                               // 섹션 내 직후 문맥 (최대 40자)
  } | null;

  // Tier 4: 속성·스니펫 힌트 (절대 경로 제외)
  outerHtmlSnippet: string;                       // 최대 240자
  overlappingElements?: Array<{                   // 영역 드래그 시 겹치는 대표 요소 후보 (최대 3개)
    tagName: string;
    cssPath: string;
    textPreview: string;
  }>;
}
```

### 5.3 DOM 뷰포트·좌표 (`DomViewportGeometry`)
- `documentRect`: 문서 기준 CSS px 좌표
- `sectionRelativeRect`: 섹션 기준 상대 좌표 + `0.0~1.0` 정규화 비율
- `viewport`: `{ width, height, scrollX, scrollY, zoomFactor, devicePixelRatio }`

### 5.4 보수적 재매칭(Re-anchoring) 알고리즘
문서 새로고침·수정 후 기존 `dom_booster` 코멘트를 재검증한다:

1. **문서 해시 동일:** `stableId` / `cssPath`로 노드를 찾고 `exact` 텍스트와 섹션 일치 확인 → 실시간 `getBoundingClientRect()`로 핀 갱신 (스크롤·확대 변화 완벽 추종).
2. **문서 해시 변경:**
   - 섹션 컨텍스트로 후보 범위를 좁힌 뒤 다계층 점수(0~100) 산출:
     - `stableId` / `stableAttributes` 정확 일치: **+50**
     - `sectionContext` 일치: **+20**
     - `cssPath` / `sectionRelativeCssPath` + `tagName` 일치: **+20**
     - `textQuote.exact` 일치: **+25** (유사도 >= 0.85 시 +12)
     - `prefix`/`suffix` 문맥 일치: **+10**
     - `sectionRelativeRect` 중심점 근접(거리 < 0.15): **+10**
   - **자동 부착 조건 (`anchored`):** 최고 점수 **>= 75** AND **2위 후보와 점수 차 >= 20** AND `(구조/ID 일치 OR 섹션+문맥 일치)`.
   - **재확인 강제 (`needs_reconfirm`):** 위 조건 미달 시(동일 문구 중복으로 1·2위 격차 < 20 포함) **절대 임의 요소로 옮기지 않고** 기존 캡처와 함께 사용자에게 `[위치 재지정]` 또는 `[해결 처리]`를 요청한다.

---

## 6. 고해상도 문맥 캡처 규칙 (공통)

1. **자기 캡처 방지:**
   - 화면 오버레이 모드: `overlayWindow.setContentProtection(true)` 설정 + 오버레이 표시 직전 스냅샷 취득.
   - DOM 부스트 모드: 캡처 순간 Shadow DOM 핀·호버 박스 일시 숨김 → `chrome.tabs.captureVisibleTab` (또는 트레이 앱 크롭) → 즉시 복원.
2. **문맥 패딩 크롭:** 대상 영역 상하좌우에 `clamp(64px, max(width, height)*0.25, 180px)` 문맥 패딩을 더해 주변 제목·카드·여백이 함께 보이게 자른다.
3. **강조 합성:** 문맥 크롭 PNG 위에 대상 영역을 `2px #E11D48` 테두리 + 8% 틴트 + 번호 배지(`#1`)로 합성해 저장한다.
4. **DPR 보정:** 다중 모니터 환경에서 각 모니터의 `scaleFactor`와 브라우저 `devicePixelRatio`를 분리 계산해 Retina(2x) 및 Windows 125%/150% 배율에서도 크롭 오차를 방지한다.

---

## 7. 내보내기 포맷 정식 스펙

### 7.1 검토 묶음 구조 (폴더 / ZIP)
```text
review-bundle-2026-상반기-채용-보고서-20261205-1015/
├── review.md                 # AI 에이전트·사람 모두 바로 읽는 Markdown 요약
├── review.json               # 기계 판독용 정밀 메타데이터 (v1)
└── images/
    ├── comment-01.png        # DOM 부스트 코멘트 문맥 캡처
    ├── comment-02.png        # 화면 오버레이 코멘트 문맥 캡처
    └── comment-03.png
```

### 7.2 `review.md` 통합 템플릿 (DOM 부스트 + 화면 오버레이 혼재 지원)

```markdown
# HTML 검토 요청: 2026 상반기 채용 보고서.html

- **상대 경로:** `reports/2026 상반기 채용 보고서.html`
- **문서 지문 (SHA-256):** `a3f9c21e88b4`
- **검토 시각:** 2026-12-05 10:15 (KST)
- **포함 코멘트:** 2건 (열림 2)

> **수정 지침:** 아래 각 코멘트의 위치 정보와 첨부 캡처를 참고해 원본 HTML을 수정해 주세요.
> 위치가 모호하거나 여러 후보가 보이면 임의로 바꾸지 말고 먼저 확인해 주세요.

---

## #1 [DOM 요소 · 문구] 슬라이드 2 — "2. 채용 퍼널 전환율"

- **코멘트:** 수치 단위 '명'을 '건'으로 통일하고 보조 설명을 한 단계 키워주세요.
- **대상 요소:** `<p class="metric-value">` (`전년 대비 +12% (142명)`)
- **안정 식별자:** `data-testid="funnel-kpi-2"`
- **CSS 경로:** `section#funnel > div.kpi-grid > article:nth-of-type(2) > p.metric-value`
- **주변 문맥:** `...서류 통과율 | ` **`전년 대비 +12% (142명)`** ` | 전월 기준...`
- **화면 위치:** 뷰포트 `1440×900` (확대 100%, DPR 2) · 영역 `(512, 284, 240×42)`
- **캡처:** `images/comment-01.png`

---

## #2 [화면 캡처 · 레이아웃] 영역 주석 (DOM 미수집)

- **코멘트:** 차트 범례가 상단 막대 레이블과 겹칩니다. 범례를 차트 하단으로 이동해 주세요.
- **영역 내 인식 텍스트 (로컬 OCR):** `직군별 지원 추이 / 개발 / 디자인 / PM`
- **화면 위치:** 디스플레이 `1440×900` (배율 2x) · 선택 영역 `(680, 410, 320×110)`
- **캡처:** `images/comment-02.png`
```

### 7.3 절대 경로 마스킹 안전장치
- 내보내기 직전 **경로 새니타이저**가 `canonicalPath`, `projectRootPath`, `file:///Users/...`, `C:\Users\...` 패턴을 검사해 상대 경로 또는 `<local-path-redacted>`로 자동 치환한다.
- 로컬 CLI 에이전트 사용자를 위해 폴더 내보내기 완료 화면에서 **`번들 폴더 경로 복사`** 버튼만 별도의 명시적 액션으로 제공한다.
