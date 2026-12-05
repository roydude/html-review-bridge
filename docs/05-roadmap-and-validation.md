# 05. 구현 로드맵, 첫 실험(PoC) 및 검증 계획 (방향 B)

## 1. 첫 작업 (Milestone 0): 가짜 데이터 픽스처 + 2-Tier 핵심 PoC

본격적인 UI 개발 전에 방향 B의 핵심 기술 리스크 3가지(**① 다중 모니터·HiDPI 투명 오버레이 캡처+OCR**, **② Chrome MV3 `file://` DOM 인스펙터 + Native Messaging 브리지**, **③ 통합 Markdown+PNG 묶음 출력**)를 최소 수직 슬라이스로 검증한다.

### 1.1 테스트용 한국어 HTML 픽스처 2종 (100% 가짜 데이터)
> **필수 원칙:** 실제 채용 자료나 사내 문서는 저장소에 절대 넣지 않는다. 모든 텍스트·수치·이미지는 가상 데이터로 구성한다.

| 픽스처 | 경로 예시 (한글·공백 포함) | 검증 요소 |
| --- | --- | --- |
| **보고서형 HTML** | `fixtures/보고서 샘플/2026 상반기 가상 운영 보고서.html` | - 상대 경로 CSS(`./assets/report.css`) 및 로컬 이미지(`./assets/sample-banner.svg`)<br>- **동일 문구 반복** (`"전년 대비 +12%"`, `"세부 보기"`)을 3개 이상 다른 `<section>`에 배치<br>- KPI 카드, HTML `<table>`, `<canvas>` 막대 차트, `<svg>` 도넛 차트<br>- 세로 스크롤 및 앵커 해시(`#section-summary`, `#section-funnel`) |
| **슬라이드형 HTML** | `fixtures/슬라이드 샘플/가상 프로젝트 제안 발표.html` | - 5장 풀스크린 슬라이드(`data-slide="1"` ~ `"5"`, `#slide-1` 해시 연동)<br>- `ArrowLeft`/`ArrowRight` 키보드 전환 + 탭/아코디언 인터랙션<br>- 발표용 16:9 레이아웃, 카드 겹침 테스트 영역 |

### 1.2 Milestone 0 PoC 완료 조건
- [ ] **화면 오버레이 PoC:** 기존 브라우저(Chrome/Safari/Edge)에 픽스처 2종을 띄운 상태에서, 트레이 앱 단축키로 투명 오버레이를 호출해 영역 3건을 드래그·캡처하고, macOS Retina(2x) 및 Windows 125%/150% 배율에서 캡처 오차 없이 `review.md` + `PNG` 묶음이 생성된다.
- [ ] **로컬 OCR PoC:** 한국어 보고서 카드 영역에서 macOS Vision / Windows.Media.Ocr로 오프라인 텍스트 추출이 300ms 내외로 동작함을 확인한다.
- [ ] **DOM 부스터 PoC:** Chrome MV3 확장(`파일 URL 액세스 허용` ON)에서 Closed Shadow DOM으로 요소 클릭·영역 드래그를 수집하고, Native Messaging 파이프로 트레이 앱에 전달해 동일 `review.md`/`review.json` 묶음에 저장한다.

---

## 2. 단계별 구현 로드맵

```mermaid
flowchart LR
    M0["M0: 픽스처 & 2-Tier PoC\n(오버레이·OCR·MV3 브리지)"] --> M1["M1: Ambient 화면 오버레이 MVP\n(확장 없이 100% 동작)"]
    M1 --> M2["M2: 선택 DOM 부스터 & 재매칭\n(Chrome/Edge MV3 + 라운드트립)"]
    M2 --> M3["M3: OS 통합·온보딩·패키징\n(MVP 릴리즈)"]
    M3 --> M4["M4: AI 브리지 1단계\n(Claude Code · 로컬 MCP)"]
    M4 --> M5["M5: 멀티 에이전트 & 편의 확장\n(Codex · Antigravity · Firefox)"]
```

