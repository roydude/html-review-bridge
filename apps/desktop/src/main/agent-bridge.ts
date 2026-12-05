import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface OrcaAgentSummary {
  orcaSessionId: string;
  kind: 'chat' | 'terminal';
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
      agent: String(a.agent ?? 'agent'),
      state: String(a.state ?? 'unknown'),
      repo: String(a.repo ?? ''),
      workspace: String(a.workspace ?? ''),
      title: String(a.title ?? a.repo ?? 'Untitled session'),
      updatedAt: Number(a.updatedAt ?? 0)
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function listOrcaAgents(): Promise<OrcaDiscoveryResult> {
  const exe = resolveOrcaExecutable();
  if (!exe) {
    return { available: false, executable: null, agents: [], reason: 'Orca CLI를 찾을 수 없습니다.' };
  }
  try {
    const { stdout } = await execFileAsync(exe, ['agent', 'list', '--json'], {
      timeout: 6000,
      maxBuffer: 2 * 1024 * 1024,
      env: buildExecEnv()
    });
    const agents = parseOrcaAgentListJson(stdout);
    return { available: true, executable: exe, agents };
  } catch (err) {
    return {
      available: false,
      executable: exe,
      agents: [],
      reason: err instanceof Error ? err.message : 'Orca에 연결할 수 없습니다.'
    };
  }
}

export function buildAgentHandoffPrompt(bundleDir: string, commentCount: number, customNote?: string): string {
  const noteLine = customNote?.trim() ? `\n추가 메모: ${customNote.trim()}\n` : '';
  return [
    `HTML Review Bridge 검토 묶음(${commentCount}건)을 전달합니다.`,
    `검토 묶음 경로: ${bundleDir}`,
    `- review.md와 review.json, images/*.png 캡처를 확인해 각 수정 위치를 파악하고 반영해 주세요.`,
    `- 위치가 모호한 항목은 임의로 변경하지 말고 먼저 확인해 주세요.`,
    `- 로컬 MCP(html-review-bridge)가 연결되어 있다면 수정 완료 후 resolve_comment로 완료 처리해 주세요.`,
    noteLine
  ]
    .filter(Boolean)
    .join('\n');
}

export async function sendBundleToOrca(params: {
  orcaSessionId: string;
  kind: 'chat' | 'terminal';
  bundleDir: string;
  reviewMdPath: string;
  commentCount: number;
  customNote?: string;
}): Promise<AgentSendResult> {
  const exe = resolveOrcaExecutable();
  if (!exe) {
    return { ok: false, message: 'Orca CLI를 찾을 수 없습니다.', bundleDir: params.bundleDir };
  }

  const env = buildExecEnv();
  const prompt = buildAgentHandoffPrompt(params.bundleDir, params.commentCount, params.customNote);
  const fullId = params.orcaSessionId.startsWith('orca_session_id:')
    ? params.orcaSessionId
    : `orca_session_id:${params.orcaSessionId}`;

  try {
    if (params.kind === 'chat') {
      await execFileAsync(exe, ['agent', 'send', fullId, prompt, '--json'], {
        timeout: 10000,
        env
      });
      return {
        ok: true,
        message: 'Orca 채팅 에이전트로 검토 묶음을 전달했습니다.',
        bundleDir: params.bundleDir
      };
    }

    // For terminal agents, resolve their terminal handle via `orca agent show` and mail via orchestration send
    const { stdout: showOut } = await execFileAsync(exe, ['agent', 'show', fullId, '--json'], {
      timeout: 6000,
      env
    });
    const showParsed = JSON.parse(showOut) as { result?: { terminalHandle?: string; handle?: string; agent?: { terminalHandle?: string; handle?: string } } };
    const handle =
      showParsed?.result?.terminalHandle ||
      showParsed?.result?.handle ||
      showParsed?.result?.agent?.terminalHandle ||
      showParsed?.result?.agent?.handle;

    if (!handle) {
      return {
        ok: false,
        message: '터미널 에이전트 핸들을 찾지 못했습니다. 폴더 경로를 클립보드에 복사했습니다.',
        bundleDir: params.bundleDir
      };
    }

    await execFileAsync(
      exe,
      [
        'orchestration',
        'send',
        '--to',
        handle,
        '--subject',
        `HTML Review Bridge 검토 묶음 (${params.commentCount}건)`,
        '--type',
        'handoff',
        '--body',
        prompt,
        '--json'
      ],
      { timeout: 10000, env }
    );

    return {
      ok: true,
      message: 'Orca 터미널 에이전트로 검토 묶음을 전달했습니다.',
      bundleDir: params.bundleDir
    };
  } catch (err) {
    return {
      ok: false,
      message: `Orca 전송 실패 (${err instanceof Error ? err.message : '알 수 없는 오류'}). 번들 경로를 클립보드에 복사했습니다.`,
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
}): Promise<AgentSendResult> {
  const claudeBin = resolveClaudeExecutable();
  const prompt = buildAgentHandoffPrompt(params.bundleDir, params.commentCount, params.customNote);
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
      message: isNewConversation
        ? 'Claude Code 새 대화로 검토 묶음을 전달했습니다.'
        : `Claude Code 세션(${trimmedSession.slice(0, 8)}...)으로 검토 묶음을 전달했습니다.`,
      bundleDir: params.bundleDir
    };
  } catch (err) {
    return {
      ok: false,
      isNewConversation,
      message: `Claude Code 실행 실패 (${err instanceof Error ? err.message : 'CLI 미설치 또는 세션 오류'}). 번들 경로를 클립보드에 복사했습니다.`,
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
