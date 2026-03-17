/**
 * Claude TUI backend.
 * TypeScript port of agents/backends/tui/claude.py.
 *
 * Drives the Claude CLI via a PTY/subprocess, polling its JSONL session file
 * for messages and managing the interactive session lifecycle.
 */

import { ChildProcess, spawn } from 'child_process';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Usage, Cost } from '../../../types';
import { AgentMode } from '../../base';
import { parseClaudeStream, parseMessage } from '../../messages/claude';
import type {
  LegacyMessage,
  AssistantMessage as LegacyAssistantMessage,
  ResultMessage,
  SystemMessage,
} from '../../messages/types';
import {
  ContentBlock,
  ContentType,
  Message,
  MessageType,
  TerminationReason,
  type AgentResult,
  type ChildProcessResult,
} from '../../messages/types';
import { AgentTUIBackend } from './base';
import { TUIHarness } from './tui';

// =============================================================================
// Constants
// =============================================================================

const ANSI_ESCAPE_RE = new RegExp(
  [
    '\x1B',
    '(?:',
    '[@-Z\\\\\\-_]',
    '|',
    '\\[',
    '[0-?]*',
    '[ -/]*',
    '[@-~]',
    '|',
    '\\]',
    '[^\x07\x1B]*',
    '(?:\x07|\x1B\\\\)',
    '|',
    '[PX^_]',
    '[^\x1B]*',
    '\x1B\\\\',
    ')',
  ].join(''),
  'g',
);

// =============================================================================
// ClaudeTUIBackend
// =============================================================================

export class ClaudeTUIBackend extends AgentTUIBackend {
  static EXECUTABLE = path.join(os.homedir(), '.local', 'bin', 'claude');

  static _SESSION_MTIME_EPS = 1.0;

  static _DEFAULT_ALLOWED_TOOLS = [
    'Agent',
    'Bash',
    'Edit',
    'Glob',
    'Grep',
    'LS',
    'MultiTool',
    'NotebookEdit',
    'Read',
    'Rename',
    'Snapshot',
    'TodoRead',
    'TodoWrite',
    'WebFetch',
    'WebSearch',
    'Write',
  ].join(',');

  static _TOKEN_LIMIT_STOP_PHRASE = 'TOKENLIMIT';

  static _PASTE_DETECT_THRESHOLD = 256;

  // Instance state
  protected _process: ChildProcess | null = null;
  protected _harness: TUIHarness | null = null;
  protected _cwd: string | null = null;
  protected _sessionFile: string | null = null;
  protected _sessionId: string | null = null;
  protected _sessionStartTime: number = 0;
  protected _tokenLimitStopRequested: boolean = false;
  protected _tokenLimitStopPrompt: string = '';
  protected _pollOffset: number = 0;

  // Configurable params
  protected _pollInterval: number;
  protected _maxWaitTime: number;
  protected _streamStdout: boolean;

  constructor(
    maxSessionTokens = 2_000_000,
    pollInterval = 0.5,
    maxWaitTime = 600,
    streamStdout = false,
    config?: Record<string, unknown>,
    cliArgs?: Record<string, unknown>,
  ) {
    super(maxSessionTokens, config, cliArgs);
    this._pollInterval = pollInterval;
    this._maxWaitTime = maxWaitTime;
    this._streamStdout = streamStdout;
  }

  // ===========================================================================
  // PTY / IO helpers
  // ===========================================================================

  /**
   * Read output from the TUI harness with a timeout.
   */
  protected _readOutput(timeout = 0.5): string {
    if (!this._harness) return '';
    return this._harness.readOutput(timeout);
  }

  /**
   * Send input text to the TUI process.
   */
  protected _sendInput(text: string): void {
    if (!this._harness) {
      throw new Error('TUI process not started');
    }
    this._harness.sendKeys(text);
  }

  /**
   * Strip ANSI escapes and control characters from raw buffer data.
   */
  protected _sanitizeTuiText(raw: string): string {
    return TUIHarness.sanitizeOutput(raw);
  }

  /**
   * Trace/debug output for diagnostics.
   */
  protected _traceOutput(label: string, text: string): void {
    if (process.env.CLAUDE_TUI_TRACE) {
      const truncated = text.length > 200 ? text.slice(0, 200) + '...' : text;
      console.error(`[claude-tui:${label}] ${truncated}`);
    }
  }