### Milestone 1: Ambient 화면 오버레이 MVP (확장 없이 단독 완성)
- Electron 트레이 상주 앱 + 전역 단축키(등록 실패 복구 안내) + 활성 디스플레이 투명 스냅샷 오버레이(`setContentProtection(true)`).
- 영역 드래그·클릭 핀 + 커서 옆 빠른 코멘트 팝오버 + 연속 코멘트(`Shift+Enter`) / 즉시 복귀(`⌘/Ctrl+Enter`).
- OS 내장 로컬 오프라인 OCR 연동 (macOS Vision / Windows.Media.Ocr).
- 화면 모서리 **플로팅 칩(파일 드롭 연결 지원)** + **미니 검토 드로어** + SQLite(`userData`) 영속 저장.
- 단일 복사, 전체 복사(Markdown), 검토 묶음 내보내기(폴더/ZIP) + 프라이버시 미리보기 모달 + 절대 경로 새니타이저.

### Milestone 2: 선택 Chrome/Edge DOM 부스터 & 라운드트립 재매칭
- Chrome/Edge MV3 초경량 확장 + Closed Shadow DOM 인스펙터 + Native Messaging Host(`hrb-native-host`) 연동.
- 단일 단축키 자동 분기 로직(확장 활성 탭 → DOM 부스트 모드 / 그 외 → 화면 오버레이 모드).
- 4계층 DOM 앵커 + 섹션/슬라이드 컨텍스트 + 스크롤/슬라이드 키 유지 + `Alt`/`Option` 임시 패스스루 + `[`/`]` 깊이 탐색.
- `chokidar` 파일 변경 감지 + 보수적 재매칭 알고리즘(`needs_reconfirm` 강제, 기존 캡처 표시 + 위치 재지정 UX).

### Milestone 3: OS 패키징, 권한 온보딩 & MVP 릴리즈
- 1화면 웰컴 온보딩(단축키 설정, macOS 화면 녹화 권한 원클릭 안내, 선택 DOM 부스터 설치 + `파일 URL 액세스 허용` 시각 가이드).
- `electron-builder` 설치 패키지에 Native Messaging Host 매니페스트 자동 등록 통합 (macOS `.dmg`/`.app`, Windows NSIS).
- macOS·Windows 실기기 다중 모니터/HiDPI 테스트 및 MVP 수용 기준 전수 검증.

### Milestone 4: AI 브리지 1단계 (Claude Code + 로컬 MCP)
- 검토 세션 ↔ 프로젝트 경로·Claude Code 세션 ID 명시적 연결 UI + `claude -p --resume <session-id>` 공식 연동.
- 에이전트 생성 시 자동 등록용 경량 CLI/Hook(`hrb register`).
- 옵트인 로컬 MCP 서버(`html-review-bridge-mcp`: 세션/코멘트/캡처 조회 및 `resolve_comment`).

### Milestone 5: 멀티 에이전트 & 편의 확장
- 공식 CLI/SDK 어댑터 확장 (`Codex CLI`, `Antigravity` 등) + 선택 요소 즉시 질의 팝업(새 대화 명시, 실패 시 복사/묶음 폴백).
- Filee식 파일 드롭 트리거(HTML 파일을 칩/트레이에 드롭하면 기본 브라우저로 열면서 세션 즉시 시작).
- Firefox 확장 포팅 검토.

---

## 3. 테스트 및 검증 전략

