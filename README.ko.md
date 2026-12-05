<div align="center">
  <img src="./assets/symbol.png" alt="HTML Review Bridge Symbol" width="96" height="96" />
  <h1>HTML Review Bridge</h1>
  <p><strong>더 이상 AI에게 직접 설명하지 마세요.</strong></p>
  <p>AI 에이전트에게 화면 수정을 요청하는 가장 간편한 방법, <strong>HTML Review Bridge</strong>.</p>
  <p>
    브라우저에서 프로토타입을 보다 수정할 게 있으면 클릭해서 코멘트를 남기세요.<br/>그리고 AI에게 코멘트와 캡처를 바로 전달하세요.
  </p>
  <p>
    <code>macOS &amp; Windows</code> · <code>Local-First</code> · <code>Zero DOM Mutation</code> · <code>Local stdio MCP</code> · <code>English &amp; 한국어 지원</code>
  </p>
  <p>
    <strong>Language:</strong> <a href="./README.md">English</a> · 한국어
  </p>
</div>

<p align="center">
  <img src="./assets/hero-banner.png" alt="HTML Review Bridge Overview" width="100%" />
</p>

## See it in action

<p align="center">
  <img src="./assets/demo.gif" alt="HTML Review Bridge Demo" width="100%" />
</p>

<p align="center">
  브라우저에서 <code>⌘+Shift+A</code> (Windows: <code>Ctrl+Shift+A</code>)로 바로 코멘트를 남기고, <code>review.md</code> · <code>review.json</code> · 문맥 캡처 PNG를 한 번에 전달합니다.
  <br />
  <a href="./docs/design-preview.html">인터랙티브 디자인 시안(HTML) 열어보기</a> · <a href="./docs/README.md">상세 기획 문서 보기</a>
</p>

---

## 사용 흐름

1. 앱을 설치하면 상단 메뉴 바/시스템 트레이에 조용히 상주합니다. **HTML 기본 열기 앱을 바꾸거나 별도 뷰어를 켤 필요가 없습니다.** 평소처럼 Chrome·Safari·Edge 등에서 문서를 엽니다.
2. 검토 중 사용자 지정 단축키(기본 `⌘+Shift+A` / `Ctrl+Shift+A`)를 누르면 즉시 코멘트 오버레이가 나타납니다. 영역을 드래그하거나 요소를 클릭해 코멘트를 남기고, 끝나면 원래 화면으로 바로 돌아갑니다. 원본 HTML은 수정하지 않습니다.
3. 화면 구석의 컴팩트한 플로팅 바와 코멘트 목록에서 쌓인 항목을 확인하고, 설정에서 **English(기본값)** / **한국어**를 언제든 즉시 전환할 수 있습니다.
4. **전달하기** 버튼으로 실행 중인 **Orca** 또는 **Claude Code**에 바로 전달하거나, **전체 복사 / 폴더 저장 / ZIP 내보내기**로 원하는 AI 도구에 붙여 넣습니다. 내장 로컬 MCP(`stdio`)를 연결하면 에이전트가 코멘트와 캡처를 직접 조회하고 해결 처리할 수 있습니다.

## 어디에서 열든 쓰려면 (2-Tier 하이브리드)

- **화면 오버레이 모드 (기본 · 확장 불필요):** 전역 단축키로 별도 앱 전환 없이 현재 화면에 투명 스냅샷 오버레이를 띄워 영역 코멘트를 누적합니다. OS 오버레이만으로 일반 브라우저의 DOM이나 현재 URL을 안정적으로 얻을 수는 없으므로, 이 모드에서는 **문맥 포함 PNG 캡처 + 오프라인 로컬 OCR 텍스트**를 기준으로 저장하고, 필요 시 코멘트 목록에서 HTML 파일을 연결합니다. 로컬 HTML뿐 아니라 `localhost`, 웹, PDF, 슬라이드 화면 어디서나 바로 동작합니다.
- **DOM 부스트 모드 (선택 · Chrome/Edge 초경량 확장):** Chrome/Edge에 선택 확장을 1번 추가해두면(로컬 `file://` HTML은 브라우저의 "파일 URL에 대한 액세스 허용" 토글 1회 활성화), **쓰던 브라우저 그대로** 같은 단축키가 자동으로 정밀 모드로 승격됩니다. 브라우저 내부의 격리된 Closed Shadow DOM 인스펙터로 요소 클릭·영역 드래그·스크롤/슬라이드 추종 핀·수정 후 보수적 재매칭까지 지원하며, 코멘트 모드에서도 스크롤·슬라이드 전환 키와 `Alt`/`Option` 임시 패스스루를 유지합니다.
- 단축키는 OS별로 지정·변경합니다. 등록에 실패하면 다른 조합을 고르게 하고, 등록 가능한 경우에도 다른 앱의 모든 단축키 충돌을 감지한다고 가정하지 않습니다.

