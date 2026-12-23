# 04. 기술 아키텍처, 보안 격리 및 AI 연동 설계 (방향 B)

## 1. 모노레포 구성 및 기술 스택

**① 트레이 상주 데스크톱 허브(화면 오버레이, 로컬 HTML 검토 창 포함)** 와 **② 선택 설치형 초경량 브라우저 확장(DOM 부스터)** 으로 역할을 분리하고, 앵커링·내보내기 핵심 로직은 공유 패키지로 관리한다.

```text
html-review-bridge/
├── packages/
│   └── core/                     # 공유 TS 타입, 4계층 앵커·재매칭 엔진, Markdown/JSON 직렬화, 경로 Sanitizer
├── apps/
│   ├── desktop/                  # Electron + TypeScript + React/Vite (트레이, 투명 오버레이, 플로팅 허브, SQLite, OCR, 내보내기)
│   └── extension/                # Chrome/Edge Manifest V3 초경량 확장 (Isolated World + Closed Shadow DOM 인스펙터)
└── fixtures/                     # 100% 가짜 데이터 한국어 보고서형·슬라이드형 테스트 HTML 2종
```

| 구성 요소 | 선정 기술 | 선정 근거 |
| --- | --- | --- |
| **데스크톱 허브 & 오버레이** | **Electron + TypeScript + React/Vite** | macOS·Windows 단일 코드베이스, 다중 모니터 투명 오버레이(`BrowserWindow`), `desktopCapturer`, `Tray`, `globalShortcut`, `chokidar` 통합 용이 |
| **선택 DOM 부스터** | **Chrome/Edge Manifest V3 + 순수 TS** | 사용자가 쓰던 브라우저를 바꾸지 않고도 정밀 DOM 앵커·스크롤 핀·재매칭 제공. 의존성 없는 경량 번들로 페이지 영향 최소화 |
| **확장 ↔ 데스크톱 브리지** | **Chrome Native Messaging** (기본) | OS stdin/stdout 파이프 + 확장 ID 검증으로 개방 TCP 포트 없음, 악성 웹페이지의 Cross-Site WebSocket Hijacking 원천 차단 |
| **로컬 저장소** | **SQLite (`better-sqlite3`, WAL 모드)** + PNG | 강제 종료 내성, 검토 세션·코멘트·버전·AI 세션 매핑 관리 및 추후 MCP 서버 연동에 적합 |
| **로컬 오프라인 OCR** | **macOS Vision / Windows.Media.Ocr** | 외부 API 전송 0, 한국어/영어 정확도 우수, 앱 번들 용량 증가 없음 |

---

## 2. 전체 시스템 아키텍처

```mermaid
flowchart TB
    subgraph Browser["사용자 기존 브라우저 (Chrome / Edge / Safari / Arc 등)"]
        Page["검토 대상 HTML (file:// 또는 localhost/웹)\n※ 원본 무수정 · 페이지 JS는 확장/앱에 접근 불가"]
        ExtCS["(선택) MV3 Content Script\nIsolated World + Closed Shadow DOM\n인스펙터 · 핀 · 패스스루"]
        ExtSW["(선택) MV3 Service Worker\nactiveTab 상태 · captureVisibleTab"]
        ExtCS <--> ExtSW
    end

    subgraph Desktop["Electron 트레이 상주 데스크톱 앱 (로컬 전용)"]
        Tray["Tray & Global Shortcut\n(단축키 자동 모드 분기)"]
        Overlay["Per-Display 투명 오버레이 창\nsetContentProtection(true)\n스냅샷 · 영역 드래그 · 팝오버"]
        Hub["플로팅 칩 & 미니 검토 드로어\n(필요할 때만 표시)"]
        Bridge["Native Messaging Host\n(확장 ID 검증 파이프)"]
        OCR["로컬 OCR 어댑터\n(macOS Vision / WinRT OCR)"]
        Store["SQLite (userData) + PNG Store\n+ chokidar 파일 감시"]
        Exporter["Bundle Exporter\n(경로 Sanitizer · 폴더)"]
        AI["(Phase 2+) AI Bridge\n(Orca / Local MCP)"]
    end

    ExtSW <==>|"Native Messaging\n(stdin/stdout JSON)"| Bridge
    Tray -->|"확장 활성 탭 확인"| Bridge
    Tray -->|"확장 없음 / 타 앱"| Overlay
    Overlay --> OCR
    Overlay --> Store
    Bridge --> Store
    Store --> Hub
    Hub --> Exporter
    Store --> AI
```

---

## 3. 핵심 서브시스템 설계

