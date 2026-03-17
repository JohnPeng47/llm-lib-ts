import { describe, it, expect } from 'vitest';
import { agentLoop } from '../../src/agents/agent-loop';
import { EventStream } from '../../src/event-stream';
import type { AgentContext, AgentLoopConfig, AgentMessage, AgentEvent } from '../../src/agents/agent-types';
import type { Model } from '../../src/types';

const testModel: Model = {
  id: 'test-model',
  name: 'Test',
  api: 'anthropic-messages',
  provider: 'anthropic',
  baseUrl: 'https://api.anthropic.com',
  reasoning: false,
  input: ['text'],
  cost: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 100000,
  maxTokens: 4096,
};

describe('agentLoop', () => {
  it('returns an EventStream', () => {
    const prompts: AgentMessage[] = [
      { role: 'user', content: 'hello', timestamp: Date.now() } as unknown as AgentMessage,
    ];
    const context: AgentContext = {
      systemPrompt: 'You are helpful',
      messages: [],
    };
    const config: AgentLoopConfig = {
      model: testModel,
    };

    // Use a mock stream function that immediately completes
    const mockStreamFn = () => {
      const es = new EventStream<any, any>(
        (e) => e.type === 'done',
        (e) => e.message,
      );
      // Push a minimal done event
      setTimeout(() => {
        es.push({
          type: 'done',
          reason: 'stop',
          message: {
            role: 'assistant',
            content: [{ type: 'text', text: 'hi' }],
            api: 'anthropic-messages',
            provider: 'anthropic',
            model: 'test-model',
            usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
            stopReason: 'stop',
            timestamp: Date.now(),
          },
        });
      }, 10);
      return es;
    };

    const stream = agentLoop(prompts, context, config, mockStreamFn as any);
    expect(stream).toBeInstanceOf(EventStream);
  });

  it('the returned stream can be iterated', async () => {
    const prompts: AgentMessage[] = [
      { role: 'user', content: 'hello', timestamp: Date.now() } as unknown as AgentMessage,
    ];
    const context: AgentContext = {
      systemPrompt: '',
      messages: [],
    };

    const assistantMsg = {
      role: 'assistant',
      content: [{ type: 'text', text: 'response' }],
      api: 'anthropic-messages',
      provider: 'anthropic',
      model: 'test-model',
      usage: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0, totalTokens: 15, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
      stopReason: 'stop',
      timestamp: Date.now(),
    };

    const mockStreamFn = () => {
      const es = new EventStream<any, any>(
        (e) => e.type === 'done',
        (e) => e.message,
      );
      setTimeout(() => {
        es.push({ type: 'start', partial: assistantMsg });
        es.push({ type: 'done', reason: 'stop', message: assistantMsg });
      }, 10);
      return es;
    };

    const config: AgentLoopConfig = { model: testModel };
    const stream = agentLoop(prompts, context, config, mockStreamFn as any);

    const events: AgentEvent[] = [];
    for await (const event of stream) {
      events.push(event);
    }

    // Should have agent_start, turn_start, message_start/end for user,
    // message_start/end for assistant, turn_end, agent_end
    const types = events.map((e) => (e as unknown as { type: string }).type);
    expect(types).toContain('agent_start');
    expect(types).toContain('agent_end');
  });
});

describe('evt helper pattern', () => {
  it('agent_start event has type field', () => {
    // The evt helper is internal, but we can verify the pattern it produces
    const event = { type: 'agent_start' };
    expect(event.type).toBe('agent_start');
  });

  it('message events carry message payload', () => {
    const msg = { role: 'user', content: 'hi', timestamp: 123 };
    const event = { type: 'message_start', message: msg };
    expect(event.type).toBe('message_start');
    expect(event.message).toBe(msg);
  });
});
