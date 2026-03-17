import { describe, it, expect } from 'vitest';
import { AgentBackend } from '../../../src/agents/backends/base';
import type { AgentMode } from '../../../src/agents/base';
import type { AgentResult, Message } from '../../../src/agents/messages/types';

class TestBackend extends AgentBackend {
  execute(
    _prompt: string,
    _cwd: string,
    _mode?: AgentMode,
    _onMessage?: (message: Message) => void,
  ): AgentResult {
    return {
      processResult: { args: [], exitCode: 0, stdout: '', stderr: '' },
      messages: [],
      stderrOutput: '',
    };
  }
}

describe('AgentBackend', () => {
  it('getMessages returns empty array initially', () => {
    const backend = new TestBackend();
    expect(backend.getMessages()).toEqual([]);
  });

  it('getSessionUsage returns null initially', () => {
    const backend = new TestBackend();
    expect(backend.getSessionUsage()).toBeNull();
  });

  it('constructor sets defaults', () => {
    const backend = new TestBackend();
    expect(backend.maxSessionTokens).toBe(2_000_000);
    expect(backend.config).toEqual({});
    expect(backend.cliArgs).toEqual({});
  });

  it('constructor accepts custom values', () => {
    const backend = new TestBackend(500_000, { key: 'val' }, { arg: 'val' });
    expect(backend.maxSessionTokens).toBe(500_000);
    expect(backend.config).toEqual({ key: 'val' });
    expect(backend.cliArgs).toEqual({ arg: 'val' });
  });
});
