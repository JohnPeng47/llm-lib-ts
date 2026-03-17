import { describe, it, expect } from 'vitest';
import {
  parseEvent,
  parsePiStreamUnified,
  convertPiEventToMessage,
} from '../../../src/agents/messages/pi';
import { MessageType, ContentType } from '../../../src/agents/messages/types';

describe('parseEvent', () => {
  it('parses agent_start event', () => {
    const event = parseEvent({ type: 'agent_start' });
    expect(event.type).toBe('agent_start');
  });

  it('parses agent_end event', () => {
    const event = parseEvent({ type: 'agent_end', messages: [] });
    expect(event.type).toBe('agent_end');
  });

  it('parses turn_start event', () => {
    const event = parseEvent({ type: 'turn_start' });
    expect(event.type).toBe('turn_start');
  });

  it('parses message_update event', () => {
    const event = parseEvent({
      type: 'message_update',
      message: {
        role: 'assistant',
        content: [{ type: 'text', text: 'hi' }],
        api: 'anthropic-messages',
        provider: 'anthropic',
        model: 'claude-3-haiku',
        usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
        stopReason: 'stop',
        timestamp: 1000,
      },
      assistantMessageEvent: { type: 'text_delta', contentIndex: 0, delta: 'hi', partial: {} },
    });
    expect(event.type).toBe('message_update');
  });

  it('parses tool_execution_start event', () => {
    const event = parseEvent({
      type: 'tool_execution_start',
      toolCallId: 'tc1',
      toolName: 'bash',
      args: { command: 'ls' },
    });
    expect(event.type).toBe('tool_execution_start');
  });

  it('throws for unknown event type', () => {
    expect(() => parseEvent({ type: 'unknown_event_xyz' })).toThrow('Unknown event type');
  });

  it('throws for missing type field', () => {
    expect(() => parseEvent({ foo: 'bar' })).toThrow('missing "type"');
  });
});

describe('parsePiStreamUnified', () => {
  it('parses multiline NDJSON', () => {
    const ndjson = [
      JSON.stringify({ type: 'agent_start' }),
      JSON.stringify({ type: 'turn_start' }),
      JSON.stringify({
        type: 'message_start',
        message: {
          role: 'user',
          content: 'Hello',
          timestamp: 1000,
        },
      }),
      JSON.stringify({ type: 'agent_end', messages: [] }),
    ].join('\n');

    const messages = parsePiStreamUnified(ndjson);
    expect(messages.length).toBe(4);
    expect(messages[0].type).toBe(MessageType.AGENT_START);
    expect(messages[1].type).toBe(MessageType.TURN_START);
    expect(messages[2].type).toBe(MessageType.USER);
    expect(messages[3].type).toBe(MessageType.AGENT_END);
  });

  it('skips invalid JSON lines', () => {
    const ndjson = [
      JSON.stringify({ type: 'agent_start' }),
      'NOT VALID JSON',
      JSON.stringify({ type: 'agent_end', messages: [] }),
    ].join('\n');

    const messages = parsePiStreamUnified(ndjson);
    expect(messages.length).toBe(2);
  });

  it('skips blank lines', () => {
    const ndjson = '\n\n' + JSON.stringify({ type: 'agent_start' }) + '\n\n';
    const messages = parsePiStreamUnified(ndjson);
    expect(messages.length).toBe(1);
  });
});

describe('convertPiEventToMessage', () => {
  it('converts agent_start', () => {
    const msg = convertPiEventToMessage({ type: 'agent_start' });
    expect(msg.type).toBe(MessageType.AGENT_START);
    expect(msg.content).toEqual([]);
  });

  it('converts message_update text_delta', () => {
    const event = {
      type: 'message_update' as const,
      message: {
        role: 'assistant' as const,
        content: [{ type: 'text' as const, text: 'hello' }],
        api: 'anthropic-messages' as const,
        provider: 'anthropic',
        model: 'test',
        usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
        stopReason: 'stop' as const,
        timestamp: 1000,
      },
      assistantMessageEvent: {
        type: 'text_delta' as const,
        contentIndex: 0,
        delta: 'hello',
        partial: {} as any,
      },
    };
    const msg = convertPiEventToMessage(event);
    expect(msg.type).toBe(MessageType.STREAM_DELTA);
    expect(msg.deltaType).toBe('text');
    expect(msg.content[0].text).toBe('hello');
  });

  it('converts tool_execution_start', () => {
    const event = {
      type: 'tool_execution_start' as const,
      toolCallId: 'tc1',
      toolName: 'bash',
      args: { command: 'ls' },
    };
    const msg = convertPiEventToMessage(event);
    expect(msg.type).toBe(MessageType.TOOL_EXEC_START);
    expect(msg.toolName).toBe('bash');
    expect(msg.toolCallId).toBe('tc1');
    expect(msg.content[0].type).toBe(ContentType.TOOL_CALL);
  });
});