### 3.1 다중 모니터·HiDPI 투명 화면 오버레이 (Tier 1)
하나의 거대한 창으로 모든 모니터를 덮으면 서로 다른 DPI(예: 주 모니터 2x, 보조 모니터 1x)에서 좌표가 어긋나기 쉽다. 따라서 **모니터별 독립 오버레이 창(또는 커서가 위치한 활성 모니터 전용 창)** 전략을 사용한다:

1. 전역 단축키 입력 시 `screen.getDisplayNearestPoint(screen.getCursorScreenPoint())`로 활성 디스플레이와 `bounds`, `scaleFactor`를 즉시 조회한다.
2. **오버레이 창 띄우기 직전** `desktopCapturer.getSources({ types: ['screen'], thumbnailSize })`로 해당 디스플레이의 원본 해상도 스냅샷을 취득한다(오버레이가 이미 떠 있는 경우에도 `overlayWindow.setContentProtection(true)`로 자기 캡처 루프를 원천 차단).
3. 프레임 없는 투명 창(`transparent: true`, `frame: false`, `hasShadow: false`, `skipTaskbar: true`, `setAlwaysOnTop(true, 'screen-saver', 1)`, `setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })`)에 스냅샷을 배경으로 깔아 0.1초 만에 드래그/클릭 주석을 받는다.
4. 선택이 완료되면 `scaleFactor`를 적용해 고해상도 PNG에서 문맥 크롭을 수행하고, 강조 테두리를 합성해 저장한다.

### 3.2 선택 초경량 브라우저 확장 — DOM 부스터 (Tier 2)
- **최소 권한 원칙:**
  - `activeTab` + 선택적 `file://*/*` 호스트 권한. 사용자가 전역 단축키(또는 확장 아이콘)를 눌렀을 때만 인스펙터 UI가 활성화되며, 평소 브라우징에는 아무 UI도 띄우지 않는다.
  - 로컬 HTML(`file://`) 지원을 위해 Chrome/Edge 확장 관리 페이지(`chrome://extensions`)의 **"파일 URL에 대한 액세스 허용"** 토글이 필요하므로, 온보딩에서 2단계 시각 안내를 제공한다(토글이 꺼져 있어도 트레이 앱이 이를 감지해 즉시 화면 오버레이 모드로 자동 폴백하며, 배너로 1회 활성화 안내).
- **페이지 격리:**
  - Content Script는 브라우저의 **Isolated World**에서 실행되고, 모든 하이라이트·핀·팝오버는 **`attachShadow({ mode: 'closed' })`** 내부에 마운트된다. 검토 대상 HTML의 CSS·JS와 충돌하거나, 악성 HTML 스크립트가 확장·로컬 브리지에 접근할 수 없다.