## 위치 정밀도: 화면·OCR과 DOM 단서를 함께 저장

- **검토 세션 & 문서:** 연결된 파일명·프로젝트 기준 상대 경로, 문서 버전 지문(SHA-256), 슬라이드/섹션 식별자(DOM 부스트 모드).
- **화면 & 로컬 OCR (공통 / 화면 오버레이 기본):** 선택 영역·디스플레이 배율(Retina/Windows DPI) 보정 문맥 캡처 PNG와 오프라인 로컬 OCR(macOS Vision / Windows.Media.Ocr) 텍스트 단서를 저장합니다.
- **요소 앵커 (DOM 부스트 모드):** 안정적인 ID/속성 우선, CSS 경로와 주변 텍스트(W3C `TextQuoteSelector`)를 4계층 단서로 저장합니다. Canvas/SVG 차트 등은 영역 코멘트로 처리합니다. 렌더링된 DOM에 대응하는 소스 줄을 항상 찾을 수 있다고 가정하지 않습니다.
- **재확인:** 파일이 바뀌어 대상을 확실히 찾지 못하면 기존 캡처를 보여주고 재지정을 요청합니다. 다른 요소로 조용히 옮기지 않습니다.
- **전달:** 단일 항목 복사도 시점별 폴더에 캡처 PNG를 함께 저장해 경로를 포함하며, 전체 복사·폴더 저장·ZIP은 `review.md`, `review.json`, 선택한 PNG를 함께 전달합니다. 절대 경로는 기본 내보내기에서 제외합니다.

## AI 연결 순서

1. **복사·파일 내보내기 (구현 완료):** Claude Code, GPT/Codex, Antigravity, Grok Build 등 어느 쪽이든 사용자가 세션을 직접 선택해 붙여 넣거나 첨부할 수 있습니다.
2. **로컬 MCP 서버 (`stdio`) + Orca / Claude Code 원클릭 전송 (구현 완료):**
   - **로컬 MCP (`packages/mcp`):** 외부 네트워크 포트를 열지 않는 `stdio` 파이프 전용 로컬 MCP 서버입니다. 에이전트(Antigravity·Claude Code·Codex 등)가 `list_review_sessions`, `get_review_comments`, `get_comment_capture`(PNG 이미지 직접 반환), `resolve_comment` 도구로 코멘트를 읽고 해결 표시할 수 있습니다. 앱 설정에서 **MCP 설정 복사** 버튼으로 JSON을 바로 복사할 수 있습니다.
   - **원클릭 전송:** 드로어의 **전달하기** 화면에서 실행 중인 **Orca 에이전트(채팅/터미널)** 또는 **Claude Code (`--resume` / 새 대화 명시)** 로 묶음을 바로 전달합니다. 전송에 실패하면 번들 폴더 경로를 클립보드에 자동 복사해 폴백합니다.
3. **인앱 질의·추가 어댑터 (후속):** 대상별 공식 SDK/CLI/API가 지원하는 범위에서 확장하며, 화면 자동 입력은 기본 방식으로 쓰지 않습니다.

## 프로젝트 구조 및 빠른 시작

