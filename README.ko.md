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

## How it works

**간단합니다. 설치하고, 캡처하고, 전달하세요.**
일일이 적기 귀찮았던 위치, 환경 정보를 AI에게 대신 알려드릴게요.

1. **설치:** 앱을 켜 두면 상단 메뉴 바에 조용히 상주합니다. 평소 쓰던 Chrome·Safari·Edge 그대로 사용하세요.
2. **캡처:** `⌘+Shift+A`(`Ctrl+Shift+A`)로 수정할 영역을 드래그해 코멘트만 남기세요. 좌표, 창 크기, 문맥 캡처, 오프라인 OCR까지 자동으로 담깁니다.
3. **전달:** Orca나 로컬 MCP로 바로 보내거나 복사·내보내기 한 번으로 끝. 수정이 끝날 때까지 원본 캡처를 보며 직접 확인하고 완료 처리할 수 있습니다.

**로컬 HTML 파일을 검토할 때:** 파일을 플로팅 바에 끌어 놓거나 Finder에서 **다음으로 열기 -> HTML Review Bridge**를 선택하세요. 검토 창에서 요소를 클릭하면 바로 코멘트를 남길 수 있고, 브라우저 확장이나 화면 녹화 권한이 필요하지 않습니다. 에이전트가 파일을 수정하면 화면을 다시 불러오며, 번호 핀이 요소를 따라가 수정 결과를 그 위치에서 확인할 수 있습니다. 기본 브라우저는 바뀌지 않습니다.

## 설치 및 빠른 시작

### 1. 설치 파일 다운로드 (일반 사용자 권장)

