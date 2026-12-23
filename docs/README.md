# HTML Review Bridge — 상세 기획 문서 (방향 B: Ambient-First + DOM 부스터)

> **평소 쓰던 브라우저에서 HTML을 보다가 단축키 한 번으로 코멘트를 남기고, 정확한 위치·캡처와 함께 AI 에이전트에 한 번에 전달하는 macOS·Windows 트레이 상주 브리지.**

이 디렉터리는 [README.md](../README.md)의 요구사항, 사용자 인터뷰, 그리고 **[Filee](https://github.com/KnifeLemon/Filee) 스타일의 "별도 실행 앱을 의식하지 않는 투명 유틸리티(Ambient Utility)"** 방향성을 반영해 구체화한 기획·설계 문서 모음입니다.

---

## 핵심 아키텍처 콘셉트: 2-Tier 하이브리드 (방향 B)

사용자는 **HTML 기본 열기 앱을 바꾸지 않습니다.** 원래 쓰던 브라우저(Chrome, Edge, Safari, Arc 등)에서 문서를 보다가 전역 단축키 한 번으로 즉시 호출합니다. 로컬 HTML 파일은 원할 때 앱의 **검토 창**에서 열어, 확장 설치나 화면 녹화 권한 없이 요소를 직접 선택할 수 있습니다.

```text
[단축키 ⌘⇧A / Ctrl+Shift+A 호출]
        │
        ├─▶ (선택 확장 연결됨: Chrome/Edge 활성 탭)
        │      DOM 부스트 모드 (Precision Mode)
        │      · 브라우저 내부 Closed Shadow DOM 인스펙터 즉시 활성화
        │      · 요소 클릭(ID/CSS경로/주변텍스트/섹션) + 영역 드래그 + 스크롤 핀 + 자동 재매칭
        │
        └─▶ (확장 미설치 / Safari·PDF·타 앱 화면)
               화면 오버레이 모드 (Ambient Screen Mode — 기본, 확장 불필요)
               · OS 투명 오버레이가 화면 위에 0.1초 만에 표시
               · 영역 드래그/핀 코멘트 누적 + 문맥 캡처 + 로컬 OCR 텍스트 힌트
               · HTML뿐 아니라 웹페이지·PDF·발표 화면 어디서나 즉시 동작
```

두 모드 모두 동일한 **로컬 트레이 앱(백그라운드 허브)** 에 코멘트를 누적하고, 하나의 **플로팅 검토 패널**에서 **전체 복사(Markdown)** / **검토 묶음 내보내기(폴더)** / **(후속) AI 에이전트 연동**을 수행합니다.

---

## 문서 목차

| 문서 | 핵심 내용 |
| --- | --- |
| [01-prd.md](./01-prd.md) | 제품 배경, 2-Tier 가치 제안, 페르소나, 핵심 시나리오, MoSCoW 요구사항, MVP 수용 기준 |
| [02-ux-design.md](./02-ux-design.md) | Filee식 무존재감 호출 UX, 화면 오버레이 모드 vs DOM 부스트 모드 인터랙션, 플로팅 허브·라운드트립·권한 온보딩 |
| [03-data-and-anchoring.md](./03-data-and-anchoring.md) | `userData` 통합 저장 모델, 화면 캡처+OCR(Tier 1) 및 4계층 DOM 앵커링·재매칭(Tier 2), 내보내기(Markdown/JSON/PNG) 규격 |
| [04-architecture-and-security.md](./04-architecture-and-security.md) | Electron 트레이·다중모니터 오버레이, Chrome/Edge MV3 확장 + Native Messaging 보안 브리지, 프라이버시 정책, AI 연동(CLI·MCP) |
| [05-roadmap-and-validation.md](./05-roadmap-and-validation.md) | 첫 실험(한국어 가짜 데이터 픽스처 2종 + 오버레이·확장 PoC), 단계별 마일스톤, 테스트 전략, 리스크 완화 |

---

## 확정된 핵심 기획 결정 (Design Decisions)

| 항목 | 결정 사항 | 근거 |
| --- | --- | --- |
| **제품 형태 (방향 B)** | **트레이 상주 화면 오버레이(기본)** + **선택적 초경량 브라우저 확장(DOM 부스터)** | 사용자가 기본 HTML 실행 앱을 바꾸거나 별도 뷰어를 켤 필요가 없어 도입 마찰을 최소화하면서도, 필요 시 브라우저를 바꾸지 않고 DOM 정밀도까지 확보 |
| **타깃 사용자** | AI 파워유저(개발자) + 비개발자 협업자(HR·기획자 등) 모두 지원 | 비개발자는 트레이 앱 설치만으로 즉시 사용(화면 오버레이), 파워유저는 선택 확장 1회 추가로 DOM·재매칭·CLI/MCP까지 확장 |
| **대상 문서** | 로컬 단일/폴더형 HTML 최우선 + 화면 오버레이 모드에서는 `localhost`, 웹, PDF, 슬라이드까지 자연 확장 | 브라우저 습관을 그대로 유지하면서 검토 범위를 넓힘 |
| **주석 vs 탐색 공존** | DOM 부스트 모드에서 클릭 가로채기 + 스크롤/슬라이드 키 유지 + `Alt`/`Option` 홀드 임시 패스스루. 화면 오버레이 모드에서는 스냅샷 캡처 누적 후 즉시 브라우저로 복귀 | 탐색 흐름을 끊지 않고 여러 섹션·슬라이드를 오가며 코멘트를 한 번에 모음 |
| **저장 및 라운드트립** | 앱 내부 로컬 저장소(`userData`)에 통합 저장 + 파일 변경 감지 시 상태(`open`/`resolved`/`needs_reconfirm`/`dismissed`) 추적 | 원본 HTML과 폴더를 오염시키지 않으면서 AI 수정 후 반복 검토 지원 |
| **프라이버시·보안** | 100% 로컬 처리(캡처·OCR·저장·내보내기), 앱 자체 텔레메트리/자동 업로드 0건, 확장↔트레이 통신은 **Native Messaging** 우선(개방 포트 미사용) | 채용 자료 등 민감 문서 유출 위험 차단, 기존 브라우저 보안 모델 존중 |
| **AI 전달·연동 단계** | **MVP:** Markdown 복사 + 검토 묶음(폴더, 절대 경로 항상 제외) → **후속:** Orca 전송 + 로컬 MCP 서버 → 공식 SDK/CLI 확장 | 에이전트 종속성을 배제하고 점진적으로 자동화 |
| **HTML 검토 창** | **로컬 HTML 파일의 선택 경로로 제공** (2026-12-23 변경, 이전 결정: 전용 뷰어를 기본 경로에서 제거) | 실제 사용이 로컬 HTML 검토에 집중되어 있고, 확장은 설치와 연결 부담이 큼. 기본 앱 변경은 요구하지 않고 파일 끌어 놓기와 "다음으로 열기"로만 진입 |

---

## 참고한 외부 레퍼런스

- **투명 OS 유틸리티 UX:** [Filee](https://github.com/KnifeLemon/Filee) (트레이 상주, 수식키/제스처 즉시 호출, 100% 로컬 처리, 작업 후 무존재감 복귀)
- **시각 피드백 → AI 에이전트:** Agentation(마크다운 컴파일 + `agentation-mcp` 상태/resolve 워크플로우), React Grab(단축키 요소 즉시 복사), Stagewise
- **변경 내성 DOM 앵커링:** W3C Web Annotation Data Model (`CssSelector`, `TextQuoteSelector`) 및 Hypothesis 퍼지 재앵커링 전략
- **OS 오버레이 & 브라우저 브리지:** Electron 투명 다중모니터 오버레이(`setContentProtection(true)`, `desktopCapturer`, macOS Screen Recording 권한), Chrome Manifest V3(`file://` 허용 + `Native Messaging` + Closed Shadow DOM)
- **에이전트 세션 연동:** OpenAI Codex CLI (`codex exec resume --json`), Model Context Protocol (MCP)
