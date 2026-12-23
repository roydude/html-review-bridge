export const IS_MAC = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent);

export function parseShortcutTokens(accelerator: string): string[] {
  return accelerator
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const lower = part.toLowerCase();
      if (lower === 'commandorcontrol' || lower === 'cmdorctrl') return IS_MAC ? '⌘ Command' : 'Ctrl';
      if (lower === 'command' || lower === 'cmd' || lower === 'meta') return '⌘ Command';
      if (lower === 'control' || lower === 'ctrl') return 'Ctrl';
      if (lower === 'shift') return IS_MAC ? '⇧ Shift' : 'Shift';
      if (lower === 'alt' || lower === 'option') return IS_MAC ? '⌥ Option' : 'Alt';
      if (lower === 'space') return 'Space';
      return part.length === 1 ? part.toUpperCase() : part;
    });
}

/** Compact form for hints, e.g. "⌘⇧A" or "Ctrl+Shift+A". */
export function formatShortcutSymbols(accelerator: string): string {
  return parseShortcutTokens(accelerator).map((token) => token.split(' ')[0]).join(IS_MAC ? '' : '+');
}

export function formatShortcutLabel(accelerator: string): string {
  return parseShortcutTokens(accelerator).join(' + ');
}
