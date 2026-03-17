/**
 * LLMSession: Unified token tracking for CLIAgent sessions.
 * TypeScript port of llm_lib/session.py
 *
 * An LLMSession accumulates Usage from one or more agent runs,
 * providing a single point to query total token consumption.
 */

import { Usage } from './types';

export enum BackendType {
  CODEX = 'codex',
  CLAUDE = 'claude',
  PI_AGENT = 'pi_agent',
}

export class LLMSession {
  readonly backend: BackendType;
  readonly label: string;
  private _usage: Usage;
  private _runCount: number;
  private _history: Usage[];

  constructor(backend: BackendType, label: string = '') {
    this.backend = backend;
    this.label = label;
    this._usage = new Usage();
    this._runCount = 0;
    this._history = [];
  }

  /**
   * Record usage from a completed agent run.
   *
   * If usage is null (e.g., the agent errored before producing usage),
   * the run is still counted but no tokens are added.
   */
  record(usage: Usage | null): void {
    this._runCount += 1;
    if (usage !== null) {
      this._usage = this._usage.add(usage);
      this._history.push(usage);
    }
  }

  /** Accumulated usage across all recorded runs. */
  get totalUsage(): Usage {
    return this._usage;
  }

  /** Number of agent runs recorded (including those with no usage). */
  get runCount(): number {
    return this._runCount;
  }

  /** Per-run usage entries (only runs that produced usage). */
  get history(): Usage[] {
    return [...this._history];
  }
}