  // ===========================================================================
  // Session file management
  // ===========================================================================

  /**
   * Convert a working directory to the Claude session storage directory.
   *
   * Claude stores sessions in ~/.claude/projects/<sha256-of-cwd>/
   */
  static _cwdToSessionDir(cwd: string): string {
    const resolvedCwd = path.resolve(cwd);
    const hash = crypto
      .createHash('sha256')
      .update(resolvedCwd)
      .digest('hex')
      .slice(0, 16);
    return path.join(os.homedir(), '.claude', 'projects', hash);
  }

  /**
   * Extract session ID from a JSONL session file path.
   *
   * Session files are named like: <session-id>.jsonl
   */
  protected _sessionIdFromFile(file: string): string | null {
    const base = path.basename(file, '.jsonl');
    if (!base) return null;
    return base;
  }

  /**
   * Refresh the session file by finding the most recently modified JSONL
   * in the session directory.
   */
  protected _refreshSessionFile(): void {
    if (!this._cwd) return;

    const sessionDir = ClaudeTUIBackend._cwdToSessionDir(this._cwd);
    if (!fs.existsSync(sessionDir)) return;

    let files: string[];
    try {
      files = fs
        .readdirSync(sessionDir)
        .filter((f) => f.endsWith('.jsonl'))
        .map((f) => path.join(sessionDir, f));
    } catch {
      return;
    }

    if (files.length === 0) return;

    // Find the most recently modified file that was created after session start
    let bestFile: string | null = null;
    let bestMtime = 0;

    for (const f of files) {
      try {
        const stat = fs.statSync(f);
        const mtime = stat.mtimeMs / 1000;

        // Only consider files modified after session start (with epsilon)
        if (
          mtime >=
          this._sessionStartTime - ClaudeTUIBackend._SESSION_MTIME_EPS
        ) {
          if (mtime > bestMtime) {
            bestMtime = mtime;
            bestFile = f;
          }
        }
      } catch {
        continue;
      }
    }

    if (bestFile) {
      this._sessionFile = bestFile;
      this._sessionId = this._sessionIdFromFile(bestFile);
    }
  }

  /**
   * Ensure we have a session file, refreshing if needed.
   */
  protected _ensureSessionFile(): void {
    if (!this._sessionFile) {
      this._refreshSessionFile();
    }
  }

  // ===========================================================================
  // JSONL polling
  // ===========================================================================

  /**
   * Poll messages from the JSONL session file.
   *
   * Reads new lines from the file starting at _pollOffset,
   * parses each line as JSON, and converts to unified Messages.
   */
  protected _pollMessagesFromFile(): Message[] {
    this._ensureSessionFile();

    if (!this._sessionFile || !fs.existsSync(this._sessionFile)) {
      return [];
    }

    let content: string;
    try {
      content = fs.readFileSync(this._sessionFile, 'utf-8');
    } catch {
      return [];
    }

    // Only process new content from the offset
    if (this._pollOffset >= content.length) {
      return [];
    }

    const newContent = content.slice(this._pollOffset);
    this._pollOffset = content.length;

    const messages: Message[] = [];

    for (const rawLine of newContent.split('\n')) {
      const line = rawLine.trim();
      if (!line) continue;

      try {
        const data = JSON.parse(line) as Record<string, unknown>;
        const msg = this._convertJsonlEntryToMessage(data);
        if (msg) {
          messages.push(msg);
        }
      } catch {
        // Skip unparseable lines
        continue;
      }
    }

    return messages;
  }

