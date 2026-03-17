import { describe, it, expect } from 'vitest';
import { LLMSession, BackendType } from '../../src/session';
import { Usage, Cost } from '../../src/types';

describe('LLMSession', () => {
  it('initializes with zero usage', () => {
    const session = new LLMSession(BackendType.CODEX, 'test');
    expect(session.totalUsage.input).toBe(0);
    expect(session.totalUsage.output).toBe(0);
    expect(session.runCount).toBe(0);
    expect(session.history).toEqual([]);
  });

  it('records usage and accumulates', () => {
    const session = new LLMSession(BackendType.CLAUDE);
    const u1 = new Usage({ input: 100, output: 50, totalTokens: 150 });
    const u2 = new Usage({ input: 200, output: 100, totalTokens: 300 });
    session.record(u1);
    session.record(u2);

    expect(session.totalUsage.input).toBe(300);
    expect(session.totalUsage.output).toBe(150);
    expect(session.totalUsage.totalTokens).toBe(450);
    expect(session.runCount).toBe(2);
  });

  it('null usage records increment run count but not tokens', () => {
    const session = new LLMSession(BackendType.PI_AGENT);
    session.record(new Usage({ input: 100 }));
    session.record(null);
    session.record(new Usage({ input: 200 }));

    expect(session.runCount).toBe(3);
    expect(session.totalUsage.input).toBe(300);
    expect(session.history).toHaveLength(2); // null usage not in history
  });

  it('tracks history of non-null usages', () => {
    const session = new LLMSession(BackendType.CODEX);
    const u1 = new Usage({ input: 100 });
    const u2 = new Usage({ input: 200 });
    session.record(u1);
    session.record(u2);

    const history = session.history;
    expect(history).toHaveLength(2);
    expect(history[0].input).toBe(100);
    expect(history[1].input).toBe(200);
  });

  it('history returns a copy', () => {
    const session = new LLMSession(BackendType.CODEX);
    session.record(new Usage({ input: 100 }));
    const h1 = session.history;
    const h2 = session.history;
    expect(h1).not.toBe(h2);
    expect(h1).toEqual(h2);
  });

  it('stores backend and label', () => {
    const session = new LLMSession(BackendType.CLAUDE, 'my-label');
    expect(session.backend).toBe(BackendType.CLAUDE);
    expect(session.label).toBe('my-label');
  });
});
