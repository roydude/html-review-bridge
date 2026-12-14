import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { AppLanguage } from '@html-review-bridge/core';

const execFileAsync = promisify(execFile);

export interface OrcaAgentSummary {
  orcaSessionId: string;
  kind: 'chat' | 'terminal';
  terminalHandle?: string | null;
  agent: string;
  state: string;
  repo: string;
  workspace: string;
  title: string;
  updatedAt: number;
}

export interface OrcaDiscoveryResult {
  available: boolean;
  executable: string | null;
  agents: OrcaAgentSummary[];
  reason?: string;
}

export interface AgentSendResult {
  ok: boolean;
  message: string;
  bundleDir: string;
  isNewConversation?: boolean;
}

export function resolveOrcaExecutable(): string | null {
  if (process.env.ORCA_CLI_COMMAND && process.env.ORCA_CLI_COMMAND.trim()) {
    return process.env.ORCA_CLI_COMMAND.trim();
  }
  if (process.platform === 'darwin') {
    const macBin = '/Applications/Orca.app/Contents/Resources/bin/orca';
    if (existsSync(macBin)) return macBin;
    return 'orca';
  }
  if (process.platform === 'win32') {
    return 'orca.exe';
  }
  return 'orca-ide';
}

export function resolveClaudeExecutable(): string {
  const candidates = [
    path.join(os.homedir(), '.local/bin/claude'),
    '/opt/homebrew/bin/claude',
    '/usr/local/bin/claude'
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return 'claude';
}

function buildExecEnv(): NodeJS.ProcessEnv {
  const extraPaths = [
    '/opt/homebrew/bin',
    '/usr/local/bin',
    path.join(os.homedir(), '.local/bin'),
    '/Applications/Orca.app/Contents/Resources/bin'
  ];
  const sep = process.platform === 'win32' ? ';' : ':';
  const currentPath = process.env.PATH ?? '';
  return {
    ...process.env,
    PATH: [...extraPaths, currentPath].filter(Boolean).join(sep)
  };
}

export function parseOrcaAgentListJson(stdout: string): OrcaAgentSummary[] {
  const parsed = JSON.parse(stdout) as {
    ok?: boolean;
    result?: { agents?: Array<Record<string, unknown>> };
  };
  const raw = parsed?.result?.agents ?? [];
  return raw
    .filter((a) => typeof a.orcaSessionId === 'string')
    .map((a) => ({
      orcaSessionId: String(a.orcaSessionId),
      kind: (a.kind === 'chat' ? 'chat' : 'terminal') as 'chat' | 'terminal',
      terminalHandle: null,
      agent: String(a.agent ?? 'agent'),
      state: String(a.state ?? 'unknown'),
      repo: String(a.repo ?? ''),
      workspace: String(a.workspace ?? ''),
      title: String(a.title ?? a.repo ?? 'Untitled session'),
      updatedAt: Number(a.updatedAt ?? 0)
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export interface ParsedOrcaTerminal {
  handle: string;
  paneKey: string;
  title: string;
  repo: string;
  branch: string;
  agent: string;
  connected: boolean;
  writable: boolean;
  lastOutputAt: number;
}

export function parseOrcaTerminalListJson(stdout: string): ParsedOrcaTerminal[] {
  const parsed = JSON.parse(stdout) as {
    ok?: boolean;
    result?: { terminals?: Array<Record<string, unknown>> };
  };
  const raw = parsed?.result?.terminals ?? [];
  return raw
    .filter((t) => typeof t.handle === 'string')
    .map((t) => {
      const worktreePath = String(t.worktreePath ?? '');
      const repo = worktreePath ? path.basename(worktreePath) : '';
      const tabId = String(t.tabId ?? '');
      const leafId = String(t.leafId ?? '');
      return {
        handle: String(t.handle),
        paneKey: tabId && leafId ? `${tabId}:${leafId}` : '',
        title: String(t.title ?? repo ?? 'Terminal'),
        repo,
        branch: String(t.branch ?? '').replace(/^refs\/heads\//, ''),
        agent: String(t.agentIdentity ?? 'terminal'),
        connected: t.connected !== false,
        writable: t.writable !== false,
        lastOutputAt: Number(t.lastOutputAt ?? 0)
      };
    });
}

export function mergeLiveOrcaTargets(
  agentListStdout: string | null,
  terminalListStdout: string | null
): OrcaAgentSummary[] {
  const targets: OrcaAgentSummary[] = [];
  const agentsByPane = new Map<string, Record<string, unknown>>();

  if (agentListStdout) {
    try {
      const parsed = JSON.parse(agentListStdout) as {
        result?: { agents?: Array<Record<string, unknown>> };
      };
      for (const a of parsed?.result?.agents ?? []) {
        if (typeof a.paneKey === 'string') {
          agentsByPane.set(a.paneKey, a);
        }
        if (a.kind === 'chat' && typeof a.orcaSessionId === 'string') {
          targets.push({
            orcaSessionId: String(a.orcaSessionId),
            kind: 'chat',
            terminalHandle: null,
            agent: String(a.agent ?? 'chat'),
            state: String(a.state ?? 'ready'),
            repo: String(a.repo ?? a.workspace ?? ''),
            workspace: String(a.workspace ?? ''),
            title: String(a.title ?? a.workspace ?? 'Orca Chat'),
            updatedAt: Number(a.updatedAt ?? 0)
          });
        }
      }
    } catch {
      // Ignore malformed agent list JSON
    }
  }

  if (terminalListStdout) {
    try {
      const terminals = parseOrcaTerminalListJson(terminalListStdout);
      for (const term of terminals) {
        if (!term.connected || !term.writable) continue;
        const matchedAgent = term.paneKey ? agentsByPane.get(term.paneKey) : undefined;
        targets.push({
          orcaSessionId: matchedAgent?.orcaSessionId ? String(matchedAgent.orcaSessionId) : term.handle,
          kind: 'terminal',
          terminalHandle: term.handle,
          agent: matchedAgent?.agent ? String(matchedAgent.agent) : term.agent,
          state: matchedAgent?.state ? String(matchedAgent.state) : 'connected',
          repo: matchedAgent?.repo ? String(matchedAgent.repo) : term.repo,
          workspace: matchedAgent?.workspace ? String(matchedAgent.workspace) : term.branch,
          title: matchedAgent?.title ? String(matchedAgent.title) : term.title,
          updatedAt: Math.max(Number(matchedAgent?.updatedAt ?? 0), term.lastOutputAt)
        });
      }
    } catch {
      // Ignore malformed terminal list JSON
    }
  }

  return targets.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function listOrcaAgents(language: AppLanguage = 'en'): Promise<OrcaDiscoveryResult> {
  const ko = language === 'ko';
  const exe = resolveOrcaExecutable();
  if (!exe) {
    return {
      available: false,
      executable: null,
      agents: [],
      reason: ko ? 'Orca CLI를 찾을 수 없습니다.' : 'Orca CLI not found.'
    };
  }
  const env = buildExecEnv();
  const [agentRes, termRes] = await Promise.allSettled([
    execFileAsync(exe, ['agent', 'list', '--json'], { timeout: 6000, maxBuffer: 2 * 1024 * 1024, env }),
    execFileAsync(exe, ['terminal', 'list', '--json'], { timeout: 6000, maxBuffer: 2 * 1024 * 1024, env })
  ]);

  if (agentRes.status === 'rejected' && termRes.status === 'rejected') {
    const err = agentRes.reason;
    return {
      available: false,
      executable: exe,
      agents: [],
      reason: err instanceof Error ? err.message : ko ? 'Orca에 연결할 수 없습니다.' : 'Could not connect to Orca.'
    };
  }

  const agents = mergeLiveOrcaTargets(
    agentRes.status === 'fulfilled' ? agentRes.value.stdout : null,
    termRes.status === 'fulfilled' ? termRes.value.stdout : null
  );

  return { available: true, executable: exe, agents };
}

export function buildAgentHandoffPrompt(
  bundleDir: string,
  commentCount: number,
  customNote?: string,
  language: AppLanguage = 'en'
): string {
  const ko = language === 'ko';
  if (ko) {
    const noteLine = customNote?.trim() ? `\n추가 메모: ${customNote.trim()}\n` : '';
    return [
      `HTML Review Bridge 검토 묶음(${commentCount}건)을 전달합니다.`,
      `검토 묶음 경로: ${bundleDir}`,
      `- review.md와 review.json, images/*.png 캡처를 확인해 각 수정 위치를 파악하고 반영해 주세요.`,
      `- 위치가 모호한 항목은 임의로 변경하지 말고 먼저 확인해 주세요.`,
      `- 로컬 MCP(html-review-bridge)가 연결되어 있다면 수정 완료 후 mark_ready_for_verify로 확인 대기 표시해 주세요.`,
      noteLine
    ]
      .filter(Boolean)
      .join('\n');
  }
  const noteLine = customNote?.trim() ? `\nNote: ${customNote.trim()}\n` : '';
  return [
    `Sending an HTML Review Bridge bundle (${commentCount} ${commentCount === 1 ? 'comment' : 'comments'}).`,
    `Bundle path: ${bundleDir}`,
    `- Inspect review.md, review.json, and images/*.png screenshots to locate and apply each requested change.`,
    `- If any location is ambiguous, ask for confirmation instead of guessing.`,
    `- If the local html-review-bridge MCP server is connected, call mark_ready_for_verify (or resolve_comment) once each item is fixed.`,
    noteLine
  ]
    .filter(Boolean)
    .join('\n');
}

export type ExecFileRunner = (
  file: string,
  args: string[],
  options: { timeout?: number; maxBuffer?: number; env?: NodeJS.ProcessEnv }
) => Promise<{ stdout: string; stderr: string }>;

export interface OrcaCliErrorInfo {
  code?: string;
  message?: string;
}

export function buildOrcaTerminalSendArgs(handle: string, prompt: string): string[] {
  return ['terminal', 'send', '--terminal', handle, '--text', prompt, '--enter', '--json'];
}

export function parseOrcaCliJsonError(output: string | null | undefined): OrcaCliErrorInfo | null {
  if (!output || !output.trim()) return null;
  try {
    const parsed = JSON.parse(output) as {
      ok?: boolean;
      error?: string | { code?: unknown; message?: unknown };
    };
    if (parsed?.ok !== false) return null;
    if (typeof parsed.error === 'string') {
      return { message: parsed.error };
    }
    if (parsed.error && typeof parsed.error === 'object') {
      const code = typeof parsed.error.code === 'string' ? parsed.error.code : undefined;
      const message = typeof parsed.error.message === 'string' ? parsed.error.message : undefined;
      return { code, message: message ?? code };
    }
    return { message: 'Unknown Orca error' };
  } catch {
    return null;
  }
}

export function formatOrcaSendError(err: unknown, language: AppLanguage = 'en'): string {
  const ko = language === 'ko';
  const execErr = err as { stdout?: string; stderr?: string; message?: string; code?: string } | null;
  const jsonErr = parseOrcaCliJsonError(execErr?.stdout) ?? parseOrcaCliJsonError(execErr?.stderr);
  const errorCode = jsonErr?.code;

  if (errorCode === 'agent_prompt_blocked') {
    return ko
      ? '대상 터미널에 권한 또는 확인 메뉴가 열려 있어 전송이 보류되었습니다. Orca 터미널에서 확인 후 다시 시도해 주세요. 번들 경로를 클립보드에 복사했습니다.'
      : 'The target terminal is waiting on a permission or confirmation prompt. Resolve it in Orca and try again. Bundle path copied to clipboard.';
  }

  if (errorCode === 'terminal_handle_stale') {
    return ko
      ? '해당 터미널이 이미 종료되었거나 핸들이 만료되었습니다. 목록을 새로고침한 뒤 다시 시도해 주세요. 번들 경로를 클립보드에 복사했습니다.'
      : 'That terminal is closed or its handle is stale. Refresh the Orca agent list and try again. Bundle path copied to clipboard.';
  }

  const detail =
    jsonErr?.message ||
    (typeof execErr?.stderr === 'string' && execErr.stderr.trim() ? execErr.stderr.trim() : null) ||
    (err instanceof Error ? err.message : null) ||
    (ko ? '알 수 없는 오류' : 'Unknown error');

  return ko
    ? `Orca 전송 실패 (${detail}). 번들 경로를 클립보드에 복사했습니다.`
    : `Failed to send to Orca (${detail}). Bundle path copied to clipboard.`;
}

export async function sendBundleToOrca(params: {
  orcaSessionId: string;
  kind: 'chat' | 'terminal';
  terminalHandle?: string | null;
  bundleDir: string;
  reviewMdPath: string;
  commentCount: number;
  customNote?: string;
  language?: AppLanguage;
  execRunner?: ExecFileRunner;
}): Promise<AgentSendResult> {
  const language: AppLanguage = params.language ?? 'en';
  const ko = language === 'ko';
  const exe = resolveOrcaExecutable();
  if (!exe) {
    return {
      ok: false,
      message: ko ? 'Orca CLI를 찾을 수 없습니다.' : 'Orca CLI not found.',
      bundleDir: params.bundleDir
    };
  }

  const runExec: ExecFileRunner =
    params.execRunner ??
    ((file, args, options) => execFileAsync(file, args, options));
  const env = buildExecEnv();
  const prompt = buildAgentHandoffPrompt(params.bundleDir, params.commentCount, params.customNote, language);

  try {
    if (params.kind === 'chat') {
      const fullId = params.orcaSessionId.startsWith('orca_session_id:')
        ? params.orcaSessionId
        : `orca_session_id:${params.orcaSessionId}`;
      const { stdout } = await runExec(exe, ['agent', 'send', fullId, prompt, '--json'], {
        timeout: 10000,
        env
      });
      const jsonErr = parseOrcaCliJsonError(stdout);
      if (jsonErr) {
        return {
          ok: false,
          message: formatOrcaSendError({ stdout }, language),
          bundleDir: params.bundleDir
        };
      }
      return {
        ok: true,
        message: ko ? 'Orca 채팅 에이전트로 검토 묶음을 전달했습니다.' : 'Sent review bundle to Orca chat agent.',
        bundleDir: params.bundleDir
      };
    }

    let handle = params.terminalHandle || (params.orcaSessionId.startsWith('term_') ? params.orcaSessionId : null);

    // Fallback lookup from live terminal list if caller didn't pass handle
    if (!handle) {
      const { stdout: termOut } = await runExec(exe, ['terminal', 'list', '--json'], {
        timeout: 6000,
        maxBuffer: 2 * 1024 * 1024,
        env
      });
      const liveTerms = parseOrcaTerminalListJson(termOut).filter((t) => t.connected && t.writable);
      const matched = liveTerms.find((t) => t.handle === params.orcaSessionId);
      handle = matched?.handle ?? null;
    }

    if (!handle) {
      return {
        ok: false,
        message: ko
          ? '해당 터미널이 이미 종료되었거나 비활성 상태입니다. 번들 경로를 클립보드에 복사했습니다.'
          : 'That terminal is no longer active. Bundle path copied to clipboard.',
        bundleDir: params.bundleDir
      };
    }

    const { stdout } = await runExec(exe, buildOrcaTerminalSendArgs(handle, prompt), {
      timeout: 10000,
      env
    });
    const jsonErr = parseOrcaCliJsonError(stdout);
    if (jsonErr) {
      return {
        ok: false,
        message: formatOrcaSendError({ stdout }, language),
        bundleDir: params.bundleDir
      };
    }

    return {
      ok: true,
      message: ko ? 'Orca 터미널 에이전트로 검토 묶음을 전달했습니다.' : 'Sent review bundle to Orca terminal agent.',
      bundleDir: params.bundleDir
    };
  } catch (err) {
    return {
      ok: false,
      message: formatOrcaSendError(err, language),
      bundleDir: params.bundleDir
    };
  }
}

export async function sendBundleToClaudeCode(params: {
  projectPath: string;
  sessionId?: string;
  bundleDir: string;
  commentCount: number;
  customNote?: string;
  language?: AppLanguage;
}): Promise<AgentSendResult> {
  const language: AppLanguage = params.language ?? 'en';
  const ko = language === 'ko';
  const claudeBin = resolveClaudeExecutable();
  const prompt = buildAgentHandoffPrompt(params.bundleDir, params.commentCount, params.customNote, language);
  const trimmedSession = params.sessionId?.trim() || '';
  const isNewConversation = !trimmedSession;

  const args = trimmedSession
    ? ['-p', '--resume', trimmedSession, prompt]
    : ['-p', prompt];

  try {
    await execFileAsync(claudeBin, args, {
      cwd: params.projectPath || os.homedir(),
      timeout: 60000,
      maxBuffer: 4 * 1024 * 1024,
      env: buildExecEnv()
    });
    return {
      ok: true,
      isNewConversation,
      message: ko
        ? isNewConversation
          ? 'Claude Code 새 대화로 검토 묶음을 전달했습니다.'
          : `Claude Code 세션(${trimmedSession.slice(0, 8)}...)으로 검토 묶음을 전달했습니다.`
        : isNewConversation
        ? 'Sent review bundle to a new Claude Code conversation.'
        : `Sent review bundle to Claude Code session (${trimmedSession.slice(0, 8)}...).`,
      bundleDir: params.bundleDir
    };
  } catch (err) {
    return {
      ok: false,
      isNewConversation,
      message: ko
        ? `Claude Code 실행 실패 (${err instanceof Error ? err.message : 'CLI 미설치 또는 세션 오류'}). 번들 경로를 클립보드에 복사했습니다.`
        : `Failed to run Claude Code (${err instanceof Error ? err.message : 'CLI missing or session error'}). Bundle path copied to clipboard.`,
      bundleDir: params.bundleDir
    };
  }
}

export function buildMcpConfigSnippet(mcpScriptPath: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        'html-review-bridge': {
          command: 'node',
          args: [mcpScriptPath]
        }
      }
    },
    null,
    2
  );
}