  /**
   * Convert a single JSONL entry from the Claude session file to a Message.
   *
   * Claude JSONL entries have various formats:
   * - { type: "user", message: { ... } }
   * - { type: "assistant", message: { content: [...] } }
   * - { type: "result", ... }
   * - { type: "system", ... }
   */
  protected _convertJsonlEntryToMessage(
    data: Record<string, unknown>,
  ): Message | null {
    const entryType = data.type as string | undefined;
    if (!entryType) return null;

    try {
      if (entryType === 'user') {
        const messageData = data.message as Record<string, unknown>;
        const content =
          typeof messageData?.content === 'string'
            ? messageData.content
            : '';
        return {
          type: MessageType.USER,
          content: [{ type: ContentType.TEXT, text: content }],
          raw: data,
        };
      }

      if (entryType === 'assistant') {
        const messageData = data.message as Record<string, unknown>;
        if (!messageData) return null;

        const rawContent = messageData.content;
        const contentBlocks: ContentBlock[] = [];

        if (Array.isArray(rawContent)) {
          for (const block of rawContent) {
            const b = block as Record<string, unknown>;
            const blockType = b.type as string;

            if (blockType === 'text') {
              contentBlocks.push({
                type: ContentType.TEXT,
                text: (b.text as string) ?? '',
              });
            } else if (blockType === 'thinking') {
              contentBlocks.push({
                type: ContentType.THINKING,
                text: (b.thinking as string) ?? '',
              });
            } else if (blockType === 'tool_use') {
              contentBlocks.push({
                type: ContentType.TOOL_CALL,
                toolCallId: (b.id as string) ?? '',
                toolName: (b.name as string) ?? '',
                toolInput: (b.input as Record<string, unknown>) ?? {},
              });
            } else if (blockType === 'tool_result') {
              contentBlocks.push({
                type: ContentType.TOOL_RESULT,
                toolCallId: (b.tool_use_id as string) ?? '',
                text:
                  typeof b.content === 'string'
                    ? b.content
                    : JSON.stringify(b.content),
                isError: (b.is_error as boolean) ?? false,
              });
            }
          }
        }

        return {
          type: MessageType.ASSISTANT,
          content: contentBlocks,
          model: (messageData.model as string) ?? undefined,
          raw: data,
        };
      }

      if (entryType === 'result') {
        const resultText = (data.result as string) ?? undefined;
        const contentBlocks: ContentBlock[] = [];
        if (resultText) {
          contentBlocks.push({ type: ContentType.TEXT, text: resultText });
        }
        return {
          type: MessageType.RESULT,
          content: contentBlocks,
          resultText,
          durationMs: (data.duration_ms as number) ?? undefined,
          numTurns: (data.num_turns as number) ?? undefined,
          usage: (data.usage as Record<string, unknown>) ?? undefined,
          isError: (data.is_error as boolean) ?? false,
          raw: data,
        };
      }

      if (entryType === 'system') {
        return {
          type: MessageType.SYSTEM,
          content: [],
          raw: data,
        };
      }

      // Fallback for unknown types
      return {
        type: MessageType.SYSTEM,
        content: [],
        raw: data,
      };
    } catch {
      return null;
    }
  }

  // ===========================================================================
  // Usage calculation
  // ===========================================================================

  /**
   * Calculate cumulative session usage from all polled messages.
   */
  protected _calculateSessionUsageAll(): Usage | null {
    let totalUsage: Usage | null = null;

    for (const msg of this._messages) {
      if (msg.usage) {
        const u = msg.usage;
        const msgUsage = new Usage({
          input: (u.input as number) ?? (u.inputTokens as number) ?? 0,
          output: (u.output as number) ?? (u.outputTokens as number) ?? 0,
          cacheRead:
            (u.cacheRead as number) ?? (u.cacheReadTokens as number) ?? 0,
          cacheWrite:
            (u.cacheWrite as number) ?? (u.cacheWriteTokens as number) ?? 0,
          totalTokens:
            (u.totalTokens as number) ?? (u.total_tokens as number) ?? 0,
          cost: new Cost({
            total:
              (u.cost as number) ??
              (u.totalCostUsd as number) ??
              (u.total_cost_usd as number) ??
              0,
          }),
        });

        totalUsage = totalUsage ? totalUsage.add(msgUsage) : msgUsage;
      }

      // Also check for result messages with usage data
      if (msg.type === MessageType.RESULT && msg.raw) {
        const raw = msg.raw as Record<string, unknown>;
        const rawUsage = raw.usage as Record<string, unknown> | undefined;
        if (rawUsage) {
          const rUsage = new Usage({
            input:
              (rawUsage.input_tokens as number) ??
              (rawUsage.input as number) ??
              0,
            output:
              (rawUsage.output_tokens as number) ??
              (rawUsage.output as number) ??
              0,
            cacheRead:
              (rawUsage.cache_read_input_tokens as number) ??
              (rawUsage.cacheRead as number) ??
              0,
            cacheWrite:
              (rawUsage.cache_creation_input_tokens as number) ??
              (rawUsage.cacheWrite as number) ??
              0,
          });
          const costUsd = (raw.total_cost_usd as number) ?? 0;
          if (costUsd) {
            rUsage.cost = new Cost({ total: costUsd });
          }
          totalUsage = totalUsage ? totalUsage.add(rUsage) : rUsage;
        }
      }
    }

    return totalUsage;
  }

