import { describe, it, expect } from 'vitest';
import {
  ContentType,
  MessageType,
  TerminationReason,
  SessionUsage,
  MessageParseError,
} from '../../../src/agents/messages/types';
import type { Message, ContentBlock } from '../../../src/agents/messages/types';

describe('MessageType enum', () => {
  it('has expected values', () => {
    expect(MessageType.USER).toBe('user');
    expect(MessageType.ASSISTANT).toBe('assistant');
    expect(MessageType.TOOL_RESULT).toBe('tool_result');
    expect(MessageType.AGENT_START).toBe('agent_start');
    expect(MessageType.AGENT_END).toBe('agent_end');
    expect(MessageType.TURN_START).toBe('turn_start');
    expect(MessageType.TURN_END).toBe('turn_end');
    expect(MessageType.STREAM_DELTA).toBe('stream_delta');
    expect(MessageType.TOOL_EXEC_START).toBe('tool_exec_start');
    expect(MessageType.TOOL_EXEC_END).toBe('tool_exec_end');
    expect(MessageType.SYSTEM).toBe('system');
    expect(MessageType.RESULT).toBe('result');
  });
});

describe('ContentType enum', () => {
  it('has expected values', () => {
    expect(ContentType.TEXT).toBe('text');
    expect(ContentType.THINKING).toBe('thinking');
    expect(ContentType.TOOL_CALL).toBe('tool_call');
    expect(ContentType.TOOL_RESULT).toBe('tool_result');
    expect(ContentType.IMAGE).toBe('image');
  });
});

describe('TerminationReason enum', () => {
  it('has expected values', () => {
    expect(TerminationReason.TASK_COMPLETE).toBe('task_complete');
    expect(TerminationReason.TOKEN_LIMIT).toBe('token_limit');
    expect(TerminationReason.PROCESS_EXIT).toBe('process_exit');
    expect(TerminationReason.TIMEOUT).toBe('timeout');
    expect(TerminationReason.ERROR).toBe('error');
  });
});

describe('Message construction', () => {
  it('constructs a USER message', () => {
    const msg: Message = {
      type: MessageType.USER,
      content: [{ type: ContentType.TEXT, text: 'Hello' }],
    };
    expect(msg.type).toBe('user');
    expect(msg.content[0].text).toBe('Hello');
  });

  it('constructs an ASSISTANT message with tool call', () => {
    const msg: Message = {
      type: MessageType.ASSISTANT,
      content: [
        { type: ContentType.TEXT, text: 'Let me check...' },
        {
          type: ContentType.TOOL_CALL,
          toolCallId: 'tc1',
          toolName: 'bash',
          toolInput: { command: 'ls' },
        },
      ],
      model: 'claude-3-haiku',
    };
    expect(msg.content).toHaveLength(2);
    expect(msg.content[1].toolName).toBe('bash');
  });

  it('constructs a RESULT message', () => {
    const msg: Message = {
      type: MessageType.RESULT,
      content: [{ type: ContentType.TEXT, text: 'Done' }],
      durationMs: 5000,
      numTurns: 3,
      resultText: 'Done',
    };
    expect(msg.durationMs).toBe(5000);
    expect(msg.numTurns).toBe(3);
  });
});

describe('ContentBlock', () => {
  it('TEXT block', () => {
    const block: ContentBlock = { type: ContentType.TEXT, text: 'hello' };
    expect(block.type).toBe('text');
  });

  it('THINKING block', () => {
    const block: ContentBlock = { type: ContentType.THINKING, text: 'reasoning...' };
    expect(block.type).toBe('thinking');
  });

  it('TOOL_CALL block', () => {
    const block: ContentBlock = {
      type: ContentType.TOOL_CALL,
      toolCallId: 'tc1',
      toolName: 'read',
      toolInput: { file_path: '/tmp/x' },
    };
    expect(block.toolName).toBe('read');
  });

  it('IMAGE block', () => {
    const block: ContentBlock = {
      type: ContentType.IMAGE,
      imageData: 'base64...',
      imageMimeType: 'image/png',
    };
    expect(block.imageMimeType).toBe('image/png');
  });
});

describe('SessionUsage factory', () => {
  it('creates a Usage with mapped field names', () => {
    const usage = SessionUsage({
      inputTokens: 100,
      outputTokens: 50,
      cost: 0.05,
    });
    expect(usage.input).toBe(100);
    expect(usage.output).toBe(50);
    expect(usage.cost.total).toBe(0.05);
  });

  it('defaults to zero', () => {
    const usage = SessionUsage();
    expect(usage.input).toBe(0);
    expect(usage.output).toBe(0);
    expect(usage.cost.total).toBe(0);
  });
});

describe('MessageParseError', () => {
  it('stores data', () => {
    const err = new MessageParseError('bad message', { foo: 1 });
    expect(err.message).toBe('bad message');
    expect(err.data).toEqual({ foo: 1 });
    expect(err.name).toBe('MessageParseError');
  });
});
