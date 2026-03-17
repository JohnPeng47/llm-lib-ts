/**
 * CLIAgent: High-level agent execution with backend selection.
 * TypeScript port of agents/cli.py.
 *
 * Provides the main entry point for running AI agent backends with
 * unified session tracking, logging, and message formatting.
 */

import { BackendType, LLMSession } from '../session';
import { Agent, AgentMode } from './base';
import { AgentBackend } from './backends/base';
import { CodexBackend } from './backends/streaming/codex';
import { PiBackend } from './backends/streaming/pi';
import { ClaudeTUIFastBackend } from './backends/tui/claude-fast';
import { PiAgentBackend } from './backends/in-process/pi-agent';
import {
  ContentType,
  Message,
  MessageType,
  type AgentResult,
} from './messages/types';

// =============================================================================
// Backend Registry
// =============================================================================

/**
 * Registry mapping BackendType to backend constructor classes.
 */
export const BACKEND_REGISTRY: Record<
  string,
  new (...args: unknown[]) => AgentBackend
> = {
  [BackendType.CODEX]: CodexBackend as unknown as new (
    ...args: unknown[]
  ) => AgentBackend,
  [BackendType.CLAUDE]: ClaudeTUIFastBackend as unknown as new (
    ...args: unknown[]
  ) => AgentBackend,
  [BackendType.PI_AGENT]: PiAgentBackend as unknown as new (
    ...args: unknown[]
  ) => AgentBackend,
};

// =============================================================================
// Message Formatting
// =============================================================================

/**
 * Format a unified Message for console display.
 *
 * Returns a formatted string suitable for terminal output, or null if the
 * message doesn't warrant display (e.g., system events with no content).
 */
export function formatMessageForConsole(message: Message): string | null {
  const { type, content } = message;

  // User messages
  if (type === MessageType.USER) {
    const textParts: string[] = [];
    for (const block of content) {
      if (block.type === ContentType.TEXT && block.text) {
        textParts.push(block.text);
      }
    }
    if (textParts.length === 0) return null;
    return `[User] ${textParts.join('\n')}`;
  }

  // Assistant messages
  if (type === MessageType.ASSISTANT) {
    const parts: string[] = [];
    for (const block of content) {
      if (block.type === ContentType.TEXT && block.text) {
        parts.push(block.text);
      } else if (block.type === ContentType.THINKING && block.text) {
        // Truncate thinking for console
        const thinking =
          block.text.length > 200
            ? block.text.slice(0, 200) + '...'
            : block.text;
        parts.push(`[Thinking] ${thinking}`);
      } else if (block.type === ContentType.TOOL_CALL) {
        parts.push(
          `[Tool Call] ${block.toolName ?? 'unknown'}(${JSON.stringify(block.toolInput ?? {})})`,
        );
      }
    }
    if (parts.length === 0) return null;
    return `[Assistant] ${parts.join('\n')}`;
  }

  // Tool execution start
  if (type === MessageType.TOOL_EXEC_START) {
    const toolName = message.toolName ?? 'unknown';
    return `[Tool Start] ${toolName}`;
  }

  // Tool execution end
  if (type === MessageType.TOOL_EXEC_END) {
    const toolName = message.toolName ?? 'unknown';
    const textParts: string[] = [];
    for (const block of content) {
      if (block.text) {
        const truncated =
          block.text.length > 500
            ? block.text.slice(0, 500) + '...'
            : block.text;
        textParts.push(truncated);
      }
    }
    const errorTag = message.isError ? ' (ERROR)' : '';
    const output = textParts.length > 0 ? `: ${textParts.join('\n')}` : '';
    return `[Tool End] ${toolName}${errorTag}${output}`;
  }

  // Tool result
  if (type === MessageType.TOOL_RESULT) {
    const toolName = message.toolName ?? 'unknown';
    const textParts: string[] = [];
    for (const block of content) {
      if (block.text) textParts.push(block.text);
    }
    const errorTag = message.isError ? ' (ERROR)' : '';
    return `[Tool Result] ${toolName}${errorTag}: ${textParts.join('\n')}`;
  }

  // Stream delta
  if (type === MessageType.STREAM_DELTA) {
    const textParts: string[] = [];
    for (const block of content) {
      if (block.text) textParts.push(block.text);
    }
    if (textParts.length === 0) return null;
    // Stream deltas are typically rendered inline without a prefix
    return textParts.join('');
  }

  // Result messages
  if (type === MessageType.RESULT) {
    const parts: string[] = ['[Result]'];
    if (message.resultText) {
      parts.push(message.resultText);
    }
    if (message.durationMs) {
      parts.push(`(${(message.durationMs / 1000).toFixed(1)}s)`);
    }
    if (message.numTurns) {
      parts.push(`${message.numTurns} turns`);
    }
    return parts.join(' ');
  }

  // System messages with content
  if (type === MessageType.SYSTEM) {
    const textParts: string[] = [];
    for (const block of content) {
      if (block.text) textParts.push(block.text);
    }
    if (textParts.length === 0) return null;
    const errorTag = message.isError ? ' (ERROR)' : '';
    return `[System${errorTag}] ${textParts.join('\n')}`;
  }

  // Agent lifecycle events
  if (type === MessageType.AGENT_START) {
    return '[Agent Start]';
  }
  if (type === MessageType.AGENT_END) {
    return '[Agent End]';
  }
  if (type === MessageType.TURN_START) {
    return '[Turn Start]';
  }
  if (type === MessageType.TURN_END) {
    return '[Turn End]';
  }

  return null;
}