- **Native Messaging 보안 브리지:**
  - 데스크톱 앱 설치/최초 실행 시 OS 표준 경로에 Native Messaging Host 매니페스트(macOS: `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/`, Windows: `HKCU\Software\Google\Chrome\NativeMessagingHosts\`)를 자동 등록한다.
  - 매니페스트의 `allowed_origins`에 공식 확장 ID만 명시하여, 다른 확장이나 웹페이지가 로컬 브리지에 접속하는 것을 OS·브라우저 수준에서 차단한다.
  - Native Host 프로세스(`hrb-native-host`)는 경량 중계 바이너리로 동작해 실행 중인 Electron 트레이 앱과 OS 로컬 IPC(macOS Unix Domain Socket `0600` 권한 / Windows Named Pipe 현재 사용자 ACL)로 연결한다.

### 3.3 로컬 HTML 검토 창
- **분리:** 도구 모음은 앱 화면, 문서는 별도 `WebContentsView`에서 실행한다. 문서 영역은 `sandbox`, `contextIsolation`, 전용 저장소 파티션을 쓰며, 페이지 스크립트에는 앱 API를 노출하지 않는다. 선택 도구와 핀은 Isolated World의 Closed Shadow DOM에 그린다.
- **IPC 확인:** `viewer:*` 채널은 문서 영역의 메인 프레임에서 온 요청만 처리한다.
- **이동과 권한:** 로컬 HTML 링크는 검토 창에서, 웹 링크는 사용자가 조작한 직후에만 기본 브라우저에서 연다. 새 창, 카메라, 위치 등은 거부하고 클립보드 쓰기만 허용한다.
- **캡처:** 문서 영역만 `capturePage()`로 저장하므로 화면 녹화 권한이 필요하지 않다.
- **외부 요청:** 문서가 참조하는 외부 스크립트와 이미지는 브라우저와 같이 불러온다. 앱이 문서나 코멘트를 전송하지는 않는다.

---

## 4. OS 권한, 단축키 및 프라이버시 정책

| 항목 | macOS | Windows |
| --- | --- | --- |
| **화면 캡처 권한** | 최초 1회 **화면 녹화(Screen Recording)** 권한 필요 (`systemPreferences.getMediaAccessStatus('screen')` 체크 + 시스템 설정 바로가기 제공). ※ 개발 중에는 패키징된 앱으로 실제 권한 프롬프트 검증 필수 | 별도 OS 화면 녹화 권한 불필요 |
| **단일 인스턴스 & 트레이** | `Tray` (Template Icon), Dock 아이콘 숨김 옵션(`app.dock.hide()`)으로 완벽한 Filee 감각 | `app.requestSingleInstanceLock()`, 시스템 트레이 상주 |
| **전역 단축키** | 기본 `CommandOrControl+Shift+A`. `globalShortcut.register()` 실패 시 즉시 대체 조합 제안, 성공해도 타 앱 충돌 미감지 한계 안내 | 동일 |
| **로컬 파일 경로 처리** | UTF-8 NFD↔NFC 정규화, 한글·공백 `file://` URL 디코딩 처리 | UTF-8 경로 정규화, 드라이브 문자 대소문자 정규화, 백슬래시 처리 |

### 프라이버시 절대 원칙
1. **네트워크 전송 0:** 캡처, 로컬 OCR, SQLite 저장, 묶음 생성 전 과정이 오프라인 로컬에서 실행된다. 텔레메트리·자동 업로드 없음.
2. **명시적 실행 전 미리보기:** 클립보드 복사 외의 묶음 내보내기·AI 에이전트 전송은 반드시 포함 코멘트·이미지·경로 마스킹 여부를 미리 보여준 뒤 사용자 클릭으로만 실행한다.
3. **절대 경로 항상 제외:** `file:///Users/...`, `C:\Users\...` 등 로컬 절대 경로는 내보내기 산출물(`review.md`, `review.json`)에서 자동 제거·치환한다.

---

## 5. 단계별 AI 에이전트 연동 아키텍처

[README.md](../README.md) 원칙: *"복사·파일 내보내기부터 → Orca와 로컬 MCP 연결 → 공식 SDK/CLI/API 범위 확장. 화면 자동 입력은 기본 방식으로 쓰지 않습니다."*

```mermaid
flowchart LR
    Hub["트레이 허브 (SQLite + Captures)"] --> S1["Stage 1 (MVP)\nMarkdown 복사 +\n검토 묶음 (폴더)"]
    Hub --> S2A["Stage 2a\nOrca 에이전트 전송\n(orca CLI)"]
    Hub --> S2B["Stage 2b\n로컬 MCP 서버\n(html-review-bridge-mcp)"]
    Hub --> S3["Stage 3\nCodex CLI / Antigravity 등\n공식 SDK·CLI 어댑터"]

    S1 --> AnyAI["모든 AI 에이전트 · 웹 채팅"]
    S2A --> Orca["실행 중인 Orca 에이전트"]
    S2B --> MCPAgents["MCP 지원 에이전트\n(Claude Code · Codex · Antigravity)"]
```

### Stage 1 (MVP): 범용 복사 및 검토 묶음
- Claude Code, GPT/Codex, Antigravity, Grok Build, 웹 채팅 등 어떤 클라이언트에든 즉시 붙여 넣거나 첨부.

### Stage 2a: Orca 에이전트 전송
- 실행 중인 Orca 채팅과 터미널 에이전트 목록에서 대상을 선택해 검토 묶음 경로를 전달한다.
- 전송 전 포함 내용을 미리 보여주고, 실패하면 묶음 폴더 경로를 클립보드에 복사한다.

### Stage 2b: 로컬 MCP 서버 (`html-review-bridge-mcp`)
사용자가 설정에서 명시적으로 켠 경우에만 동작하는 로컬 전용(stdio) MCP 서버:
- `list_review_sessions`: 활성 검토 세션·연결 파일·미해결 코멘트 수 조회
- `get_review_comments`: `open` / `needs_reconfirm` 코멘트(DOM 앵커·OCR 텍스트·캡처 경로 포함) 조회
- `get_comment_capture`: 특정 코멘트의 문맥 PNG 이미지 반환
- `resolve_comment`: 에이전트가 수정 완료 후 메모와 함께 `resolved` 처리

### Stage 3: 멀티 에이전트 확장 & 인앱 질의
- 공식 CLI/SDK 기반 어댑터 추가 (`CodexAdapter`: `codex exec resume --json`, `AntigravityAdapter` 등).
- 기존 세션을 이어갈 수 없으면 **"새 대화"** 를 명시하고, 화면 자동 입력(키스트로크 매크로)은 채택하지 않는다.