```text
html-review-bridge/
├── packages/core/       # 공유 타입, 4계층 앵커·보수적 재매칭 엔진, 절대 경로 Sanitizer, 영문/한국어 Markdown/JSON 내보내기
├── packages/mcp/        # 외부 포트 미개방 로컬 stdio MCP 서버 (세션/코멘트/PNG 캡처 조회·해결 표시)
├── apps/desktop/        # Electron 메뉴 바 허브, 활성 디스플레이 투명 오버레이, 로컬 OCR, Orca/Claude 브리지, React HUD (EN/KO)
├── apps/extension/      # 선택 설치용 Chrome/Edge Manifest V3 DOM 부스터 (Isolated World + Closed Shadow DOM)
├── fixtures/            # 가짜 데이터 한국어 보고서형·슬라이드형 테스트 HTML 2종 (실제 채용 자료 미포함)
├── docs/                # 상세 기획 문서 및 인터랙티브 디자인 시안
└── assets/              # 브랜드 심볼, 히어로 배너, 서비스 소개 GIF
```

### 일반 사용자 설치 (GitHub Releases)

- [GitHub Releases](https://github.com/roydude/html-review-bridge/releases)에서 OS에 맞는 설치 파일(macOS `.dmg`, Windows `.exe`, 선택 확장 `.zip`)을 내려받아 설치합니다.
- 버전 태그(`v1.0.0` 등)를 푸시하면 `.github/workflows/release.yml`이 macOS/Windows 설치 파일과 확장 묶음을 자동 빌드해 Releases에 업로드합니다.

### 개발 환경 실행 및 macOS 로컬 설치

```bash
# 1. 의존성 설치
pnpm install

# 2. 전체 워크스페이스 빌드 (core + mcp + extension + desktop)
pnpm build

# 3. 타입체크 및 단위·통합 테스트 실행
pnpm typecheck
pnpm test

# 4. macOS 앱 패키징 및 ~/Applications 설치
pnpm install:mac
```

### 선택 Chrome/Edge DOM 부스터 불러오기

1. 앱 설정의 **3. 브라우저 정밀 선택 연결 (Chrome · Edge)**에서 **확장 폴더 열기** 버튼을 누르거나(`pnpm build:extension`으로 `apps/extension/dist` 빌드), 해당 폴더 경로를 확인합니다.
2. Chrome 또는 Edge에서 `chrome://extensions`를 열고 **개발자 모드**를 켠 뒤 **압축해제된 확장 프로그램을 로드**에서 열린 확장 폴더를 선택합니다.
3. 로컬 `.html` 파일(`file://`)에서도 DOM 부스트를 사용하려면 확장 세부정보에서 **파일 URL에 대한 액세스 허용**을 켭니다.

## 보안 및 격리 원칙

- 확장 ↔ 데스크톱 앱 통신은 개방 TCP 포트 없이 OS 수준에서 확장 ID를 검증하는 **Native Messaging**을 기본 채택하고, 브라우저 인스펙터는 Isolated World + Closed Shadow DOM으로 페이지 JS와 격리합니다.
- 캡처·로컬 OCR·저장은 100% 로컬(`userData`)에서 처리하며 자동 업로드와 텔레메트리를 포함하지 않습니다.
- 외부 전송·내보내기는 포함 내용을 미리 보여준 뒤 사용자가 실행할 때만 수행하며, 절대 경로는 기본 내보내기에서 제외합니다.

## 상세 기획 문서

- [docs/README.md](./docs/README.md) — 기획 인덱스 및 핵심 결정 요약
- [docs/01-prd.md](./docs/01-prd.md) — 제품 요구사항 정의서 (PRD)
- [docs/02-ux-design.md](./docs/02-ux-design.md) — Filee식 Ambient UX 및 화면/인터랙션 설계
- [docs/03-data-and-anchoring.md](./docs/03-data-and-anchoring.md) — 데이터 모델, 앵커링·로컬 OCR·내보내기 스펙
- [docs/04-architecture-and-security.md](./docs/04-architecture-and-security.md) — 아키텍처, 보안 격리(Native Messaging), AI 연동 설계
- [docs/05-roadmap-and-validation.md](./docs/05-roadmap-and-validation.md) — 첫 실험(PoC), 단계별 로드맵, 테스트·검증 계획
- [docs/design-preview.html](./docs/design-preview.html) — 브라우저에서 바로 체험하는 인터랙티브 디자인 시안