// =============================================================================
// CLIAgent
// =============================================================================

/**
 * High-level agent that wraps a backend with session tracking and logging.
 *
 * CLIAgent is the primary interface for running agent tasks. It:
 * - Selects and configures the appropriate backend
 * - Manages prompt length validation
 * - Records session usage
 * - Provides message logging and formatting
 */
export class CLIAgent extends Agent {
  session: LLMSession;
  backend: AgentBackend;
  cwd: string;

  private _maxPromptLength: number;
  private _onMessage?: (message: Message) => void;
  private _logMessages: boolean;

  constructor(opts: {
    prompt: string;
    session: LLMSession;
    backend: AgentBackend;
    cwd: string;
    mode?: AgentMode;
    maxPromptLength?: number;
    onMessage?: (message: Message) => void;
    logMessages?: boolean;
  }) {
    super(opts.prompt, opts.mode ?? AgentMode.READ);
    this.session = opts.session;
    this.backend = opts.backend;
    this.cwd = opts.cwd;
    this._maxPromptLength = opts.maxPromptLength ?? 100_000;
    this._onMessage = opts.onMessage;
    this._logMessages = opts.logMessages ?? false;
  }

  /**
   * Run the agent.
   *
   * 1. Validates prompt length
   * 2. Executes the backend
   * 3. Records session usage
   * 4. Returns the result
   */
  run(): AgentResult {
    // Validate prompt length
    if (this.prompt.length > this._maxPromptLength) {
      console.warn(
        `Warning: Prompt length (${this.prompt.length}) exceeds max (${this._maxPromptLength}). Truncating.`,
      );
      this.prompt = this.prompt.slice(0, this._maxPromptLength);
    }

    // Message callback wrapper that adds logging
    const messageCallback = (message: Message): void => {
      if (this._logMessages) {
        const formatted = formatMessageForConsole(message);
        if (formatted) {
          console.log(formatted);
        }
      }
      if (this._onMessage) {
        this._onMessage(message);
      }
    };

    // Execute the backend
    const result = this.backend.execute(
      this.prompt,
      this.cwd,
      this.mode,
      messageCallback,
    );

    // Record usage in session
    this.session.record(result.sessionUsage ?? null);

    return result;
  }
}

// =============================================================================
// Backward Compatibility
// =============================================================================

/**
 * Backward-compatible alias for CLIAgent.
 */
export class BaseAgent extends CLIAgent {}
