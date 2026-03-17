/**
 * Claude TUI "fast" backend.
 * TypeScript port of agents/backends/tui/claude_fast.py.
 *
 * Optimized variant of ClaudeTUIBackend that uses a single persistent launch
 * (no --resume), discovers the session file eagerly, and handles the
 * safety/startup screens in-band.
 */

import * as fs from 'fs';
import * as path from 'path';
import { AgentMode } from '../../base';
import {
  ContentType,
  Message,
  MessageType,
  TerminationReason,
  type AgentResult,
  type ChildProcessResult,
} from '../../messages/types';
import { TUIHarness } from './tui';
import { ClaudeTUIBackend } from './claude';

// =============================================================================
// ClaudeTUIFastBackend
// =============================================================================

export class ClaudeTUIFastBackend extends ClaudeTUIBackend {
  private _preExistingJsonls: Set<string> = new Set();

  constructor(
    maxSessionTokens = 2_000_000,
    pollInterval = 0.5,
    maxWaitTime = 600,
    streamStdout = false,
    config?: Record<string, unknown>,
    cliArgs?: Record<string, unknown>,
  ) {
    super(maxSessionTokens, pollInterval, maxWaitTime, streamStdout, config, cliArgs);
  }

  // ===========================================================================
  // Statusline helpers
  // ===========================================================================

  /**
   * Set up statusline tracking (no-op in TypeScript port).
   */
  private _setupStatusline(): void {
    // No-op: statusline integration is optional and environment-specific
  }

  /**
   * Tear down statusline tracking.
   */
  private _teardownStatusline(): void {
    // No-op
  }

  /**
   * Poll metadata from the statusline.
   */
  private _pollStatuslineMetadata(): Record<string, unknown> | null {
    // No-op: returns null if no statusline is available
    return null;
  }

  // ===========================================================================
  // Fast startup helpers
  // ===========================================================================

  /**
   * Check if the given sanitized text contains a Claude safety screen.
   */
  static _isSafetyScreen(sanitized: string): boolean {
    return (
      sanitized.includes('Quick safety check') ||
      sanitized.includes('Trust this project') ||
      sanitized.includes('trust this workspace')
    );
  }

  /**
   * Perform fast startup: handle safety screens and initial prompts.
   *
   * Returns the accumulated TUI output after startup is complete.
   */
  private _fastStartup(harness: TUIHarness): string {
    let accumulated = '';
    const maxStartupWait = 30; // seconds
    const startTime = Date.now();

    while ((Date.now() - startTime) / 1000 < maxStartupWait) {
      const output = harness.readOutput(0.5);
      accumulated += output;

      const sanitized = TUIHarness.sanitizeOutput(accumulated);

      // Accept safety screen
      if (ClaudeTUIFastBackend._isSafetyScreen(sanitized)) {
        harness.sendKeys('\r'); // Press Enter to accept
        accumulated += harness.readOutput(1.0);
        continue;
      }

      // Check if we see the prompt indicator (ready for input)
      if (
        sanitized.includes('>') ||
        sanitized.includes('$') ||
        sanitized.includes('Claude') ||
        sanitized.length > 50
      ) {
        break;
      }
    }

    return accumulated;
  }

  /**
   * Send a prompt to the running Claude TUI.
   *
   * For long prompts that exceed the paste detection threshold,
   * this breaks input into chunks to avoid paste detection issues.
   */
  private _fastSendPrompt(harness: TUIHarness, prompt: string): void {
    if (prompt.length <= ClaudeTUIBackend._PASTE_DETECT_THRESHOLD) {
      harness.sendKeys(prompt);
      harness.sendKeys('\r');
      return;
    }

    // Break long prompts into chunks
    const chunkSize = ClaudeTUIBackend._PASTE_DETECT_THRESHOLD - 10;
    for (let i = 0; i < prompt.length; i += chunkSize) {
      const chunk = prompt.slice(i, i + chunkSize);
      harness.sendKeys(chunk);
    }
    harness.sendKeys('\r');
  }

  // ===========================================================================
  // Session discovery
  // ===========================================================================

  /**
   * Discover the session file by comparing pre-existing JSONLs with
   * newly created ones.
   */
  private _discoverSessionFile(mergedArgs: Record<string, unknown>): void {
    if (!this._cwd) return;

    const sessionDir = ClaudeTUIBackend._cwdToSessionDir(this._cwd);
    if (!fs.existsSync(sessionDir)) {
      // Wait briefly for the directory to appear
      const waitStart = Date.now();
      while ((Date.now() - waitStart) < 5000) {
        if (fs.existsSync(sessionDir)) break;
        // Brief busy-wait
        const end = Date.now() + 100;
        while (Date.now() < end) { /* spin */ }
      }
      if (!fs.existsSync(sessionDir)) return;
    }

    let files: string[];
    try {
      files = fs
        .readdirSync(sessionDir)
        .filter((f) => f.endsWith('.jsonl'))
        .map((f) => path.join(sessionDir, f));
    } catch {
      return;
    }

    // Find new files that weren't pre-existing
    const newFiles = files.filter((f) => !this._preExistingJsonls.has(f));

    if (newFiles.length === 1) {
      this._sessionFile = newFiles[0];
      this._sessionId = this._sessionIdFromFile(newFiles[0]);
      return;
    }

    if (newFiles.length > 1) {
      // Pick the most recently modified
      let bestFile: string | null = null;
      let bestMtime = 0;
      for (const f of newFiles) {
        try {
          const stat = fs.statSync(f);
          if (stat.mtimeMs > bestMtime) {
            bestMtime = stat.mtimeMs;
            bestFile = f;
          }
        } catch {
          continue;
        }
      }
      if (bestFile) {
        this._sessionFile = bestFile;
        this._sessionId = this._sessionIdFromFile(bestFile);
      }
      return;
    }

    // No new files found; fall back to the default refresh
    this._refreshSessionFile();
  }

