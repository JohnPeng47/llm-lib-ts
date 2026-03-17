import { describe, it, expect } from 'vitest';
import {
  convertAgentEventToMessage,
  PiAgentBackend,
} from '../../../../src/agents/backends/in-process/pi-agent';
import { MessageType, ContentType } from '../../../../src/agents/messages/types';
import type { Model } from '../../../../src/types';

const testModel: Model = {
  id: 'test-model',
  name: 'Test Model',
  api: 'anthropic-messages',
  provider: 'anthropic',
  baseUrl: 'https://api.anthropic.com',
  reasoning: false,
  input: ['text'],
  cost: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 100000,
  maxTokens: 4096,
};

describe('convertAgentEventToMessage', () => {
  it('converts agent_start', () => {
    const msg = convertAgentEventToMessage({ type: 'agent_start' });
    expect(msg).not.toBeNull();
    expect(msg!.type).toBe(MessageType.AGENT_START);
    expect(msg!.content).toEqual([]);
  });

  it('converts agent_end', () => {
    const msg = convertAgentEventToMessage({ type: 'agent_end' });
    expect(msg).not.toBeNull();
    expect(msg!.type).toBe(MessageType.AGENT_END);
  });

  it('converts turn_start', () => {
    const msg = convertAgentEventToMessage({ type: 'turn_start' });
    expect(msg!.type).toBe(MessageType.TURN_START);
  });

  it('converts turn_end with message content', () => {
    const msg = convertAgentEventToMessage({
      type: 'turn_end',
      message: {
        content: [{ type: 'text', text: 'done' }],
        model: 'claude',
        usage: { input: 100 },
      },
    });
    expect(msg!.type).toBe(MessageType.TURN_END);
    expect(msg!.content.length).toBe(1);
    expect(msg!.content[0].type).toBe(ContentType.TEXT);
    expect(msg!.model).toBe('claude');
  });

  it('converts tool_execution_start', () => {
    const msg = convertAgentEventToMessage({
      type: 'tool_execution_start',
      toolCallId: 'tc1',
      toolName: 'bash',
      args: { command: 'ls' },
    });
    expect(msg!.type).toBe(MessageType.TOOL_EXEC_START);
    expect(msg!.toolCallId).toBe('tc1');
    expect(msg!.toolName).toBe('bash');
  });

  it('converts tool_execution_end', () => {
    const msg = convertAgentEventToMessage({
      type: 'tool_execution_end',
      toolCallId: 'tc1',
      toolName: 'bash',
      result: { content: [{ type: 'text', text: 'file1.ts' }] },
      isError: false,
    });
    expect(msg!.type).toBe(MessageType.TOOL_EXEC_END);
    expect(msg!.isError).toBe(false);
    expect(msg!.content.length).toBe(1);
  });

  it('converts message_update with text_delta', () => {
    const msg = convertAgentEventToMessage({
      type: 'message_update',
      message: { role: 'assistant' },
      assistantMessageEvent: { type: 'text_delta', delta: 'hello' },
    });
    expect(msg!.type).toBe(MessageType.STREAM_DELTA);
    expect(msg!.deltaType).toBe('text');
    expect(msg!.content[0].text).toBe('hello');
  });

  it('returns null for missing type', () => {
    const msg = convertAgentEventToMessage({});
    expect(msg).toBeNull();
  });

  it('returns SYSTEM for unknown event type', () => {
    const msg = convertAgentEventToMessage({ type: 'unknown_event_type' });
    expect(msg!.type).toBe(MessageType.SYSTEM);
  });
});

describe('PiAgentBackend', () => {
  it('constructor stores model and config', () => {
    const backend = new PiAgentBackend(testModel, 'You are helpful', []);
    expect(backend.model).toBe(testModel);
    expect(backend.systemPrompt).toBe('You are helpful');
    expect(backend.tools).toEqual([]);
  });

  it('defaults maxSessionTokens to 2M', () => {
    const backend = new PiAgentBackend(testModel);
    expect(backend.maxSessionTokens).toBe(2_000_000);
  });

  it('accepts custom maxSessionTokens', () => {
    const backend = new PiAgentBackend(testModel, '', [], 500_000);
    expect(backend.maxSessionTokens).toBe(500_000);
  });

  it('stores reasoning and thinkingBudgets', () => {
    const backend = new PiAgentBackend(
      testModel,
      '',
      [],
      2_000_000,
      'high',
      { high: 16384 },
    );
    expect(backend.reasoning).toBe('high');
    expect(backend.thinkingBudgets).toEqual({ high: 16384 });
  });

  it('getMessages returns copy', () => {
    const backend = new PiAgentBackend(testModel);
    const msgs = backend.getMessages();
    expect(msgs).toEqual([]);
    // Mutating returned array should not affect internal state
    msgs.push({ type: MessageType.SYSTEM, content: [] });
    expect(backend.getMessages()).toEqual([]);
  });

  it('getSessionUsage defaults to null', () => {
    const backend = new PiAgentBackend(testModel);
    expect(backend.getSessionUsage()).toBeNull();
  });
});