### 3.1 자동화 테스트
| 계층 | 도구 | 핵심 검증 항목 |
| --- | --- | --- |
| **단위 테스트 (`packages/core`)** | Vitest | - 4계층 DOM 앵커 생성·안정 ID 필터링<br>- 보수적 재매칭: 중복 문구 disambiguation, 점수 < 75 / 격차 < 20 시 `needs_reconfirm` 강제<br>- 경로 새니타이저(`file:///Users/...`, `C:\Users\...` 절대 경로 누출 0건)<br>- DOM + 화면 캡처 혼재 `review.md` / `review.json` 직렬화 |
| **보안·브리지 통합 테스트** | Vitest | - Native Messaging Host의 허용되지 않은 Origin/확장 ID 거부 확인<br>- 확장 Content Script Closed Shadow DOM 격리(페이지 JS에서 접근 불가)<br>- 한글·공백 `file://` 경로 정규화 및 `chokidar` 변경 감지 |
| **E2E 테스트** | Playwright (Electron + Chromium Extension) | - 화면 오버레이 코멘트 3건 작성 → 재시작 복원 → 내보내기<br>- DOM 부스터로 동일 문구 반복 섹션 2곳 선택 → 구분 확인 → HTML 수정 후 `needs_reconfirm` 전환 확인<br>- 전 과정에서 원본 HTML SHA-256 무변경 확인 |

### 3.2 블라인드 식별성 테스트 (MVP 필수 정성 검증)
1. **테스트 A (화면 오버레이 단독 — 확장 없음):** 비개발자 시나리오로 Chrome/Safari에서 픽스처 2종에 영역 코멘트 3건 이상 작성 후 묶음 내보내기 → 화면을 보지 않은 리뷰어/AI가 캡처+OCR+코멘트만으로 수정 위치를 정확히 식별하는지 검증.
2. **테스트 B (DOM 부스터 ON — 동일 문구 반복 문서):** 보고서형·슬라이드형 픽스처에서 중복 문구 포함 5건 작성 후 묶음 내보내기 → 5건 모두 섹션·요소 혼동 없이 식별·수정되는지 검증.

---

## 4. 주요 리스크 및 완화 전략

| 리스크 | 영향 | 완화 전략 |
| --- | --- | --- |
| **macOS 화면 녹화 권한 거부 또는 미설정** | 화면 오버레이 캡처가 빈 화면/배경화면만 찍힘 | 온보딩 및 단축키 호출 시 권한 상태를 선제 확인하고, 1클릭 시스템 설정 이동 + 권한 허용 전에는 명확한 안내 표시 |
| **다중 모니터·혼재 DPI(Retina 2x + 1x, Windows 125%/150%) 좌표 어긋남** | 오버레이 선택 박스와 실제 크롭 영역이 빗나감 | 단일 거대 창 대신 **활성 디스플레이별 오버레이 창** 사용 + M0 PoC에서 DPI 매트릭스 실측 검증 |
| **Chrome/Edge `file://` 확장 권한 미허용** | 로컬 HTML에서 DOM 부스트 모드가 자동 작동하지 않음 | 트레이 앱이 `file://` 미허용 상태를 감지하면 즉시 **화면 오버레이 모드로 무중단 폴백**하고, 비침습 배너로 "파일 URL 액세스 허용" 1회 설정을 안내 |
| **확장 미설치 상태에서 파일 연결 번거로움** | AI에게 어느 파일인지 수동으로 적어야 함 | 플로팅 칩에 `.html` 파일 드롭(1초 연결) + 최근 연결 파일 1클릭 선택 제공; 연결 없이도 이미지+OCR 묶음으로 즉시 전달 가능 |
| **OS 전역 단축키 타 앱 충돌** | 다른 앱 단축키와 겹쳐 오동작 | 등록 실패 즉시 감지·대체 키 제안 + 설정에서 언제든 변경 가능 + 성공 시에도 충돌 가능성 투명 안내 |
| **Native Messaging 설치 경로 오류 / 스토어 심사** | 확장과 트레이 앱 연결 실패 | OS별 설치 프로그램에 매니페스트 자동 등록 + 앱 설정 화면에 `브리지 상태 진단(연결됨/재등록 버튼)` 제공 |
