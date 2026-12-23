import { Bot, MessagesSquare, SquareTerminal } from 'lucide-react';
import antigravity from './assets/agents/antigravity.svg';
import claude from './assets/agents/claude.svg';
import cursorDark from './assets/agents/cursor-dark.svg';
import cursorLight from './assets/agents/cursor-light.svg';
import grokBlack from './assets/agents/grok-black.svg';
import grokWhite from './assets/agents/grok-white.svg';
import openaiBlack from './assets/agents/openai-black.svg';
import openaiWhite from './assets/agents/openai-white.svg';
import type { RendererCopy } from './i18n.js';

interface AgentBrand {
  name: string;
  light: string;
  dark: string;
  /** Enlarges logo files that ship with wide clear space, so every mark looks the same size. */
  scale?: number;
}

/*
 * Logos come from each company's own site: claude.ai, the antigravity.google press page, the OpenAI and
 * Cursor brand kits, and grok.com. They are trademarks of their owners and only identify the agent here.
 */
const CLAUDE: Omit<AgentBrand, 'name'> = { light: claude, dark: claude };
const BRANDS: Record<string, AgentBrand> = {
  claude: { name: 'Claude', ...CLAUDE },
  'claude-agent-teams': { name: 'Claude Agent Teams', ...CLAUDE },
  codex: { name: 'Codex', light: openaiBlack, dark: openaiWhite, scale: 1.9 },
  antigravity: { name: 'Antigravity', light: antigravity, dark: antigravity, scale: 1.3 },
  cursor: { name: 'Cursor', light: cursorLight, dark: cursorDark },
  grok: { name: 'Grok', light: grokBlack, dark: grokWhite }
};

export interface OrcaTargetLabel {
  agent: string;
  kind: 'chat' | 'terminal';
  repo: string;
  title: string;
}

export function describeAgent(agent: string, t: RendererCopy): { name: string; brand: AgentBrand | null } {
  const brand = Object.hasOwn(BRANDS, agent) ? BRANDS[agent] : null;
  // Orca reports no agent for a plain shell, which the bridge passes on as "terminal".
  return { name: brand?.name ?? (agent === 'terminal' ? t.hub.orcaNoAgent : agent), brand };
}

/** One Orca destination: agent logo, chat or terminal, project, title. */
export function OrcaTarget({ target, copy: t, dark }: { target: OrcaTargetLabel; copy: RendererCopy; dark: boolean }) {
  const { name, brand } = describeAgent(target.agent, t);
  const place = target.kind === 'chat' ? t.hub.orcaInChat : t.hub.orcaInTerminal;
  const KindIcon = target.kind === 'chat' ? MessagesSquare : SquareTerminal;
  // Orca uses the project name as the title until a session gets its own.
  const project = target.repo && target.repo !== target.title ? target.repo : '';
  return (
    <span className="orca-target">
      <span className="orca-target-icons" role="img" aria-label={`${name}, ${place}`} data-tooltip={`${name}, ${place}`} data-tooltip-pos="right">
        <span className="orca-target-logo">
          {brand
            ? <img src={dark ? brand.dark : brand.light} alt="" draggable={false} style={brand.scale ? { transform: `scale(${brand.scale})` } : undefined} />
            : <Bot size={16} />}
        </span>
        <KindIcon size={14} className="orca-target-kind" />
      </span>
      {/* Without a logo, the name has to be readable at a glance. */}
      {!brand && <span className="hud-select-option-tag">{name}</span>}
      <span className="orca-target-text" title={[project, target.title].filter(Boolean).join(' / ')}>
        {project && <strong>{project}</strong>}
        <span>{target.title}</span>
      </span>
    </span>
  );
}
