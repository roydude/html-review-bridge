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
    referenceAlt: string;
    modeBadge: string;
    guide: string;
    grantPermissionBtn: string;
    areaCommentBadge: string;
    addArea: string;
    addAreaGuide: string;
    removeArea: (number: number) => string;
    dragToMoveTooltip: string;
    ocrHint: string;
    placeholder: string;
    attachImageTooltip: string;
    pasteHint: string;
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
    dockToSideTooltip: string;
    undockToFloatTooltip: string;
    slideOpenTooltip: string;
    collapseDrawerTooltip: string;
    collapseDrawerAria: string;
    noLinkedFile: string;
    linkFileTooltip: string;
    linkFileBtn: string;
    filters: {
      all: string;
      open: string;
      sent: string;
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
    postSendLabel: string;
    postSendVerify: string;
    postSendVerifyTooltip: string;
    postSendResolve: string;
    postSendResolveTooltip: string;
    postSendKeep: string;
    postSendKeepTooltip: string;
    customNotePlaceholder: string;
    exportRootLabel: string;
    back: string;
    copyAllBtn: string;
    copyAllFlash: string;
    saveFolderBtn: string;
    saveFolderFlash: string;
    zipBtn: string;
    zipFlash: string;
    orcaSelectLabel: string;
    orcaAgentHintTooltip: string;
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
    attachImageTooltip: string;
    removeImageTooltip: string;
    cancel: string;
    add: string;
    save: string;
    emptyState: (shortcutLabel: string) => string;
    sourceScreenCapture: string;
    sourceDocument: string;
    statusNeedsReconfirm: string;
    statusSent: string;
    statusResolved: string;
    statusOpen: string;
    windowWidthTooltip: (w: number, h: number) => string;
    agentNotePrefix: string;
    localOcrPrefix: string;
    zoomCropHint: string;
    lightboxClose: string;
    lightboxVerify: string;
    editTooltip: string;
    commentUpdatedFlash: string;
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
    dockDragTooltip: string;
    pillCaptureTooltip: string;
    pillListTooltip: string;
    pillListAria: (count: number) => string;
    pillMinimizeTooltip: string;
  };
  settings: {
    intro: string;
    languageTitle: string;
    languageDesc: string;
    launchAtLoginTitle: string;
    launchAtLoginDesc: string;
    launchAtLoginBlockedHint: string;
    launchAtLoginUnsupportedHint: string;
    launchAtLoginOn: string;
    launchAtLoginOff: string;
    submitKeyTitle: string;
    submitKeyDesc: string;
    submitKeyEnter: string;
    submitKeyModEnter: string;
    shortcutTitle: string;
    shortcutRegistered: string;
    shortcutFailed: string;
    shortcutStatusPrefix: string;
    shortcutBoxTitle: string;
    shortcutRecording: string;
    applyBtn: string;
    permissionTitle: string;
    permissionStatusPrefix: string;
    permissionPostUpdateBadge: string;
    permissionPostUpdateHint: string;
    permissionGrantedHint: string;
    permissionStaleHint: string;
    permissionResetDoneHint: string;
    resetPermissionBtn: string;
    openSystemSettingsBtn: string;
    relaunchAppBtn: string;
    updateAvailableTitle: string;
    updateReleaseNotesLink: (version: string) => string;
    updateDownloadBtn: string;
    checkUpdatesBtn: string;
    checkingUpdatesBtn: string;
    upToDateLabel: string;
    updateCheckFailedLabel: string;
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
      referenceAlt: 'Reference image',
      modeBadge: 'Screen Capture',
      guide: 'Drag an area or click to leave a comment (Esc to cancel)',
      grantPermissionBtn: 'Allow Screen Recording',
      areaCommentBadge: 'Area Comment',
      addArea: '+ Add Area',
      addAreaGuide: 'Drag another area for this comment (Esc to go back)',
      removeArea: (number) => `Remove area ${number}`,
      dragToMoveTooltip: 'Drag to move popover',
      ocrHint: 'Local OCR runs in the background after saving',
      placeholder: 'Describe what should change... (Paste ⌘V / Ctrl+V to attach an image)',
      attachImageTooltip: 'Attach reference photo',
      pasteHint: 'Paste or upload reference image',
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
      dockToSideTooltip: 'Dock to right edge',
      undockToFloatTooltip: 'Switch to free floating',
      slideOpenTooltip: 'Open drawer',
      collapseDrawerTooltip: 'Collapse list',
      collapseDrawerAria: 'Collapse comment list',
      noLinkedFile: 'No HTML file linked',
      linkFileTooltip: 'Link a local HTML file to record its relative path on export and watch for file changes',
      linkFileBtn: 'Link File',
      filters: {
        all: 'All',
        open: 'Open',
        sent: 'Verify',
        resolved: 'Resolved'
      },
      addNoteTooltip: 'Add Comment',
      addNoteAria: 'Add text comment without capture',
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
      excludeAbsPaths: 'Exclude absolute paths (filename & relative path only)',
      postSendLabel: 'After delivery',
      postSendVerify: 'Verify queue',
      postSendVerifyTooltip: 'Keep in Verify list until you check the fix yourself',
      postSendResolve: 'Auto-resolve',
      postSendResolveTooltip: 'Mark resolved immediately right after sending',
      postSendKeep: 'Keep open',
      postSendKeepTooltip: 'Stay Open so it is included in the next send batch',
      customNotePlaceholder: 'Additional instructions (optional) — e.g., keep existing colors, check at 1280px width...',
      exportRootLabel: 'Export folder',
      back: 'Back',
      copyAllBtn: 'Copy All',
      copyAllFlash: 'Copied Markdown + screenshot folder path',
      saveFolderBtn: 'Save Folder',
      saveFolderFlash: 'Saved bundle folder and copied its path',
      zipBtn: 'ZIP',
      zipFlash: 'Saved ZIP bundle',
      orcaSelectLabel: 'Select an Orca agent',
      orcaAgentHintTooltip: 'Only terminals currently running an active agent are listed',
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
      inlineNotePlaceholder: 'Write a comment without capturing... (Paste ⌘V / Ctrl+V to attach an image)',
      inlineNoteAddedFlash: 'Added comment',
      attachImageTooltip: 'Attach image',
      removeImageTooltip: 'Remove image',
      cancel: 'Cancel',
      add: 'Add',
      save: 'Save',
      emptyState: (shortcutLabel) => `No comments yet. Press ${shortcutLabel} or click the comment icon above.`,
      sourceScreenCapture: 'Screen Capture',
      sourceDocument: 'Document',
      statusNeedsReconfirm: 'Reconfirm',
      statusSent: 'Verify',
      statusResolved: 'Resolved',
      statusOpen: 'Open',
      windowWidthTooltip: (w, h) => `Captured at ${w} × ${h} window size`,
      agentNotePrefix: 'Agent note',
      localOcrPrefix: 'Local OCR',
      zoomCropHint: 'Click to inspect full crop',
      lightboxClose: 'Close',
      lightboxVerify: 'Cross off (Resolved)',
      editTooltip: 'Edit',
      commentUpdatedFlash: 'Updated comment',
      copyTooltip: 'Copy',
      copySingleWithImageFlash: (num) => `Copied #${num} with screenshot path`,
      copySingleTextFlash: (num) => `Copied #${num} text`,
      copyImageTooltip: 'Copy Image',
      copyImageOkFlash: (num) => `Copied #${num} screenshot image`,
      copyImageMissingFlash: 'Screenshot file not found',
      reopenTooltip: 'Reopen',
      resolveTooltip: 'Mark Verified',
      deleteTooltip: 'Delete',
      deliverBtn: 'Send',
      deliverTooltip: 'Send comments directly to Orca or Claude Code, or copy and save a review bundle.',
      pillDragTitle: 'Drag to move · Push to right edge to dock',
      dockDragTooltip: 'Pull left to switch to floating mode',
      pillCaptureTooltip: 'Capture Comment',
      pillListTooltip: 'Comments',
      pillListAria: (count) => `Comments (${count} active)`,
      pillMinimizeTooltip: 'Minimize'
    },
    settings: {
      intro: 'No need to change your default browser or open a separate HTML viewer. Review pages in Chrome, Safari, or Edge and press your shortcut to leave comments.',
      languageTitle: 'Language',
      languageDesc: 'Applies to the app UI, menu bar, and exported Markdown.',
      launchAtLoginTitle: 'Launch at Login',
      launchAtLoginDesc: 'Starts automatically when you restart your computer and sign in.',
      launchAtLoginBlockedHint: 'Turned off in your system startup settings. Click On to turn it back on.',
      launchAtLoginUnsupportedHint: 'Available once the app is installed in your Applications folder.',
      launchAtLoginOn: 'On',
      launchAtLoginOff: 'Off',
      submitKeyTitle: 'Comment Submit Key',
      submitKeyDesc: 'Choose which key submits a comment (the other inserts a newline).',
      submitKeyEnter: 'Enter (Shift+Enter newline)',
      submitKeyModEnter: '⌘/Ctrl+Enter (Enter newline)',
      shortcutTitle: '1. Comment Shortcut',
      shortcutStatusPrefix: 'Status',
      shortcutRegistered: 'Registered',
      shortcutFailed: 'Failed to register — choose another combination',
      shortcutBoxTitle: 'Click, then press your preferred shortcut combination',
      shortcutRecording: 'Press shortcut keys...',
      applyBtn: 'Apply',
      permissionTitle: '2. Screen Recording Permission (One-time)',
      permissionStatusPrefix: 'Current status',
      permissionPostUpdateBadge: 'Post-update check',
      permissionPostUpdateHint: 'Updated to a new build. Click Reset & Re-grant to clear the old macOS permission, open System Settings, and relaunch.',
      permissionGrantedHint: 'Screen capture and offline local OCR are ready.',
      permissionStaleHint: 'Still prompted even when enabled in System Settings? Click Reset & Re-grant, turn it on again, then restart.',
      permissionResetDoneHint: 'Opened System Settings. Enable HTML Review Bridge, then click Restart App.',
      resetPermissionBtn: 'Reset & Re-grant',
      openSystemSettingsBtn: 'Open System Settings',
      relaunchAppBtn: 'Restart App',
      updateAvailableTitle: 'Update to the latest version!',
      updateReleaseNotesLink: (version) => `v${version} Release Notes`,
      updateDownloadBtn: 'Download Update',
      checkUpdatesBtn: 'Check for Updates',
      checkingUpdatesBtn: 'Checking...',
      upToDateLabel: 'Up to date',
      updateCheckFailedLabel: 'Could not reach GitHub',
      extensionTitle: '3. Browser Precision Picker (Chrome · Edge)',
      extensionDesc: 'Screen capture works out of the box. Load the optional Chrome/Edge extension to lock comments onto exact DOM elements and selectors.',
      extensionConnectedBadge: 'Connected',
      extensionOpenedBtn: 'Folder Opened (Path Copied)',
      extensionOpenBtn: 'Open Extension Folder',
      mcpTitle: '4. Local MCP Server (stdio, Optional)',
      mcpDesc: 'Connects over local stdio with no open ports. Lets Antigravity, Claude Code, and Codex read comments, screenshots, and flag items ready to verify.',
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
      referenceAlt: '참고 이미지',
      modeBadge: '화면 캡처 모드',
      guide: '영역을 드래그하거나 클릭해 코멘트를 남기세요 (Esc 종료)',
      grantPermissionBtn: '화면 녹화 권한 허용',
      areaCommentBadge: '영역 코멘트',
      addArea: '+ 영역 추가',
      addAreaGuide: '이 코멘트에 추가할 영역을 드래그하세요 (Esc 돌아가기)',
      removeArea: (number) => `${number}번 영역 삭제`,
      dragToMoveTooltip: '드래그해서 팝오버 이동',
      ocrHint: '저장 후 백그라운드에서 로컬 OCR 실행',
      placeholder: '수정할 내용을 입력해 주세요... (⌘V / Ctrl+V로 참고 사진 붙여넣기 가능)',
      attachImageTooltip: '참고 사진 첨부',
      pasteHint: '사진 붙여넣기 또는 업로드',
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
      dockToSideTooltip: '화면 우측에 고정',
      undockToFloatTooltip: '자유 플로팅 전환',
      slideOpenTooltip: '목록 열기',
      collapseDrawerTooltip: '목록 접기',
      collapseDrawerAria: '코멘트 목록 접기',
      noLinkedFile: '연결된 HTML 파일 없음',
      linkFileTooltip: '검토 중인 로컬 HTML 파일을 연결하면 내보낼 때 파일 경로가 함께 기록되고 변경 감지가 활성화됩니다',
      linkFileBtn: '파일 연결',
      filters: {
        all: '전체',
        open: '열림',
        sent: '확인 대기',
        resolved: '해결'
      },
      addNoteTooltip: '코멘트 추가',
      addNoteAria: '캡처 없이 코멘트 추가',
      resolveAllTooltip: '모두 해결',
      resolveAllFlash: (count) => `${count}건을 일괄 해결 처리했습니다`,
      newSessionTooltip: '새 검토 시작',
      newSessionAria: '새 검토 세션 시작',
      newSessionFlash: '새 검토 세션을 시작했습니다',
      tabs: {
        orca: 'Orca 전송',
        claude: 'Claude Code',
        bundle: '복사 · 저장'
      },
      excludeAbsPaths: '절대 경로 제외 (파일명·상대 경로만 포함)',
      postSendLabel: '전달 후 처리',
      postSendVerify: '확인 대기 유지',
      postSendVerifyTooltip: '수정 결과를 직접 확인하고 완료할 때까지 목록에 남겨둡니다',
      postSendResolve: '즉시 해결',
      postSendResolveTooltip: '전달 즉시 해결 완료로 처리하고 목록에서 정리합니다',
      postSendKeep: '열림 유지',
      postSendKeepTooltip: '열림 상태를 유지해 다음 전달에도 다시 포함합니다',
      customNotePlaceholder: '추가 지침 (선택) — 예: 기존 컬러는 유지하고 1280px 기준으로 수정해 주세요...',
      exportRootLabel: '저장 루트',
      back: '뒤로',
      copyAllBtn: '전체 복사',
      copyAllFlash: 'Markdown + 캡처 폴더 경로 복사 완료',
      saveFolderBtn: '폴더 저장',
      saveFolderFlash: '시점별 폴더 저장 및 경로 복사 완료',
      zipBtn: 'ZIP',
      zipFlash: 'ZIP 묶음 저장 완료',
      orcaSelectLabel: '전송할 Orca 에이전트 선택',
      orcaAgentHintTooltip: '에이전트를 실행 중인 터미널만 조회됩니다',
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
      inlineNotePlaceholder: '캡처 없이 남길 코멘트를 입력해 주세요... (⌘V / Ctrl+V로 사진 붙여넣기 가능)',
      inlineNoteAddedFlash: '코멘트를 추가했습니다',
      attachImageTooltip: '사진 첨부',
      removeImageTooltip: '사진 제거',
      cancel: '취소',
      add: '추가',
      save: '저장',
      emptyState: (shortcutLabel) => `코멘트가 없습니다. 단축키(${shortcutLabel}) 또는 우측 상단 코멘트 추가 버튼으로 남겨보세요.`,
      sourceScreenCapture: '화면 캡처',
      sourceDocument: '문서',
      statusNeedsReconfirm: '재확인 필요',
      statusSent: '확인 대기',
      statusResolved: '해결됨',
      statusOpen: '열림',
      windowWidthTooltip: (w, h) => `캡처 당시 창 크기 ${w} × ${h}`,
      agentNotePrefix: '에이전트 메모',
      localOcrPrefix: '로컬 OCR',
      zoomCropHint: '클릭해 원본 크게 보기',
      lightboxClose: '닫기',
      lightboxVerify: '확인 완료 (해결)',
      editTooltip: '수정',
      commentUpdatedFlash: '코멘트를 수정했습니다',
      copyTooltip: '복사',
      copySingleWithImageFlash: (num) => `#${num} 텍스트+사진 경로 복사 완료`,
      copySingleTextFlash: (num) => `#${num} 텍스트 복사 완료`,
      copyImageTooltip: '이미지 복사',
      copyImageOkFlash: (num) => `#${num} 캡처 이미지 복사 완료`,
      copyImageMissingFlash: '캡처 이미지를 찾을 수 없습니다',
      reopenTooltip: '다시 열기',
      resolveTooltip: '확인 완료',
      deleteTooltip: '삭제',
      deliverBtn: '전달하기',
      deliverTooltip: 'Orca, Claude에게 코멘트를 바로 전달하거나, 내용을 복사/저장해서 직접 전달할 수도 있어요.',
      pillDragTitle: '드래그해서 이동 · 화면 우측 끝으로 밀면 사이드 도킹',
      dockDragTooltip: '왼쪽으로 잡아 끌면 플로팅 모드로 전환',
      pillCaptureTooltip: '화면 코멘트',
      pillListTooltip: '코멘트 목록',
      pillListAria: (count) => `코멘트 목록 (${count}건)`,
      pillMinimizeTooltip: '최소화'
    },
    settings: {
      intro: 'HTML 기본 실행 앱을 바꿀 필요가 없습니다. 평소 쓰던 브라우저에서 문서를 보다가 단축키로 바로 코멘트를 남기세요.',
      languageTitle: '언어 / Language',
      languageDesc: '앱 화면, 상단 메뉴 바, 내보내기 Markdown 언어를 변경합니다.',
      launchAtLoginTitle: '로그인 시 자동 실행',
      launchAtLoginDesc: '컴퓨터를 다시 켜고 로그인하면 앱이 자동으로 실행됩니다.',
      launchAtLoginBlockedHint: '시스템의 시작 프로그램 설정에서 꺼져 있습니다. 켜짐을 누르면 다시 켤 수 있습니다.',
      launchAtLoginUnsupportedHint: '앱을 응용 프로그램 폴더에 설치하면 사용할 수 있습니다.',
      launchAtLoginOn: '켜짐',
      launchAtLoginOff: '꺼짐',
      submitKeyTitle: '코멘트 입력 키',
      submitKeyDesc: '코멘트 저장에 사용할 키를 선택하세요 (나머지 키는 줄바꿈).',
      submitKeyEnter: 'Enter (Shift+Enter 줄바꿈)',
      submitKeyModEnter: '⌘/Ctrl+Enter (Enter 줄바꿈)',
      shortcutTitle: '1. 코멘트 호출 단축키',
      shortcutStatusPrefix: '상태',
      shortcutRegistered: '등록됨',
      shortcutFailed: '등록 실패 — 다른 조합을 지정하세요',
      shortcutBoxTitle: '클릭한 뒤 원하는 단축키 조합을 누르세요',
      shortcutRecording: '원하는 키 조합을 누르세요...',
      applyBtn: '적용',
      permissionTitle: '2. 화면 캡처 권한 (최초 1회)',
      permissionStatusPrefix: '현재 상태',
      permissionPostUpdateBadge: '업데이트 후 1회 확인',
      permissionPostUpdateHint: '새 버전으로 업데이트되었습니다. 아래 버튼을 누르면 이전 권한을 초기화하고 시스템 설정을 연 뒤 앱을 다시 실행합니다.',
      permissionGrantedHint: '화면 영역 캡처와 오프라인 로컬 OCR을 바로 사용할 수 있습니다.',
      permissionStaleHint: '시스템 설정에 켜져 있는데도 캡처가 안 되면 아래 버튼으로 초기화 후 다시 허용하고 재시작해 주세요.',
      permissionResetDoneHint: '시스템 설정을 열었습니다. HTML Review Bridge를 켠 뒤 앱을 재시작해 주세요.',
      resetPermissionBtn: '권한 초기화 후 다시 허용',
      openSystemSettingsBtn: '시스템 설정 열기',
      relaunchAppBtn: '앱 재시작',
      updateAvailableTitle: '새로운 버전으로 업데이트해보세요!',
      updateReleaseNotesLink: (version) => `v${version} 릴리즈 노트`,
      updateDownloadBtn: '업데이트하기',
      checkUpdatesBtn: '업데이트 확인',
      checkingUpdatesBtn: '확인 중...',
      upToDateLabel: '최신 버전입니다',
      updateCheckFailedLabel: 'GitHub 연결 실패',
      extensionTitle: '3. 브라우저 정밀 선택 연결 (Chrome · Edge)',
      extensionDesc: '지금처럼 화면 캡처만 써도 충분해요. Chrome/Edge에서 버튼·문구 위치까지 정밀하게 잡으려면 확장 프로그램을 불러와 연결할 수 있어요.',
      extensionConnectedBadge: '연결됨',
      extensionOpenedBtn: '폴더 열림 (경로 복사됨)',
      extensionOpenBtn: '확장 폴더 열기',
      mcpTitle: '4. 로컬 MCP 연결 (stdio · 선택)',
      mcpDesc: '외부 포트 없이 로컬 파이프로 연결됩니다. Antigravity·Claude Code·Codex에서 코멘트와 캡처를 바로 조회하고 확인 대기 처리합니다.',
      mcpCopiedBtn: '설정 JSON 복사됨',
      mcpCopyBtn: 'MCP 설정 복사',
      exportRootTitle: '5. 스크린샷·내보내기 루트 폴더',
      exportRootDefault: '기본 앱 저장 경로',
      pickExportRootBtn: '폴더 지정',
      autoCleanupLabel: '직접 확인 완료(해결) 시 생성된 시점별 폴더 자동 삭제',
      cleanupNowBtn: (count) => `보관 폴더 정리 (${count})`,
      doneBtn: '완료'
    }
  }
};

export function getCopy(lang?: AppLanguage): RendererCopy {
  return COPY[lang === 'ko' ? 'ko' : 'en'];
}
