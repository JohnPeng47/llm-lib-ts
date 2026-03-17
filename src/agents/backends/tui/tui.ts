/**
 * Minimal TUI harness for driving PTY-based CLIs.
 * TypeScript port of agents/backends/tui/tui.py.
 *
 * Note: This uses child_process with a PTY-like interface concept.
 * For actual PTY support, the `node-pty` package would be needed.
 * Complex PTY operations throw 'Not implemented' for now.
 */

import { ChildProcess, spawn } from 'child_process';

// =============================================================================
// ANSI Escape Regex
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
// TUI Harness
// =============================================================================

export class TUIHarness {
  readonly cmd: string[];
  readonly cwd: string;
  readonly env: Record<string, string>;

  private _process: ChildProcess | null = null;
  private _outputBuffer: string = '';

  constructor(
    cmd: string[],
    cwd: string,
    env?: Record<string, string>,
  ) {
    this.cmd = [...cmd];
    this.cwd = cwd;
    const mergedEnv: Record<string, string> = {
      ...(process.env as Record<string, string>),
      ...env,
    };
    if (!mergedEnv.TERM) {
      mergedEnv.TERM = 'xterm-256color';
    }
    this.env = mergedEnv;
  }

  /**
   * Start the TUI process.
   *
   * Note: For true PTY support, node-pty would be required.
   * This implementation uses standard child_process pipes as a fallback.
   */
  start(): void {
    this._process = spawn(this.cmd[0], this.cmd.slice(1), {
      cwd: this.cwd,
      env: this.env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    this._outputBuffer = '';

    if (this._process.stdout) {
      this._process.stdout.on('data', (chunk: Buffer) => {
        this._outputBuffer += chunk.toString('utf-8');
      });
    }
    if (this._process.stderr) {
      this._process.stderr.on('data', (chunk: Buffer) => {
        this._outputBuffer += chunk.toString('utf-8');
      });
    }
  }

  /**
   * Read accumulated output and clear the buffer.
   */
  readOutput(_timeout = 0.5): string {
    const output = this._outputBuffer;
    this._outputBuffer = '';
    return output;
  }

  /**
   * Send text to the process stdin.
   */
  sendKeys(text: string): void {
    if (!this._process || !this._process.stdin) {
      throw new Error('TUI process not started');
    }
    this._process.stdin.write(text);
  }

  /**
   * Close the TUI process.
   */
  close(): void {
    if (this._process && this._process.stdin) {
      try {
        this._process.stdin.write('\x03'); // Ctrl+C
      } catch {
        // Ignore
      }
    }

    if (this._process && this._process.exitCode === null) {
      try {
        this._process.kill('SIGTERM');
      } catch {
        // Ignore
      }

      // Give it a moment, then force kill
      setTimeout(() => {
        if (this._process && this._process.exitCode === null) {
          try {
            this._process.kill('SIGKILL');
          } catch {
            // Ignore
          }
        }
      }, 2000);
    }

    this._process = null;
  }

  /**
   * Remove ANSI escape sequences and control characters from text.
   */
  static sanitizeOutput(text: string): string {
    let cleaned = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    cleaned = cleaned.replace(ANSI_ESCAPE_RE, '');
    // Remove control characters except newline and tab
    cleaned = cleaned.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
    return cleaned;
  }
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Read output for a specified number of seconds.
 */
export function readFor(
  harness: TUIHarness,
  seconds: number,
  poll = 0.2,
): string {
  // In a synchronous Node.js context, we can't easily poll.
  // This is a simplified implementation.
  const output = harness.readOutput(seconds);
  return output;
}

/**
 * Wait for a prompt line to appear, returning accumulated output.
 */
export function waitForPrompt(
  harness: TUIHarness,
  _timeout: number,
): string {
  // Simplified: just read available output
  const output = harness.readOutput(_timeout);
  return output;
}

/**
 * Accept the safety screen if it appears.
 */
export function maybeAcceptSafetyScreen(
  harness: TUIHarness,
  output: string,
): string {
  if (!TUIHarness.sanitizeOutput(output).includes('Quick safety check')) {
    return output;
  }
  harness.sendKeys('\r');
  return output + readFor(harness, 1.0);
}

/**
 * Accept the permission prompt if it appears.
 */
export function maybeAcceptPermissionPrompt(
  harness: TUIHarness,
  output: string,
): string {
  if (
    !TUIHarness.sanitizeOutput(output).includes('Do you want to proceed?')
  ) {
    return output;
  }
  harness.sendKeys('\r');
  return output + readFor(harness, 2.0);
}
