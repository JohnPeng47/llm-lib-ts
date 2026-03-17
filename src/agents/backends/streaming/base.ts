/**
 * Streaming (subprocess) backend base classes.
 * TypeScript port of agents/backends/streaming/base.py.
 */

import { spawnSync } from 'child_process';
import type { Readable } from 'stream';
import { AgentMode } from '../../base';
import { AgentBackend } from '../base';
import {
  ContentType,
  MessageType,
  TerminationReason,
  type AgentResult,
  type ChildProcessResult,
  type ContentBlock,
  type Message,
} from '../../messages/types';

/**
 * Base class for CLI/subprocess-based streaming backends.
 *
 * Subclasses implement command construction and output parsing/streaming.
 */
export abstract class AgentStreamingBackend extends AgentBackend {
  /**
   * Build the CLI command to execute.
   */
  abstract buildCommand(mode: AgentMode): string[];

  /**
   * Parse completed process output into messages.
   */
  abstract parseOutput(stdout: string, stderr: string): Message[];

  /**
   * Iterate over a stream, yielding messages as they arrive.
   * Default implementation: no streaming; subclasses may override.
   */
  *iterStream(_stream: Readable): Generator<Message> {
    // Default no-op
    return;
  }

  /**
   * Execute the backend for one prompt.
   *
   * Uses child_process.spawnSync for simplicity. For real-time streaming,
   * subclasses should override with spawn + threading.
   */
  execute(
    prompt: string,
    cwd: string,
    mode: AgentMode = AgentMode.READ,
    onMessage?: (message: Message) => void,
  ): AgentResult {
    this._messages = [];
    this._sessionUsage = null;

    // Make prompt available for backends that build it into argv
    this.cliArgs = { ...this.cliArgs, prompt };

    const args = this.buildCommand(mode);

    const result = spawnSync(args[0], args.slice(1), {
      cwd,
      input: prompt.trim(),
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const stdout = (result.stdout as string) ?? '';
    const stderr = (result.stderr as string) ?? '';

    // Parse output into messages
    this._messages = this.parseOutput(stdout, stderr);

    // Notify callback for each message
    if (onMessage) {
      for (const msg of this._messages) {
        onMessage(msg);
      }
    }

    // Surface stderr as a system error message
    if (stderr.trim()) {
      const stderrMsg: Message = {
        type: MessageType.SYSTEM,
        content: [
          { type: ContentType.TEXT, text: stderr.trim() } as ContentBlock,
        ],
        isError: true,
      };
      this._messages.push(stderrMsg);
    }

    const terminationReason: TerminationReason =
      result.status === 0
        ? TerminationReason.PROCESS_EXIT
        : TerminationReason.ERROR;

    const processResult: ChildProcessResult = {
      args,
      exitCode: result.status,
      stdout,
      stderr,
    };

    return {
      processResult,
      messages: this.getMessages(),
      stderrOutput: stderr,
      sessionUsage: this.getSessionUsage() ?? undefined,
      terminationReason,
    };
  }
}
