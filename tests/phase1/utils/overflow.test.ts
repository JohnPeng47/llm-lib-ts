import { describe, it, expect } from 'vitest';
import { isContextOverflow, getOverflowPatterns } from '../../../src/utils/overflow';
import { Usage, Cost } from '../../../src/types';
import type { AssistantMessage } from '../../../src/types';

function makeMsg(overrides: Partial<AssistantMessage> = {}): AssistantMessage {
  return {
    role: 'assistant',
    content: [{ type: 'text', text: '' }],
    api: 'anthropic-messages',
    provider: 'anthropic',
    model: 'test',
    usage: new Usage(),
    stopReason: 'stop',
    timestamp: Date.now(),
    ...overrides,
  };
}

describe('isContextOverflow', () => {
  it('detects Anthropic overflow pattern', () => {
    const msg = makeMsg({
      stopReason: 'error',
      errorMessage: 'prompt is too long for this model',
    });
    expect(isContextOverflow(msg)).toBe(true);
  });

  it('detects OpenAI overflow pattern', () => {
    const msg = makeMsg({
      stopReason: 'error',
      errorMessage: 'This request exceeds the context window',
    });
    expect(isContextOverflow(msg)).toBe(true);
  });

  it('detects Google overflow pattern', () => {
    const msg = makeMsg({
      stopReason: 'error',
      errorMessage: 'input token count 50000 exceeds the maximum of 32768',
    });
    expect(isContextOverflow(msg)).toBe(true);
  });

  it('detects generic too many tokens', () => {
    const msg = makeMsg({
      stopReason: 'error',
      errorMessage: 'too many tokens in request',
    });
    expect(isContextOverflow(msg)).toBe(true);
  });

  it('detects silent overflow via usage > context_window', () => {
    const msg = makeMsg({
      stopReason: 'stop',
      usage: new Usage({ input: 150000, cacheRead: 60000 }),
    });
    expect(isContextOverflow(msg, 200000)).toBe(true);
  });

  it('returns false for normal completion', () => {
    const msg = makeMsg({
      stopReason: 'stop',
      usage: new Usage({ input: 1000 }),
    });
    expect(isContextOverflow(msg)).toBe(false);
  });

  it('returns false for error without overflow pattern', () => {
    const msg = makeMsg({
      stopReason: 'error',
      errorMessage: 'network timeout',
    });
    expect(isContextOverflow(msg)).toBe(false);
  });

  it('returns false when usage is under context window', () => {
    const msg = makeMsg({
      stopReason: 'stop',
      usage: new Usage({ input: 1000, cacheRead: 500 }),
    });
    expect(isContextOverflow(msg, 200000)).toBe(false);
  });
});

describe('getOverflowPatterns', () => {
  it('returns array of RegExp', () => {
    const patterns = getOverflowPatterns();
    expect(patterns.length).toBeGreaterThan(0);
    expect(patterns[0]).toBeInstanceOf(RegExp);
  });

  it('returns a copy', () => {
    const a = getOverflowPatterns();
    const b = getOverflowPatterns();
    expect(a).not.toBe(b);
  });
});
