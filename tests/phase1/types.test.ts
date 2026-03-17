import { describe, it, expect } from 'vitest';
import { Cost, Usage } from '../../src/types';

describe('Cost', () => {
  it('defaults to zero', () => {
    const c = new Cost();
    expect(c.input).toBe(0);
    expect(c.output).toBe(0);
    expect(c.cacheRead).toBe(0);
    expect(c.cacheWrite).toBe(0);
    expect(c.total).toBe(0);
  });

  it('add() sums two costs', () => {
    const a = new Cost({ input: 1, output: 2, cacheRead: 3, cacheWrite: 4, total: 10 });
    const b = new Cost({ input: 5, output: 6, cacheRead: 7, cacheWrite: 8, total: 26 });
    const sum = a.add(b);
    expect(sum.input).toBe(6);
    expect(sum.output).toBe(8);
    expect(sum.cacheRead).toBe(10);
    expect(sum.cacheWrite).toBe(12);
    expect(sum.total).toBe(36);
  });

  it('add() returns a new Cost instance', () => {
    const a = new Cost({ input: 1 });
    const b = new Cost({ input: 2 });
    const sum = a.add(b);
    expect(sum).not.toBe(a);
    expect(sum).not.toBe(b);
    expect(a.input).toBe(1); // original unchanged
  });
});

describe('Usage', () => {
  it('defaults to zero', () => {
    const u = new Usage();
    expect(u.input).toBe(0);
    expect(u.output).toBe(0);
    expect(u.totalTokens).toBe(0);
    expect(u.cost).toBeInstanceOf(Cost);
    expect(u.cost.total).toBe(0);
  });

  it('add() sums two usages including cost', () => {
    const a = new Usage({
      input: 100,
      output: 50,
      cacheRead: 10,
      cacheWrite: 5,
      totalTokens: 165,
      cost: new Cost({ total: 0.01 }),
    });
    const b = new Usage({
      input: 200,
      output: 100,
      cacheRead: 20,
      cacheWrite: 10,
      totalTokens: 330,
      cost: new Cost({ total: 0.02 }),
    });
    const sum = a.add(b);
    expect(sum.input).toBe(300);
    expect(sum.output).toBe(150);
    expect(sum.cacheRead).toBe(30);
    expect(sum.cacheWrite).toBe(15);
    expect(sum.totalTokens).toBe(495);
    expect(sum.cost.total).toBeCloseTo(0.03);
  });
});

describe('Model interface', () => {
  it('can construct a Model-like object', () => {
    const model = {
      id: 'test-model',
      name: 'Test Model',
      api: 'anthropic-messages' as const,
      provider: 'anthropic',
      baseUrl: 'https://example.com',
      reasoning: false,
      input: ['text' as const],
      cost: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 100000,
      maxTokens: 4096,
    };
    expect(model.id).toBe('test-model');
    expect(model.api).toBe('anthropic-messages');
  });
});

describe('Content type discriminated unions', () => {
  it('TextContent has type text', () => {
    const content = { type: 'text' as const, text: 'hello' };
    expect(content.type).toBe('text');
  });

  it('ThinkingContent has type thinking', () => {
    const content = { type: 'thinking' as const, thinking: 'hmm' };
    expect(content.type).toBe('thinking');
  });

  it('ImageContent has type image', () => {
    const content = { type: 'image' as const, data: 'base64data', mimeType: 'image/png' };
    expect(content.type).toBe('image');
  });

  it('ToolCall has type toolCall', () => {
    const content = {
      type: 'toolCall' as const,
      id: 'tc1',
      name: 'bash',
      arguments: { command: 'ls' },
    };
    expect(content.type).toBe('toolCall');
    expect(content.name).toBe('bash');
  });
});

describe('Message type discriminated unions', () => {
  it('UserMessage has role user', () => {
    const msg = { role: 'user' as const, content: 'hi', timestamp: Date.now() };
    expect(msg.role).toBe('user');
  });

  it('AssistantMessage has role assistant', () => {
    const msg = {
      role: 'assistant' as const,
      content: [{ type: 'text' as const, text: 'hello' }],
      api: 'anthropic-messages' as const,
      provider: 'anthropic',
      model: 'claude-3-haiku-20240307',
      usage: new Usage(),
      stopReason: 'stop' as const,
      timestamp: Date.now(),
    };
    expect(msg.role).toBe('assistant');
  });

  it('ToolResultMessage has role toolResult', () => {
    const msg = {
      role: 'toolResult' as const,
      toolCallId: 'tc1',
      toolName: 'bash',
      content: [{ type: 'text' as const, text: 'output' }],
      isError: false,
      timestamp: Date.now(),
    };
    expect(msg.role).toBe('toolResult');
    expect(msg.toolCallId).toBe('tc1');
  });
});