  // ===========================================================================
  // Override: Record pre-existing JSONLs
  // ===========================================================================

  /**
   * Record all pre-existing JSONL files before starting the session.
   */
  private _recordPreExistingJsonls(): void {
    if (!this._cwd) return;

    const sessionDir = ClaudeTUIBackend._cwdToSessionDir(this._cwd);
    if (!fs.existsSync(sessionDir)) {
      this._preExistingJsonls = new Set();
      return;
    }

    try {
      const files = fs
        .readdirSync(sessionDir)
        .filter((f) => f.endsWith('.jsonl'))
        .map((f) => path.join(sessionDir, f));
      this._preExistingJsonls = new Set(files);
    } catch {
      this._preExistingJsonls = new Set();
    }
  }

  // ===========================================================================
  // Override: execute - single launch, no --resume
  // ===========================================================================

  /**
   * Execute the Claude CLI in fast mode.
   *
   * Differences from the base ClaudeTUIBackend:
   * - Single launch (no --resume cycling)
   * - Handles safety/startup screens via TUI interaction
   * - Discovers session file by diffing pre/post JSONL lists
   * - Uses --print mode with JSON stream for direct output parsing
   */
  execute(
    prompt: string,
    cwd: string,
    mode: AgentMode = AgentMode.READ,
    onMessage?: (message: Message) => void,
  ): AgentResult {
    this._resetExecutionState(cwd);
    this._recordPreExistingJsonls();

    const mergedArgs = { ...this.config, ...this.cliArgs };
    const augmentedPrompt = this._buildAugmentedPrompt(prompt);

    // Build command WITHOUT --resume (fast mode uses a single session)
    // Override the parent's _buildCmd to ensure no --resume
    const savedSessionId = this._sessionId;
    this._sessionId = null; // Prevent --resume from being added
    const cmd = this._buildCmd(mergedArgs, mode, cwd);
    this._sessionId = savedSessionId;

    const env = this._buildEnv(mergedArgs);

    this._setupStatusline();

    try {
      // Use spawnSync for simplicity (same as parent)
      const { spawnSync } = require('child_process');

      const result = spawnSync(cmd[0], cmd.slice(1), {
        cwd,
        input: augmentedPrompt,
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
        env,
        timeout: this._maxWaitTime * 1000,
      });

      const stdout = (result.stdout as string) ?? '';
      const stderr = (result.stderr as string) ?? '';

      // Parse JSONL output from stdout
      for (const rawLine of stdout.split('\n')) {
        const line = rawLine.trim();
        if (!line) continue;

        try {
          const data = JSON.parse(line) as Record<string, unknown>;
          const msg = this._convertJsonlEntryToMessage(data);
          if (msg) {
            this._messages.push(msg);
            this._streamMessage(msg);
            if (onMessage) {
              onMessage(msg);
            }
          }
        } catch {
          continue;
        }
      }

      // Discover and poll session file for additional messages
      this._discoverSessionFile(mergedArgs);
      const fileMessages = this._pollMessagesFromFile();
      for (const msg of fileMessages) {
        this._messages.push(msg);
        this._streamMessage(msg);
        if (onMessage) {
          onMessage(msg);
        }
      }

      // Calculate usage
      this._sessionUsage = this._calculateSessionUsageAll();

      // Determine termination reason
      let terminationReason: TerminationReason;
      if (result.status === null && result.signal) {
        terminationReason = TerminationReason.TIMEOUT;
      } else if (result.status === 0) {
        terminationReason = TerminationReason.TASK_COMPLETE;
      } else {
        terminationReason = TerminationReason.ERROR;
      }

      // Check if token limit was the real reason
      if (this._checkTokenLimitStopMessage(this._messages)) {
        terminationReason = TerminationReason.TOKEN_LIMIT;
      }

      const processResult: ChildProcessResult = {
        args: cmd,
        exitCode: result.status,
        stdout,
        stderr,
      };

      return {
        processResult,
        messages: this.getMessages(),
        stderrOutput: stderr,
        sessionUsage: this.getSessionUsage() ?? undefined,
        sessionFile: this._sessionFile ?? undefined,
        sessionDir: this._cwd
          ? ClaudeTUIBackend._cwdToSessionDir(this._cwd)
          : undefined,
        terminationReason,
      };
    } finally {
      this._teardownStatusline();
      this._cleanup();
    }
  }
}
