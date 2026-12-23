const MAC_HOME_RE = /\/Users\/[^/\s"'`<>|]+/g;
const LINUX_HOME_RE = /\/home\/[^/\s"'`<>|]+/g;
const WIN_HOME_RE = /[A-Za-z]:\\Users\\[^\\\s"'`<>|]+/g;
const FILE_URI_RE = /file:\/\/\/[^\s"'`<>|)]+/gi;
const WIN_ABS_RE = /[A-Za-z]:\\(?:[^\s"'`<>|]+\\)*[^\s"'`<>|]+/g;

/**
 * Normalizes local paths consistently across macOS (NFD->NFC) and Windows.
 */
export function normalizeLocalPath(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const nfc = trimmed.normalize('NFC');
  if (/^[A-Za-z]:[\\/]/.test(nfc)) {
    return nfc[0].toUpperCase() + nfc.slice(1).replace(/\//g, '\\');
  }
  return nfc;
}

/**
 * Converts a browser file:// URL into a decoded local path with NFC Korean normalization.
 */
export function fileUrlToLocalPath(fileUrl: string): string | null {
  if (!/^file:\/\//i.test(fileUrl)) return null;
  try {
    const parsed = new URL(fileUrl);
    let pathname = decodeURIComponent(parsed.pathname);
    // Windows file:///C:/... -> C:\...
    if (/^\/[A-Za-z]:\//.test(pathname)) {
      pathname = pathname.slice(1).replace(/\//g, '\\');
    }
    return normalizeLocalPath(pathname);
  } catch {
    return null;
  }
}

/**
 * Derives a safe project-relative path using forward slashes.
 * Falls back to fileName if the file is outside projectRoot or no root is known.
 */
export function deriveRelativePath(
  canonicalPath: string | null,
  projectRootPath: string | null,
  fileName: string | null
): string {
  if (!canonicalPath) {
    return fileName ?? 'untitled.html';
  }
  const normFile = normalizeLocalPath(canonicalPath).replace(/\\/g, '/');
  if (projectRootPath) {
    const normRoot = normalizeLocalPath(projectRootPath).replace(/\\/g, '/').replace(/\/+$/, '');
    const lowerFile = normFile.toLowerCase();
    const lowerRoot = normRoot.toLowerCase();
    if (lowerFile.startsWith(lowerRoot + '/')) {
      return normFile.slice(normRoot.length + 1);
    }
  }
  const parts = normFile.split('/').filter(Boolean);
  return fileName ?? parts[parts.length - 1] ?? 'untitled.html';
}

/**
 * Redacts absolute local file paths from arbitrary text or attribute snippets
 * so exports never leak usernames or machine directory structures by default.
 */
export function sanitizeTextPaths(
  input: string,
  context?: { canonicalPath?: string | null; projectRootPath?: string | null; relativePath?: string | null }
): string {
  if (!input) return input;
  let out = input.normalize('NFC');

  if (context?.canonicalPath) {
    const normCanon = normalizeLocalPath(context.canonicalPath);
    const slashCanon = normCanon.replace(/\\/g, '/');
    const replacement = context.relativePath || '<local-document>';
    out = out.split(normCanon).join(replacement);
    out = out.split(slashCanon).join(replacement);
  }

  if (context?.projectRootPath) {
    const normRoot = normalizeLocalPath(context.projectRootPath).replace(/[\\/]+$/, '');
    const slashRoot = normRoot.replace(/\\/g, '/');
    out = out.split(normRoot + '\\').join('');
    out = out.split(slashRoot + '/').join('');
    out = out.split(normRoot).join('<project-root>');
    out = out.split(slashRoot).join('<project-root>');
  }

  out = out.replace(FILE_URI_RE, (uri) => {
    const decoded = fileUrlToLocalPath(uri);
    if (!decoded) return '<local-file>';
    const segs = decoded.replace(/\\/g, '/').split('/').filter(Boolean);
    return segs[segs.length - 1] || '<local-file>';
  });

  out = out.replace(MAC_HOME_RE, '<local-home>');
  out = out.replace(LINUX_HOME_RE, '<local-home>');
  out = out.replace(WIN_HOME_RE, '<local-home>');
  out = out.replace(WIN_ABS_RE, (winPath) => {
    const segs = winPath.split('\\').filter(Boolean);
    return segs[segs.length - 1] || '<local-path>';
  });

  return out;
}

/** Do not retain credentials, query parameters or fragments from captured browser tabs. */
export function sanitizePageUrl(input?: string | null): string | null {
  if (!input) return null;
  try {
    const url = new URL(input);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin + url.pathname;
  } catch {
    return null;
  }
}

/** A browser or editor may show a URL or an absolute file path in its title. */
export function sanitizeWindowTitle(input?: string | null): string | null {
  if (!input) return null;
  const title = input.replace(/[\r\n]+/g, ' ').trim();
  const withoutUrls = title.replace(/(?:https?|file):\/\/[^\s<>"]+/gi, (source) => {
    const local = fileUrlToLocalPath(source);
    if (local) return local.split(/[\\/]/).pop() || '<local-file>';
    return sanitizePageUrl(source) || '<url>';
  });
  // Preserve the app name and filename when editors use e.g. "Editor — /path/to/my file".
  return withoutUrls.replace(
    /(^|[\s"'(<])(?:\/|[a-z]:[\\/]|\\\\|~\/)(?=\S).+?(?=\s[—–|-]\s|$)/gi,
    (source, separator) => separator + (source.split(/[\\/]/).pop() || '<local-file>')
  ) || null;
}
