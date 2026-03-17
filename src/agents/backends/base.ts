/**
 * Base interface for agent backends.
 * TypeScript port of agents/backends/base.py.
 */

import type { Usage } from '../../types';
import type { AgentMode } from '../base';
import type { AgentResult, Message } from '../messages/types';

/**
 * Abstract base interface for all agent backends.
 *
 * This is the common interface that both streaming (CLI-based) and
 * TUI (PTY-driven) backends must implement. It provides methods
 * for accessing messages and session usage from agent executions.
 */
export abstract class AgentBackend {
  maxSessionTokens: number;
  config: Record<string, unknown>;
  cliArgs: Record<string, unknown>;
  protected _messages: Message[];
  protected _sessionUsage: Usage | null;

  constructor(
    maxSessionTokens = 2_000_000,
    config?: Record<string, unknown>,
    cliArgs?: Record<string, unknown>,
  ) {
    this.maxSessionTokens = maxSessionTokens;
    this.config = config ?? {};
    this.cliArgs = cliArgs ?? {};
    this._messages = [];
    this._sessionUsage = null;
  }

  /**
   * Execute the backend for one prompt.
   *
   * Implementations must populate `this._messages` and (when available)
   * `this._sessionUsage` for retrieval via `getMessages()` and
   * `getSessionUsage()`.
   */
  abstract execute(
    prompt: string,
    cwd: string,
    mode?: AgentMode,
    onMessage?: (message: Message) => void,
  ): AgentResult;

  /**
   * Retrieve messages from the last execution.
   */
  getMessages(): Message[] {
    return [...this._messages];
  }

  /**
   * Get token usage statistics for the session.
   */
  getSessionUsage(): Usage | null {
    return this._sessionUsage;
  }
}
