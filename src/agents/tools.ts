/**
 * Standard tools for the in-process agent loop.
 *
 * TypeScript port of agents/tools.py.
 * Provides Bash, Write, and Read tools that mirror the capabilities
 * available in Claude Code's CLI agent.
 */

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import type { AgentTool, AgentToolResult, AgentToolUpdateCallback } from './agent-types';

// =============================================================================
// Bash Tool
// =============================================================================

export class BashTool implements AgentTool {
  name = 'bash';
  description = 'Execute a bash command in the shell and return its output.';
  parameters: Record<string, unknown> = {
    type: 'object',
    properties: {
      command: {
        type: 'string',
        description: 'The bash command to execute',
      },
    },
    required: ['command'],
  };
  label = 'Bash';

  private _cwd: string;
  private _timeout: number;

  constructor(cwd = '.', timeout = 120) {
    this._cwd = cwd;
    this._timeout = timeout;
  }

  async execute(
    _toolCallId: string,
    params: Record<string, unknown>,
    _onUpdate?: AgentToolUpdateCallback,
  ): Promise<AgentToolResult> {
    const command = (params.command as string) ?? '';
    if (!command) {
      return {
        content: [{ type: 'text' as const, text: 'Error: no command provided' }],
      };
    }

    try {
      const result = execSync(command, {
        cwd: this._cwd,
        timeout: this._timeout * 1000,
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
      });

      let output = result || '(no output)';
      if (output.length > 50000) {
        output = output.slice(0, 50000) + '\n... (truncated)';
      }

      return {
        content: [{ type: 'text' as const, text: output }],
      };
    } catch (err: unknown) {
      const execErr = err as {
        stdout?: string;
        stderr?: string;
        status?: number;
        message?: string;
      };

      if (execErr.stdout !== undefined || execErr.stderr !== undefined) {
        const parts: string[] = [];
        if (execErr.stdout) parts.push(execErr.stdout);
        if (execErr.stderr) parts.push(`STDERR:\n${execErr.stderr}`);
        if (execErr.status !== undefined && execErr.status !== 0) {
          parts.push(`Exit code: ${execErr.status}`);
        }
        let output = parts.length > 0 ? parts.join('\n') : '(no output)';
        if (output.length > 50000) {
          output = output.slice(0, 50000) + '\n... (truncated)';
        }
        return {
          content: [{ type: 'text' as const, text: output }],
        };
      }

      if (execErr.message?.includes('TIMEOUT')) {
        return {
          content: [
            {
              type: 'text' as const,
              text: `Command timed out after ${this._timeout}s`,
            },
          ],
        };
      }

      return {
        content: [
          {
            type: 'text' as const,
            text: `Error executing command: ${execErr.message}`,
          },
        ],
      };
    }
  }
}

// =============================================================================
// Write Tool
// =============================================================================

export class WriteTool implements AgentTool {
  name = 'write';
  description = "Write content to a file, creating it if it doesn't exist.";
  parameters: Record<string, unknown> = {
    type: 'object',
    properties: {
      file_path: {
        type: 'string',
        description: 'Path to the file to write',
      },
      content: {
        type: 'string',
        description: 'Content to write to the file',
      },
    },
    required: ['file_path', 'content'],
  };
  label = 'Write';

  private _cwd: string;

  constructor(cwd = '.') {
    this._cwd = cwd;
  }

  async execute(
    _toolCallId: string,
    params: Record<string, unknown>,
    _onUpdate?: AgentToolUpdateCallback,
  ): Promise<AgentToolResult> {
    const filePath = (params.file_path as string) ?? '';
    const content = (params.content as string) ?? '';

    if (!filePath) {
      return {
        content: [
          { type: 'text' as const, text: 'Error: no file_path provided' },
        ],
      };
    }

    try {
      const resolvedPath = path.isAbsolute(filePath)
        ? filePath
        : path.join(this._cwd, filePath);

      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
      fs.writeFileSync(resolvedPath, content, 'utf-8');

      return {
        content: [
          {
            type: 'text' as const,
            text: `Wrote ${content.length} chars to ${resolvedPath}`,
          },
        ],
      };
    } catch (err) {
      return {
        content: [
          {
            type: 'text' as const,
            text: `Error writing file: ${(err as Error).message}`,
          },
        ],
      };
    }
  }
}

// =============================================================================
// Read Tool
// =============================================================================

export class ReadTool implements AgentTool {
  name = 'read';
  description = 'Read the contents of a file.';
  parameters: Record<string, unknown> = {
    type: 'object',
    properties: {
      file_path: {
        type: 'string',
        description: 'Path to the file to read',
      },
    },
    required: ['file_path'],
  };
  label = 'Read';

  private _cwd: string;

  constructor(cwd = '.') {
    this._cwd = cwd;
  }

  async execute(
    _toolCallId: string,
    params: Record<string, unknown>,
    _onUpdate?: AgentToolUpdateCallback,
  ): Promise<AgentToolResult> {
    const filePath = (params.file_path as string) ?? '';

    if (!filePath) {
      return {
        content: [
          { type: 'text' as const, text: 'Error: no file_path provided' },
        ],
      };
    }

    try {
      const resolvedPath = path.isAbsolute(filePath)
        ? filePath
        : path.join(this._cwd, filePath);

      if (!fs.existsSync(resolvedPath)) {
        return {
          content: [
            {
              type: 'text' as const,
              text: `File not found: ${resolvedPath}`,
            },
          ],
        };
      }

      let content = fs.readFileSync(resolvedPath, 'utf-8');
      if (content.length > 50000) {
        content = content.slice(0, 50000) + '\n... (truncated)';
      }

      return {
        content: [{ type: 'text' as const, text: content }],
      };
    } catch (err) {
      return {
        content: [
          {
            type: 'text' as const,
            text: `Error reading file: ${(err as Error).message}`,
          },
        ],
      };
    }
  }
}

// =============================================================================
// Factory
// =============================================================================

/**
 * Create the standard set of tools for the agent loop.
 */
export function createDefaultTools(
  cwd = '.',
  timeout = 120,
): AgentTool[] {
  return [
    new BashTool(cwd, timeout),
    new WriteTool(cwd),
    new ReadTool(cwd),
  ];
}
