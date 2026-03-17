/**
 * Pi streaming backend.
 * TypeScript port of agents/backends/streaming/pi.py.
 *
 * Drives the `pi` CLI as a subprocess, parsing its JSON stream output
 * into unified Message objects.
 */

import { AgentMode } from '../../base';
import { parsePiStreamUnified, iterPiStream } from '../../messages/pi';
import type { Message } from '../../messages/types';
import { AgentStreamingBackend } from './base';

export class PiBackend extends AgentStreamingBackend {
  static EXECUTABLE = 'pi';

  /**
   * Build the CLI command for executing Pi.
   *
   * Format: pi -p --mode json [--max-session-tokens N] [extra_args...] <prompt>
   */
  buildCommand(mode: AgentMode): string[] {
    const mergedArgs = { ...this.config, ...this.cliArgs };
    const executable =
      (mergedArgs.executable as string) ?? PiBackend.EXECUTABLE;

    const cmd: string[] = [executable, '-p', '--mode', 'json'];

    // Add max-session-tokens if specified
    const maxTokens =
      mergedArgs.max_session_tokens ?? mergedArgs.maxSessionTokens;
    if (maxTokens !== undefined && maxTokens !== null) {
      cmd.push('--max-session-tokens', String(maxTokens));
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

    // Add prompt as last arg
    const prompt = (mergedArgs.prompt as string) ?? '';
    if (prompt) {
      cmd.push(prompt);
    }

    return cmd;
  }

  /**
   * Parse completed process output into unified messages.
   */
  parseOutput(stdout: string, _stderr: string): Message[] {
    return parsePiStreamUnified(stdout);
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
    yield* iterPiStream(lines);
  }
}