[GitHub Releases (최신 버전)](https://github.com/roydude/html-review-bridge/releases/latest)에서 OS에 맞는 설치 파일을 내려받습니다.

#### macOS (Apple Silicon `.dmg`)

1. `HTML-Review-Bridge-vX.Y.Z-mac-arm64.dmg`를 내려받아 열고 **HTML Review Bridge.app**을 `/Applications`(응용 프로그램) 폴더로 드래그합니다.
2. **최초 실행 안내 (미공증 오픈소스 빌드):** 현재 배포본은 유료 Apple Developer ID 공증 없이 임시(ad-hoc) 서명되어 있습니다. macOS Gatekeeper에서 *"열 수 없음"* 또는 *"손상되었기 때문에 열 수 없음"* 경고가 뜨면 터미널에서 아래 명령을 1회 실행한 뒤 앱을 엽니다.
   ```bash
   xattr -cr "/Applications/HTML Review Bridge.app"
   ```
3. **화면 녹화 권한 허용 (최초 1회):** **시스템 설정 -> 개인정보 보호 및 보안 -> 화면 및 시스템 오디오 녹음**에서 **HTML Review Bridge**를 켜고 앱을 재시작합니다.
   - **이전 버전에서 업데이트한 경우:** macOS는 임시 서명 앱의 권한을 빌드별 서명 해시에 묶어 두므로, 업데이트 후 토글이 켜져 있어도 실제 캡처가 차단될 수 있습니다. 앱의 **설정 -> 2. 화면 캡처 권한 -> 권한 초기화 후 다시 허용**을 누르거나(`tccutil reset ScreenCapture com.htmlreviewbridge.app`), 다시 켠 뒤 앱을 재시작해 주세요.

#### Windows (x64 `.exe`)

1. `HTML-Review-Bridge-Setup-X.Y.Z-win-x64.exe`를 내려받아 설치 프로그램을 실행합니다.
2. Windows Defender SmartScreen 경고가 나타나면 **추가 정보 -> 실행**을 선택합니다.
3. 설치 후 실행하면 작업 표시줄 알림 영역에 조용히 상주합니다.

### 2. 선택 Chrome / Edge DOM 부스터 확장 설치

화면 오버레이 모드는 브라우저 확장 없이 바로 동작합니다. Chrome/Edge에서 정확한 DOM 요소 선택과 스크롤 추종 핀까지 사용하려면 아래 단계를 1회 진행하세요.

1. [GitHub Releases](https://github.com/roydude/html-review-bridge/releases/latest)에서 `HTML-Review-Bridge-Chrome-Extension-vX.Y.Z.zip`을 받아 압축을 풀거나, 데스크톱 앱의 **설정 -> 3. 브라우저 정밀 선택 연결 (Chrome · Edge)**에서 **확장 폴더 열기**를 누릅니다.
2. Chrome 또는 Edge에서 `chrome://extensions`(Edge: `edge://extensions`)를 열고 **개발자 모드**를 켠 뒤, **압축해제된 확장 프로그램을 로드**에서 확장 폴더를 선택합니다.
3. 로컬 `.html` 파일(`file://`)에서도 DOM 부스트를 사용하려면 확장 세부정보에서 **파일 URL에 대한 액세스 허용**을 켭니다.

### 3. 소스 코드 빌드 및 로컬 설치 (개발자용)

**사전 요구 사항:** Node.js `22+`, `pnpm` `10+`

```bash
# 1. 저장소 클론 및 의존성 설치
git clone https://github.com/roydude/html-review-bridge.git
cd html-review-bridge
pnpm install

# 2. 전체 워크스페이스 빌드 (core + mcp + extension + desktop)
pnpm build

# 3. 타입체크 및 단위·통합 테스트 실행
pnpm typecheck
pnpm test

# 4. macOS 앱 패키징 및 ~/Applications 설치 (개발 실행: pnpm --filter @html-review-bridge/desktop dev)
pnpm install:mac
```

> **macOS 로컬 재빌드 팁:** `package-mac.mjs`는 키체인에 `Developer ID Application` 인증서나 `HTML Review Bridge Dev` 이름의 로컬 자체 서명 코드 서명 인증서(또는 `MAC_CODESIGN_IDENTITY` 환경 변수)가 있으면 자동으로 해당 인증서로 서명해 재빌드 시에도 macOS 화면 녹화 권한이 유지됩니다. 없으면 임시 서명(`-`)으로 폴백합니다.

## 어디에서 열든 쓰려면 (2-Tier 하이브리드)

- **화면 오버레이 모드 (기본 · 확장 불필요):** 전역 단축키로 별도 앱 전환 없이 현재 화면에 투명 스냅샷 오버레이를 띄워 영역 코멘트를 누적합니다. OS 오버레이만으로 일반 브라우저의 DOM이나 현재 URL을 안정적으로 얻을 수는 없으므로, 이 모드에서는 **문맥 포함 PNG 캡처 + 오프라인 로컬 OCR 텍스트**를 기준으로 저장하고, 필요 시 코멘트 목록에서 HTML 파일을 연결합니다. 로컬 HTML뿐 아니라 `localhost`, 웹, PDF, 슬라이드 화면 어디서나 바로 동작합니다.
- **검토 창 (로컬 HTML 파일):** 앱 안에서 파일을 열고 요소나 영역을 직접 선택합니다. DOM 부스트 모드와 같은 요소 앵커를 저장합니다. **페이지 조작**으로 전환하거나 단축키를 누르면 탭, 버튼, 링크를 쓸 수 있습니다.
- **DOM 부스트 모드 (선택 · Chrome/Edge 초경량 확장):** Chrome/Edge에 선택 확장을 1번 추가해두면(로컬 `file://` HTML은 브라우저의 "파일 URL에 대한 액세스 허용" 토글 1회 활성화), **쓰던 브라우저 그대로** 같은 단축키가 자동으로 정밀 모드로 승격됩니다. 브라우저 내부의 격리된 Closed Shadow DOM 인스펙터로 요소 클릭·영역 드래그·스크롤/슬라이드 추종 핀·수정 후 보수적 재매칭까지 지원하며, 코멘트 모드에서도 스크롤·슬라이드 전환 키와 `Alt`/`Option` 임시 패스스루를 유지합니다.
- 단축키는 OS별로 지정·변경합니다. 등록에 실패하면 다른 조합을 고르게 하고, 등록 가능한 경우에도 다른 앱의 모든 단축키 충돌을 감지한다고 가정하지 않습니다.

## 위치 정밀도: 화면·OCR과 DOM 단서를 함께 저장

- **검토 세션 & 문서:** 연결된 파일명·프로젝트 기준 상대 경로, 문서 버전 지문(SHA-256), 슬라이드/섹션 식별자(DOM 부스트 모드).
- **화면 & 로컬 OCR (공통 / 화면 오버레이 기본):** 선택 영역·디스플레이 배율(Retina/Windows DPI) 보정 문맥 캡처 PNG와 오프라인 로컬 OCR(macOS Vision / Windows.Media.Ocr) 텍스트 단서를 저장합니다.
- **요소 앵커 (검토 창, DOM 부스트 모드):** 안정적인 ID/속성 우선, CSS 경로와 주변 텍스트(W3C `TextQuoteSelector`)를 4계층 단서로 저장합니다. Canvas/SVG 차트 등은 영역 코멘트로 처리합니다. 렌더링된 DOM에 대응하는 소스 줄을 항상 찾을 수 있다고 가정하지 않습니다.
- **재확인:** 파일이 바뀌어 대상을 확실히 찾지 못하면 기존 캡처를 보여주고 재지정을 요청합니다. 다른 요소로 조용히 옮기지 않습니다.
- **전달:** 단일 항목 복사도 시점별 폴더에 캡처 PNG를 함께 저장해 경로를 포함하며, 전체 복사와 폴더 저장은 `review.md`, `review.json`, 선택한 PNG를 함께 전달합니다. 절대 경로는 항상 제외합니다.

## AI 연결 순서

1. **복사·파일 내보내기 (구현 완료):** Claude Code, GPT/Codex, Antigravity, Grok Build 등 어느 쪽이든 사용자가 세션을 직접 선택해 붙여 넣거나 첨부할 수 있습니다.
2. **로컬 MCP 서버 (`stdio`) + Orca 원클릭 전송 (구현 완료):**
   - **로컬 MCP (`packages/mcp`):** 외부 네트워크 포트를 열지 않는 `stdio` 파이프 전용 로컬 MCP 서버입니다. 에이전트(Antigravity·Claude Code·Codex 등)가 `list_review_sessions`, `get_review_comments`, `get_comment_capture`(PNG 이미지 직접 반환), `resolve_comment` 도구로 코멘트를 읽고 해결 표시할 수 있습니다. 앱 설정에서 **MCP 설정 복사** 버튼으로 JSON을 바로 복사할 수 있습니다.
   - **원클릭 전송:** 드로어의 **전달하기** 화면에서 실행 중인 **Orca 에이전트(채팅/터미널)** 로 묶음을 바로 전달합니다. 전송에 실패하면 번들 폴더 경로를 클립보드에 자동 복사해 폴백합니다.
3. **인앱 질의·추가 어댑터 (후속):** 대상별 공식 SDK/CLI/API가 지원하는 범위에서 확장하며, 화면 자동 입력은 기본 방식으로 쓰지 않습니다.

## 프로젝트 구조

```text
html-review-bridge/
├── packages/core/       # 공유 타입, 4계층 앵커·보수적 재매칭 엔진, 절대 경로 Sanitizer, 영문/한국어 Markdown/JSON 내보내기
├── packages/mcp/        # 외부 포트 미개방 로컬 stdio MCP 서버 (세션/코멘트/PNG 캡처 조회·해결 표시)
├── apps/desktop/        # Electron 메뉴 바 허브, 활성 디스플레이 투명 오버레이, HTML 검토 창, 로컬 OCR, Orca 브리지, React HUD (EN/KO)
├── apps/extension/      # 선택 설치용 Chrome/Edge Manifest V3 DOM 부스터 (Isolated World + Closed Shadow DOM)
├── fixtures/            # 가짜 데이터 한국어 보고서형·슬라이드형 테스트 HTML 2종 (실제 채용 자료 미포함)
├── docs/                # 상세 기획 문서 및 인터랙티브 디자인 시안
└── assets/              # 브랜드 심볼, 히어로 배너, 서비스 소개 GIF
```

## 보안 및 격리 원칙

- 확장 ↔ 데스크톱 앱 통신은 개방 TCP 포트 없이 OS 수준에서 확장 ID를 검증하는 **Native Messaging**을 기본 채택하고, 브라우저 인스펙터는 Isolated World + Closed Shadow DOM으로 페이지 JS와 격리합니다.
- 캡처·로컬 OCR·저장은 100% 로컬(`userData`)에서 처리하며 자동 업로드와 텔레메트리를 포함하지 않습니다.
- 외부 전송·내보내기는 포함 내용을 미리 보여준 뒤 사용자가 실행할 때만 수행하며, 절대 경로는 항상 제외합니다.

## 상세 기획 문서

- [docs/README.md](./docs/README.md) — 기획 인덱스 및 핵심 결정 요약
- [docs/01-prd.md](./docs/01-prd.md) — 제품 요구사항 정의서 (PRD)
- [docs/02-ux-design.md](./docs/02-ux-design.md) — Filee식 Ambient UX 및 화면/인터랙션 설계
- [docs/03-data-and-anchoring.md](./docs/03-data-and-anchoring.md) — 데이터 모델, 앵커링·로컬 OCR·내보내기 스펙
- [docs/04-architecture-and-security.md](./docs/04-architecture-and-security.md) — 아키텍처, 보안 격리(Native Messaging), AI 연동 설계
- [docs/05-roadmap-and-validation.md](./docs/05-roadmap-and-validation.md) — 첫 실험(PoC), 단계별 로드맵, 테스트·검증 계획
- [docs/design-preview.html](./docs/design-preview.html) — 브라우저에서 바로 체험하는 인터랙티브 디자인 시안

## 상표

Claude, OpenAI, Antigravity, Cursor, Grok 로고의 권리는 각 회사에 있습니다. 검토를 전달할 에이전트를 구분하는 용도로만 사용하며, 각 회사의 보증이나 제휴를 뜻하지 않습니다.
