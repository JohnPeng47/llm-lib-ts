import { describe, it, expect } from 'vitest';
import { validateToolCall, validateToolArguments } from '../../../src/utils/validation';
import type { Tool, ToolCall } from '../../../src/types';

const tools: Tool[] = [
  {
    name: 'bash',
    description: 'Run a bash command',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'The command to run' },
      },
      required: ['command'],
    },
  },
  {
    name: 'read',
    description: 'Read a file',
    parameters: {
      type: 'object',
      properties: {
        file_path: { type: 'string', description: 'Path to the file' },
      },
      required: ['file_path'],
    },
  },
];

function makeToolCall(name: string, args: Record<string, unknown>): ToolCall {
  return {
    type: 'toolCall',
    id: 'tc_test_1',
    name,
    arguments: args,
  };
}

describe('validateToolCall', () => {
  it('finds the correct tool and validates', () => {
    const tc = makeToolCall('bash', { command: 'ls -la' });
    const result = validateToolCall(tools, tc);
    expect(result.command).toBe('ls -la');
  });

  it('throws for unknown tool name', () => {
    const tc = makeToolCall('unknown_tool', { foo: 'bar' });
    expect(() => validateToolCall(tools, tc)).toThrow('Tool "unknown_tool" not found');
  });

  it('validates with the read tool', () => {
    const tc = makeToolCall('read', { file_path: '/tmp/test.txt' });
    const result = validateToolCall(tools, tc);
    expect(result.file_path).toBe('/tmp/test.txt');
  });
});

describe('validateToolArguments', () => {
  it('validates valid arguments', () => {
    const tc = makeToolCall('bash', { command: 'echo hello' });
    const result = validateToolArguments(tools[0], tc);
    expect(result.command).toBe('echo hello');
  });

  it('throws for missing required field', () => {
    const tc = makeToolCall('bash', {});
    expect(() => validateToolArguments(tools[0], tc)).toThrow('required field missing');
  });

  it('throws for wrong type', () => {
    const tc = makeToolCall('bash', { command: 123 });
    expect(() => validateToolArguments(tools[0], tc)).toThrow('expected string, got number');
  });

  it('allows extra fields', () => {
    const tc = makeToolCall('bash', { command: 'ls', extra_field: true });
    const result = validateToolArguments(tools[0], tc);
    expect(result.command).toBe('ls');
    expect(result.extra_field).toBe(true);
  });
});
