import type { AppLanguage, CommentTag } from '@html-review-bridge/core';

export interface RendererCopy {
  tags: Record<CommentTag, string>;
  permission: {
    granted: string;
    denied: string;
    notDetermined: string;
    unknown: string;
  };
  overlay: {
    snapshotAlt: string;
    modeBadge: string;
    guide: string;
    grantPermissionBtn: string;
    areaCommentBadge: string;
    ocrHint: string;
    placeholder: string;
    cancel: string;
    saveAndContinue: string;
    saving: string;
    save: string;
  };
  hub: {
    title: string;
    domConnectedBadge: string;
    settingsTooltip: string;
    lightModeTooltip: string;
    darkModeTooltip: string;
    themeToggleAria: string;
    collapseDrawerTooltip: string;
    collapseDrawerAria: string;
    noLinkedFile: string;
    linkFileTooltip: string;
    linkFileBtn: string;
    filters: {
      all: string;
      open: string;
      needs_reconfirm: string;
      resolved: string;
    };
    addNoteTooltip: string;
    addNoteAria: string;
    resolveAllTooltip: string;
    resolveAllFlash: (count: number) => string;
    newSessionTooltip: string;
    newSessionAria: string;
    newSessionFlash: string;
    tabs: {
      orca: string;
      claude: string;
      bundle: string;
    };
    excludeAbsPaths: string;
    autoResolveOnSend: string;
    exportRootLabel: string;
    back: string;
    copyAllBtn: string;
    copyAllFlash: string;
    saveFolderBtn: string;
    saveFolderFlash: string;
    zipBtn: string;
    zipFlash: string;
    orcaSelectLabel: string;
    refresh: string;
    orcaUnavailable: string;
    orcaEmpty: string;
    orcaKindChat: string;
    orcaKindTerminal: string;
    sendToOrcaTooltip: string;
    claudeProjectPlaceholder: string;
    pickFolderBtn: string;
    claudeSessionPlaceholder: string;
    claudeResumeBadge: string;
    claudeNewBadge: string;
    sendToClaudeTooltip: string;
    inlineNotePlaceholder: string;
    inlineNoteAddedFlash: string;
    cancel: string;
    add: string;
    emptyState: (shortcutLabel: string) => string;
    sourceScreenCapture: string;
    sourceDocument: string;
    statusNeedsReconfirm: string;
    statusResolved: string;
    statusOpen: string;
    localOcrPrefix: string;
    copyTooltip: string;
    copySingleWithImageFlash: (num: number) => string;
    copySingleTextFlash: (num: number) => string;
    copyImageTooltip: string;
    copyImageOkFlash: (num: number) => string;
    copyImageMissingFlash: string;
    reopenTooltip: string;
    resolveTooltip: string;
    deleteTooltip: string;
    deliverBtn: string;
    deliverTooltip: string;
    pillDragTitle: string;
    pillCaptureTooltip: string;
    pillListTooltip: string;
    pillListAria: (count: number) => string;
    pillMinimizeTooltip: string;
  };
  settings: {
    intro: string;
    languageTitle: string;
    languageDesc: string;
    shortcutTitle: string;
    shortcutRegistered: string;
    shortcutFailed: string;
    shortcutStatusPrefix: string;
    shortcutBoxTitle: string;
    shortcutRecording: string;
    applyBtn: string;
    permissionTitle: string;
    permissionStatusPrefix: string;
    openSystemSettingsBtn: string;
    extensionTitle: string;
    extensionDesc: string;
    extensionConnectedBadge: string;
    extensionOpenedBtn: string;
    extensionOpenBtn: string;
    mcpTitle: string;
    mcpDesc: string;
    mcpCopiedBtn: string;
    mcpCopyBtn: string;
    exportRootTitle: string;
    exportRootDefault: string;
    pickExportRootBtn: string;
    autoCleanupLabel: string;
    cleanupNowBtn: (count: number) => string;
    doneBtn: string;
  };
}

