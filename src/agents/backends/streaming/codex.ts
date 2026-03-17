/**
 * Codex streaming backend.
 * TypeScript port of agents/backends/streaming/codex.py.
 *
 * Drives the `codex` CLI as a subprocess, parsing its JSON stream output
 * into unified Message objects.
 */

import { AgentMode } from '../../base';
import { parseCodexStream, iterCodexStream } from '../../messages/codex';
import type { Message } from '../../messages/types';
import { AgentStreamingBackend } from './base';

export class CodexBackend extends AgentStreamingBackend {
  static EXECUTABLE = 'codex';

  /**
   * Build the CLI command for executing Codex.
   *
   * Format: codex exec --json --skip-git-repo-check [--yolo] [extra_args...] -
   *
   * The trailing `-` tells codex to read the prompt from stdin.
   */
  buildCommand(mode: AgentMode): string[] {
    const mergedArgs = { ...this.config, ...this.cliArgs };
    const executable =
      (mergedArgs.executable as string) ?? CodexBackend.EXECUTABLE;

    const cmd: string[] = [
      executable,
      'exec',
      '--json',
      '--skip-git-repo-check',
    ];

    // In WRITE mode, add --yolo to skip confirmation prompts
    if (mode === AgentMode.WRITE) {
      cmd.push('--yolo');
    }

    // Append any extra_args from config/cli_args
    const extraArgs = mergedArgs.extra_args;
    if (Array.isArray(extraArgs)) {
      for (const arg of extraArgs) {
        cmd.push(String(arg));
      }
    } else if (typeof extraArgs === 'string' && extraArgs) {
      cmd.push(...extraArgs.split(/\s+/));
    }

    // Read prompt from stdin
    cmd.push('-');

    return cmd;
  }

  /**
   * Parse completed process output into unified messages.
   */
  parseOutput(stdout: string, _stderr: string): Message[] {
    return parseCodexStream(stdout);
  }

  /**
   * Iterate over a stream, yielding messages as they arrive.
   */
  *iterStream(stream: import('stream').Readable): Generator<Message> {
    // Read buffered data synchronously if available
    const lines: string[] = [];
    let chunk: Buffer | string | null;
    while ((chunk = stream.read()) !== null) {
      const text = typeof chunk === 'string' ? chunk : chunk.toString('utf-8');
      lines.push(...text.split('\n'));
    }

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      try {
        const data = JSON.parse(line) as Record<string, unknown>;
        // Inline the sync conversion logic from parseCodexStream
        const { convertEventMsgToMessage } = require('../../messages/codex');

        let eventMsg: Record<string, unknown>;
        let raw: Record<string, unknown>;
        if ('id' in data && 'msg' in data) {
          eventMsg = data.msg as Record<string, unknown>;
          raw = data;
        } else {
          eventMsg = data;
          raw = data;
        }

        const message = convertEventMsgToMessage(eventMsg, raw);
        yield message;
      } catch {
        continue;
      }
    }
  }
}
