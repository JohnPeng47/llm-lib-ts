import { describe, it, expect } from 'vitest';
import { parseClaudeStream, parseContentBlock } from '../../../src/agents/messages/claude';
import { MessageParseError } from '../../../src/agents/messages/types';

describe('parseClaudeStream', () => {
  it('parses JSON messages from stream text', () => {
    const stream = [
      JSON.stringify({
        type: 'user',
        message: { content: 'hello' },
      }),
      JSON.stringify({
        type: 'assistant',
        message: {
          content: [{ type: 'text', text: 'hi there' }],
          model: 'claude-3-haiku',
        },
      }),
    ].join('\n');

    const messages = parseClaudeStream(stream);
    expect(messages.length).toBe(2);
  });

  it('handles result messages', () => {
    const stream = JSON.stringify({
      type: 'result',
      subtype: 'success',
      duration_ms: 1000,
      duration_api_ms: 900,
      is_error: false,
      num_turns: 1,
      session_id: 'sess-1',
      result: 'All done',
    });

    const messages = parseClaudeStream(stream);
    expect(messages.length).toBe(1);
    const msg = messages[0] as any;
    expect(msg.subtype).toBe('success');
    expect(msg.durationMs).toBe(1000);
  });

  it('handles system messages', () => {
    const stream = JSON.stringify({
      type: 'system',
      subtype: 'init',
    });

    const messages = parseClaudeStream(stream);
    expect(messages.length).toBe(1);
    const msg = messages[0] as any;
    expect(msg.subtype).toBe('init');
  });

  it('handles plain text lines as system messages', () => {
    const stream = 'Some debug output\nAnother line';
    const messages = parseClaudeStream(stream);
    expect(messages.length).toBe(1); // Flushed as a single system message
    const msg = messages[0] as any;
    expect(msg.subtype).toBe('stdout_text');
  });

  it('skips blank lines', () => {
    const stream = '\n\n' + JSON.stringify({ type: 'system', subtype: 'init' }) + '\n\n';
    const messages = parseClaudeStream(stream);
    expect(messages.length).toBe(1);
  });
});

describe('parseContentBlock', () => {
  it('parses text block', () => {
    const block = parseContentBlock({ type: 'text', text: 'hello' });
    expect((block as any).text).toBe('hello');
  });

  it('parses thinking block', () => {
    const block = parseContentBlock({ type: 'thinking', thinking: 'hmm', signature: 'sig' });
    expect((block as any).thinking).toBe('hmm');
    expect((block as any).signature).toBe('sig');
  });

  it('parses tool_use block', () => {
    const block = parseContentBlock({
      type: 'tool_use',
      id: 'tu1',
      name: 'bash',
      input: { command: 'ls' },
    });
    expect((block as any).id).toBe('tu1');
    expect((block as any).name).toBe('bash');
  });

  it('parses tool_result block', () => {
    const block = parseContentBlock({
      type: 'tool_result',
      tool_use_id: 'tu1',
      content: 'output',
      is_error: false,
    });
    expect((block as any).toolUseId).toBe('tu1');
  });

  it('throws for unknown block type', () => {
    expect(() => parseContentBlock({ type: 'unknown_type' })).toThrow(MessageParseError);
  });
});