  // ===========================================================================
  // Token limit detection
  // ===========================================================================

  /**
   * Check if the session token limit has been exceeded based on usage.
   */
  protected _checkTokenLimitExceeded(): boolean {
    const usage = this._calculateSessionUsageAll();
    if (!usage) return false;
    return usage.totalTokens >= this.maxSessionTokens;
  }

  /**
   * Check if a "TOKENLIMIT" stop message was received in recent messages.
   */
  protected _checkTokenLimitStopMessage(messages: Message[]): boolean {
    for (const msg of messages) {
      if (msg.type === MessageType.ASSISTANT) {
        for (const block of msg.content) {
          if (
            block.type === ContentType.TEXT &&
            block.text?.includes(ClaudeTUIBackend._TOKEN_LIMIT_STOP_PHRASE)
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  // ===========================================================================
  // Termination detection
  // ===========================================================================

  /**
   * Check if a "result" message indicates the agent is done.
   */
  protected _checkIamdoneMessage(messages: Message[]): boolean {
    for (const msg of messages) {
      if (msg.type === MessageType.RESULT) {
        return true;
      }
    }
    return false;
  }

  /**
   * Check if the TUI is showing a permission prompt.
   */
  protected _checkPermissionPrompt(output: string): boolean {
    const sanitized = this._sanitizeTuiText(output);
    return (
      sanitized.includes('Do you want to proceed?') ||
      sanitized.includes('Allow once') ||
      sanitized.includes('permission')
    );
  }

  /**
   * Check all termination conditions.
   *
   * Returns [shouldTerminate, reason].
   */
  protected _checkTermination(): [boolean, string | null] {
    // Check if process has exited
    if (this._harness) {
      const output = this._readOutput(0.1);
      if (output) {
        this._traceOutput('poll', output);

        // Accept permission prompts automatically
        if (this._checkPermissionPrompt(output)) {
          this._sendInput('\r');
        }
      }
    }

    // Poll new messages from the session file
    const newMessages = this._pollMessagesFromFile();
    for (const msg of newMessages) {
      this._messages.push(msg);
      this._streamMessage(msg);
    }

    // Check for result/done message
    if (this._checkIamdoneMessage(newMessages)) {
      return [true, 'task_complete'];
    }

    // Check token limit
    if (this._checkTokenLimitExceeded()) {
      return [true, 'token_limit'];
    }

    // Check for token limit stop phrase
    if (this._checkTokenLimitStopMessage(newMessages)) {
      return [true, 'token_limit_stop'];
    }

    // Check process exit
    if (this._process && this._process.exitCode !== null) {
      return [true, 'process_exit'];
    }

    return [false, null];
  }

  // ===========================================================================
  // Prompt building
  // ===========================================================================

  /**
   * Build an augmented prompt that includes instructions for the agent
   * to emit a TOKENLIMIT message when nearing the token limit.
   */
  protected _buildAugmentedPrompt(prompt: string): string {
    const stopPhrase = ClaudeTUIBackend._TOKEN_LIMIT_STOP_PHRASE;

    const augmentation = [
      '',
      `IMPORTANT: If you are running low on context or tokens, `,
      `or if you believe you cannot complete the task within your remaining budget, `,
      `include the exact phrase "${stopPhrase}" in your response `,
      `and summarize your progress so far.`,
    ].join('');

    return prompt + augmentation;
  }

  /**
   * Build the command line arguments for launching Claude CLI.
   */
  protected _buildCmd(
    args: Record<string, unknown>,
    mode: AgentMode,
    cwd: string,
  ): string[] {
    const executable =
      (args.executable as string) ?? ClaudeTUIBackend.EXECUTABLE;

    const cmd: string[] = [executable];

    // Add --print for non-interactive mode
    cmd.push('--print');

    // Add --output-format json-stream for JSONL output
    cmd.push('--output-format', 'json-stream');

    // Set allowed tools
    const allowedTools =
      (args.allowed_tools as string) ??
      (args.allowedTools as string) ??
      ClaudeTUIBackend._DEFAULT_ALLOWED_TOOLS;
    cmd.push('--allowedTools', allowedTools);

    // In WRITE mode, add --dangerously-skip-permissions
    if (mode === AgentMode.WRITE) {
      cmd.push('--dangerously-skip-permissions');
    }

    // Add model if specified
    const model = (args.model as string) ?? undefined;
    if (model) {
      cmd.push('--model', model);
    }

    // Add --resume if we have an existing session
    if (this._sessionId) {
      cmd.push('--resume', this._sessionId);
    }

    // Add max tokens
    const maxTokens = args.max_tokens ?? args.maxTokens;
    if (maxTokens !== undefined && maxTokens !== null) {
      cmd.push('--max-tokens', String(maxTokens));
    }

    // Append any extra_args
    const extraArgs = args.extra_args;
    if (Array.isArray(extraArgs)) {
      for (const arg of extraArgs) {
        cmd.push(String(arg));
      }
    } else if (typeof extraArgs === 'string' && extraArgs) {
      cmd.push(...extraArgs.split(/\s+/));
    }

    return cmd;
  }

  /**
   * Build environment variables for the Claude CLI process.
   */
  protected _buildEnv(args: Record<string, unknown>): Record<string, string> {
    const env: Record<string, string> = {
      ...(process.env as Record<string, string>),
    };

    // Set TERM for TUI
    if (!env.TERM) {
      env.TERM = 'xterm-256color';
    }

    // Pass through API keys
    const apiKey = args.api_key ?? args.apiKey;
    if (typeof apiKey === 'string') {
      env.ANTHROPIC_API_KEY = apiKey;
    }

    // Disable color if requested
    if (args.no_color || args.noColor) {
      env.NO_COLOR = '1';
    }

    return env;
  }

  // ===========================================================================
  // Streaming
  // ===========================================================================

  /**
   * Stream a message to stdout if streaming is enabled.
   */
  protected _streamMessage(msg: Message): void {
    if (!this._streamStdout) return;

    for (const block of msg.content) {
      if (block.type === ContentType.TEXT && block.text) {
        process.stdout.write(block.text);
      } else if (block.type === ContentType.THINKING && block.text) {
        process.stdout.write(`[thinking] ${block.text}`);
      }
    }
  }

  // ===========================================================================
  // Cleanup
  // ===========================================================================

  /**
   * Clean up the TUI process and resources.
   */
  protected _cleanup(): void {
    if (this._harness) {
      try {
        this._harness.close();
      } catch {
        // Ignore cleanup errors
      }
      this._harness = null;
    }

    if (this._process) {
      try {
        if (this._process.exitCode === null) {
          this._process.kill('SIGTERM');
        }
      } catch {
        // Ignore
      }
      this._process = null;
    }
  }

  /**
   * Reset execution state for a new run.
   */
  protected _resetExecutionState(cwd: string): void {
    this._cwd = cwd;
    this._sessionFile = null;
    this._sessionId = null;
    this._sessionStartTime = Date.now() / 1000;
    this._tokenLimitStopRequested = false;
    this._tokenLimitStopPrompt = '';
    this._pollOffset = 0;
    this._messages = [];
    this._sessionUsage = null;
    this._process = null;
    this._harness = null;
  }

  // ===========================================================================
  // Main execute
  // ===========================================================================

  /**
   * Execute the Claude CLI backend for one prompt.
   *
   * This manages the full lifecycle:
   * 1. Build command and environment
   * 2. Launch the process
   * 3. Feed the prompt
   * 4. Poll for messages from the JSONL session file
   * 5. Detect termination conditions
   * 6. Return aggregated results
   */
  execute(
    prompt: string,
    cwd: string,
    mode: AgentMode = AgentMode.READ,
    onMessage?: (message: Message) => void,
  ): AgentResult {
    this._resetExecutionState(cwd);

    const mergedArgs = { ...this.config, ...this.cliArgs };
    const augmentedPrompt = this._buildAugmentedPrompt(prompt);
    const cmd = this._buildCmd(mergedArgs, mode, cwd);
    const env = this._buildEnv(mergedArgs);

    // For --print mode, we can use subprocess directly
    // Feed prompt via stdin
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

    // Parse JSONL output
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

    // Also try polling from session file for any messages not in stdout
    this._refreshSessionFile();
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
  }
}
