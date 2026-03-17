import { describe, it, expect } from 'vitest';
import {
  CLIAgent,
  formatMessageForConsole,
  BACKEND_REGISTRY,
} from '../../src/agents/cli';
import { AgentBackend } from '../../src/agents/backends/base';
import { AgentMode } from '../../src/agents/base';
import { BackendType, LLMSession } from '../../src/session';
import {
  ContentType,
  MessageType,
} from '../../src/agents/messages/types';
import type { Message, AgentResult } from '../../src/agents/messages/types';

class MockBackend extends AgentBackend {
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

describe('CLIAgent', () => {
  it('constructor validates backend/session', () => {
    const session = new LLMSession(BackendType.CODEX);
    const backend = new MockBackend();
    const agent = new CLIAgent({
      prompt: 'test prompt',
      session,
      backend,
      cwd: '/tmp',
    });
    expect(agent.prompt).toBe('test prompt');
    expect(agent.session).toBe(session);
    expect(agent.backend).toBe(backend);
    expect(agent.cwd).toBe('/tmp');
    expect(agent.mode).toBe(AgentMode.READ);
  });

  it('rejects prompt exceeding max_prompt_chars by truncating', () => {
    const session = new LLMSession(BackendType.CODEX);
    const backend = new MockBackend();
    const longPrompt = 'x'.repeat(200);
    const agent = new CLIAgent({
      prompt: longPrompt,
      session,
      backend,
      cwd: '/tmp',
      maxPromptLength: 100,
    });
    // Run triggers truncation
    agent.run();
    expect(agent.prompt.length).toBe(100);
  });
});

describe('formatMessageForConsole', () => {
  it('formats USER message', () => {
    const msg: Message = {
      type: MessageType.USER,
      content: [{ type: ContentType.TEXT, text: 'Hello' }],
    };
    const formatted = formatMessageForConsole(msg);
    expect(formatted).toBe('[User] Hello');
  });

  it('formats ASSISTANT message', () => {
    const msg: Message = {
      type: MessageType.ASSISTANT,
      content: [{ type: ContentType.TEXT, text: 'Hi there' }],
    };
    const formatted = formatMessageForConsole(msg);
    expect(formatted).toBe('[Assistant] Hi there');
  });

  it('formats TOOL_EXEC_START message', () => {
    const msg: Message = {
      type: MessageType.TOOL_EXEC_START,
      content: [],
      toolName: 'bash',
    };
    const formatted = formatMessageForConsole(msg);
    expect(formatted).toBe('[Tool Start] bash');
  });

  it('formats RESULT message', () => {
    const msg: Message = {
      type: MessageType.RESULT,
      content: [],
      resultText: 'All done',
      durationMs: 5000,
      numTurns: 3,
    };
    const formatted = formatMessageForConsole(msg);
    expect(formatted).toContain('[Result]');
    expect(formatted).toContain('All done');
    expect(formatted).toContain('5.0s');
    expect(formatted).toContain('3 turns');
  });

  it('returns null for empty content messages', () => {
    const msg: Message = {
      type: MessageType.USER,
      content: [],
    };
    const formatted = formatMessageForConsole(msg);
    expect(formatted).toBeNull();
  });

  it('formats AGENT_START', () => {
    const msg: Message = { type: MessageType.AGENT_START, content: [] };
    expect(formatMessageForConsole(msg)).toBe('[Agent Start]');
  });

  it('formats AGENT_END', () => {
    const msg: Message = { type: MessageType.AGENT_END, content: [] };
    expect(formatMessageForConsole(msg)).toBe('[Agent End]');
  });
});

describe('BACKEND_REGISTRY', () => {
  it('contains all backend types', () => {
    expect(BACKEND_REGISTRY[BackendType.CODEX]).toBeDefined();
    expect(BACKEND_REGISTRY[BackendType.CLAUDE]).toBeDefined();
    expect(BACKEND_REGISTRY[BackendType.PI_AGENT]).toBeDefined();
  });
});