export const COPY: Record<AppLanguage, RendererCopy> = {
  en: {
    tags: {
      copy: 'Copy',
      layout: 'Layout',
      data: 'Data',
      question: 'Question'
    },
    permission: {
      granted: 'Granted',
      denied: 'Denied',
      notDetermined: 'Not set',
      unknown: 'Checking'
    },
    overlay: {
      snapshotAlt: 'Screen snapshot',
      modeBadge: 'Screen Capture',
      guide: 'Drag an area or click to leave a comment (Esc to cancel)',
      grantPermissionBtn: 'Allow Screen Recording',
      areaCommentBadge: 'Area Comment',
      ocrHint: 'Local OCR runs on save',
      placeholder: 'Describe what should change...',
      cancel: 'Cancel',
      saveAndContinue: 'Save & Next',
      saving: 'Saving...',
      save: 'Save'
    },
    hub: {
      title: 'Review Comments',
      domConnectedBadge: 'DOM Linked',
      settingsTooltip: 'Settings',
      lightModeTooltip: 'Light Mode',
      darkModeTooltip: 'Dark Mode',
      themeToggleAria: 'Toggle theme',
      collapseDrawerTooltip: 'Collapse list',
      collapseDrawerAria: 'Collapse comment list',
      noLinkedFile: 'No HTML file linked',
      linkFileTooltip: 'Link a local HTML file to record its relative path on export and watch for file changes',
      linkFileBtn: 'Link File',
      filters: {
        all: 'All',
        open: 'Open',
        needs_reconfirm: 'Reconfirm',
        resolved: 'Resolved'
      },
      addNoteTooltip: 'Add Note',
      addNoteAria: 'Add text note without capture',
      resolveAllTooltip: 'Resolve All',
      resolveAllFlash: (count) => `Marked ${count} ${count === 1 ? 'comment' : 'comments'} as resolved`,
      newSessionTooltip: 'New Session',
      newSessionAria: 'Start new review session',
      newSessionFlash: 'Started a new review session',
      tabs: {
        orca: 'Orca',
        claude: 'Claude Code',
        bundle: 'Copy & Save'
      },
      excludeAbsPaths: 'Exclude absolute paths (keep filename & relative path only)',
      autoResolveOnSend: 'Auto-resolve included comments after delivery',
      exportRootLabel: 'Export folder',
      back: 'Back',
      copyAllBtn: 'Copy All',
      copyAllFlash: 'Copied Markdown + screenshot folder path',
      saveFolderBtn: 'Save Folder',
      saveFolderFlash: 'Saved bundle folder and copied its path',
      zipBtn: 'ZIP',
      zipFlash: 'Saved ZIP bundle',
      orcaSelectLabel: 'Select an Orca agent',
      refresh: 'Refresh',
      orcaUnavailable: 'Could not reach Orca CLI. Save a bundle folder and paste its path instead.',
      orcaEmpty: 'No active Orca sessions found.',
      orcaKindChat: 'Chat',
      orcaKindTerminal: 'Terminal',
      sendToOrcaTooltip: 'Send to Orca',
      claudeProjectPlaceholder: 'Project folder path',
      pickFolderBtn: 'Browse',
      claudeSessionPlaceholder: 'Claude Code session ID (leave empty for new chat)',
      claudeResumeBadge: 'Resume',
      claudeNewBadge: 'New Chat',
      sendToClaudeTooltip: 'Send to Claude Code',
      inlineNotePlaceholder: 'Write a quick comment without capturing the screen...',
      inlineNoteAddedFlash: 'Added text comment',
      cancel: 'Cancel',
      add: 'Add',
      emptyState: (shortcutLabel) => `No comments yet. Press ${shortcutLabel} to leave your first comment.`,
      sourceScreenCapture: 'Screen Capture',
      sourceDocument: 'Document',
      statusNeedsReconfirm: 'Reconfirm',
      statusResolved: 'Resolved',
      statusOpen: 'Open',
      localOcrPrefix: 'Local OCR',
      copyTooltip: 'Copy',
      copySingleWithImageFlash: (num) => `Copied #${num} with screenshot path`,
      copySingleTextFlash: (num) => `Copied #${num} text`,
      copyImageTooltip: 'Copy Image',
      copyImageOkFlash: (num) => `Copied #${num} screenshot image`,
      copyImageMissingFlash: 'Screenshot file not found',
      reopenTooltip: 'Reopen',
      resolveTooltip: 'Resolve',
      deleteTooltip: 'Delete',
      deliverBtn: 'Send',
      deliverTooltip: 'Send comments directly to Orca or Claude Code, or copy and save a review bundle.',
      pillDragTitle: 'Drag to move the floating bar',
      pillCaptureTooltip: 'Capture Comment',
      pillListTooltip: 'Comments',
      pillListAria: (count) => `Comments (${count} open)`,
      pillMinimizeTooltip: 'Minimize'
    },
    settings: {
      intro: 'No need to change your default browser or open a separate HTML viewer. Review pages in Chrome, Safari, or Edge and press your shortcut to leave comments.',
      languageTitle: 'Language',
      languageDesc: 'Applies to the app UI, menu bar, and exported Markdown.',
      shortcutTitle: '1. Comment Shortcut',
      shortcutStatusPrefix: 'Status',
      shortcutRegistered: 'Registered',
      shortcutFailed: 'Failed to register — choose another combination',
      shortcutBoxTitle: 'Click, then press your preferred shortcut combination',
      shortcutRecording: 'Press shortcut keys...',
      applyBtn: 'Apply',
      permissionTitle: '2. Screen Recording Permission (One-time)',
      permissionStatusPrefix: 'Current status',
      openSystemSettingsBtn: 'Open System Settings',
      extensionTitle: '3. Browser Precision Picker (Chrome · Edge)',
      extensionDesc: 'Screen capture works out of the box. Load the optional Chrome/Edge extension to lock comments onto exact DOM elements and selectors.',
      extensionConnectedBadge: 'Connected',
      extensionOpenedBtn: 'Folder Opened (Path Copied)',
      extensionOpenBtn: 'Open Extension Folder',
      mcpTitle: '4. Local MCP Server (stdio, Optional)',
      mcpDesc: 'Connects over local stdio with no open ports. Lets Antigravity, Claude Code, and Codex read comments, screenshots, and mark items resolved.',
      mcpCopiedBtn: 'Copied MCP JSON',
      mcpCopyBtn: 'Copy MCP Config',
      exportRootTitle: '5. Screenshot & Export Root Folder',
      exportRootDefault: 'Default app storage folder',
      pickExportRootBtn: 'Choose Folder',
      autoCleanupLabel: 'Auto-delete timestamped export folders once resolved',
      cleanupNowBtn: (count) => `Clean Up Now (${count})`,
      doneBtn: 'Done'
    }
  },
  ko: {
    tags: {
      copy: '문구',
      layout: '레이아웃',
      data: '데이터',
      question: '질문'
    },
    permission: {
      granted: '허용',
      denied: '거부',
      notDetermined: '미설정',
      unknown: '확인 중'
    },
    overlay: {
      snapshotAlt: '화면 스냅샷',
      modeBadge: '화면 캡처 모드',
      guide: '영역을 드래그하거나 클릭해 코멘트를 남기세요 (Esc 종료)',
      grantPermissionBtn: '화면 녹화 권한 허용',
      areaCommentBadge: '영역 코멘트',
      ocrHint: '저장 시 로컬 OCR 자동 추출',
      placeholder: '수정할 내용을 입력해 주세요...',
      cancel: '취소',
      saveAndContinue: '저장 후 계속',
      saving: '저장 중...',
      save: '저장'
    },
    hub: {
      title: '검토 코멘트',
      domConnectedBadge: 'DOM 연결됨',
      settingsTooltip: '설정',
      lightModeTooltip: '라이트 모드',
      darkModeTooltip: '다크 모드',
      themeToggleAria: '테마 전환',
      collapseDrawerTooltip: '목록 접기',
      collapseDrawerAria: '코멘트 목록 접기',
      noLinkedFile: '연결된 HTML 파일 없음',
      linkFileTooltip: '검토 중인 로컬 HTML 파일을 연결하면 내보낼 때 파일 경로가 함께 기록되고 변경 감지가 활성화됩니다',
      linkFileBtn: '파일 연결',
      filters: {
        all: '전체',
        open: '열림',
        needs_reconfirm: '재확인',
        resolved: '해결'
      },
      addNoteTooltip: '메모 추가',
      addNoteAria: '캡처 없이 메모 추가',
      resolveAllTooltip: '모두 해결',
      resolveAllFlash: (count) => `${count}건을 일괄 해결 처리했습니다`,
      newSessionTooltip: '새 검토',
      newSessionAria: '새 검토 시작',
      newSessionFlash: '새 검토 세션을 시작했습니다',
      tabs: {
        orca: 'Orca 전송',
        claude: 'Claude Code',
        bundle: '복사 · 저장'
      },
      excludeAbsPaths: '절대 경로 제외 (파일명·상대 경로만 포함)',
      autoResolveOnSend: '전달 완료 시 포함된 코멘트 자동 해결 처리',
      exportRootLabel: '저장 루트',
      back: '뒤로',
      copyAllBtn: '전체 복사',
      copyAllFlash: 'Markdown + 캡처 폴더 경로 복사 완료',
      saveFolderBtn: '폴더 저장',
      saveFolderFlash: '시점별 폴더 저장 및 경로 복사 완료',
      zipBtn: 'ZIP',
      zipFlash: 'ZIP 묶음 저장 완료',
      orcaSelectLabel: '전송할 Orca 에이전트 선택',
      refresh: '새로고침',
      orcaUnavailable: '실행 중인 Orca CLI에 연결하지 못했습니다. 폴더 저장 후 경로를 붙여 넣어 전달해 주세요.',
      orcaEmpty: '감지된 Orca 세션이 없습니다.',
      orcaKindChat: '채팅',
      orcaKindTerminal: '터미널',
      sendToOrcaTooltip: 'Orca로 보내기',
      claudeProjectPlaceholder: '프로젝트 폴더 경로',
      pickFolderBtn: '폴더 선택',
      claudeSessionPlaceholder: 'Claude Code 세션 ID (비워두면 새 대화)',
      claudeResumeBadge: '세션 재개',
      claudeNewBadge: '새 대화',
      sendToClaudeTooltip: 'Claude Code로 보내기',
      inlineNotePlaceholder: '캡처 없이 남길 코멘트를 입력해 주세요...',
      inlineNoteAddedFlash: '텍스트 코멘트를 추가했습니다',
      cancel: '취소',
      add: '추가',
      emptyState: (shortcutLabel) => `코멘트가 없습니다. 단축키(${shortcutLabel})로 코멘트를 남겨보세요.`,
      sourceScreenCapture: '화면 캡처',
      sourceDocument: '문서',
      statusNeedsReconfirm: '재확인 필요',
      statusResolved: '해결됨',
      statusOpen: '열림',
      localOcrPrefix: '로컬 OCR',
      copyTooltip: '복사',
      copySingleWithImageFlash: (num) => `#${num} 텍스트+사진 경로 복사 완료`,
      copySingleTextFlash: (num) => `#${num} 텍스트 복사 완료`,
      copyImageTooltip: '이미지 복사',
      copyImageOkFlash: (num) => `#${num} 캡처 이미지 복사 완료`,
      copyImageMissingFlash: '캡처 이미지를 찾을 수 없습니다',
      reopenTooltip: '다시 열기',
      resolveTooltip: '해결',
      deleteTooltip: '삭제',
      deliverBtn: '전달하기',
      deliverTooltip: 'Orca, Claude에게 코멘트를 바로 전달하거나, 내용을 복사/저장해서 직접 전달할 수도 있어요.',
      pillDragTitle: '드래그해서 위치를 이동할 수 있습니다',
      pillCaptureTooltip: '화면 코멘트',
      pillListTooltip: '코멘트 목록',
      pillListAria: (count) => `코멘트 목록 (${count}건)`,
      pillMinimizeTooltip: '최소화'
    },
    settings: {
      intro: 'HTML 기본 실행 앱을 바꿀 필요가 없습니다. 평소 쓰던 브라우저에서 문서를 보다가 단축키로 바로 코멘트를 남기세요.',
      languageTitle: '언어 / Language',
      languageDesc: '앱 화면, 상단 메뉴 바, 내보내기 Markdown 언어를 변경합니다.',
      shortcutTitle: '1. 코멘트 호출 단축키',
      shortcutStatusPrefix: '상태',
      shortcutRegistered: '등록됨',
      shortcutFailed: '등록 실패 — 다른 조합을 지정하세요',
      shortcutBoxTitle: '클릭한 뒤 원하는 단축키 조합을 누르세요',
      shortcutRecording: '원하는 키 조합을 누르세요...',
      applyBtn: '적용',
      permissionTitle: '2. 화면 캡처 권한 (최초 1회)',
      permissionStatusPrefix: '현재 상태',
      openSystemSettingsBtn: '시스템 설정 열기',
      extensionTitle: '3. 브라우저 정밀 선택 연결 (Chrome · Edge)',
      extensionDesc: '지금처럼 화면 캡처만 써도 충분해요. Chrome/Edge에서 버튼·문구 위치까지 정밀하게 잡으려면 확장 프로그램을 불러와 연결할 수 있어요.',
      extensionConnectedBadge: '연결됨',
      extensionOpenedBtn: '폴더 열림 (경로 복사됨)',
      extensionOpenBtn: '확장 폴더 열기',
      mcpTitle: '4. 로컬 MCP 연결 (stdio · 선택)',
      mcpDesc: '외부 포트 없이 로컬 파이프로 연결됩니다. Antigravity·Claude Code·Codex에서 코멘트와 캡처를 바로 조회합니다.',
      mcpCopiedBtn: '설정 JSON 복사됨',
      mcpCopyBtn: 'MCP 설정 복사',
      exportRootTitle: '5. 스크린샷·내보내기 루트 폴더',
      exportRootDefault: '기본 앱 저장 경로',
      pickExportRootBtn: '폴더 지정',
      autoCleanupLabel: '활용 완료(해결) 시 생성된 시점별 폴더 자동 삭제',
      cleanupNowBtn: (count) => `보관 폴더 정리 (${count})`,
      doneBtn: '완료'
    }
  }
};

export function getCopy(lang?: AppLanguage): RendererCopy {
  return COPY[lang === 'ko' ? 'ko' : 'en'];
}
