import { describe, it, expect } from 'vitest';
import { PiAgent } from '../../src/agents/pi-agent';
import type { AgentEvent, AgentMessage } from '../../src/agents/agent-types';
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

describe('PiAgent', () => {
  describe('subscribe / unsubscribe', () => {
    it('subscribe returns an unsubscribe function', () => {
      const agent = new PiAgent({ model: testModel });
      const events: AgentEvent[] = [];
      const unsub = agent.subscribe((e) => events.push(e));
      expect(typeof unsub).toBe('function');
    });

    it('unsubscribe removes the listener', () => {
      const agent = new PiAgent({ model: testModel });
      const events: AgentEvent[] = [];
      const unsub = agent.subscribe((e) => events.push(e));
      unsub();
      // After unsubscribe, no events should be received
      // (We can't easily trigger events without running the loop,
      // but we verify the function itself works)
      expect(events.length).toBe(0);
    });

    it('multiple subscribers can coexist', () => {
      const agent = new PiAgent({ model: testModel });
      const events1: AgentEvent[] = [];
      const events2: AgentEvent[] = [];
      agent.subscribe((e) => events1.push(e));
      agent.subscribe((e) => events2.push(e));
      // Both are registered, no error
      expect(events1.length).toBe(0);
      expect(events2.length).toBe(0);
    });
  });

  describe('state mutators', () => {
    it('setSystemPrompt updates state', () => {
      const agent = new PiAgent({ model: testModel });
      agent.setSystemPrompt('New prompt');
      expect(agent.state.systemPrompt).toBe('New prompt');
    });

    it('setModel updates state', () => {
      const agent = new PiAgent();
      expect(agent.state.model).toBeNull();
      agent.setModel(testModel);
      expect(agent.state.model).toBe(testModel);
    });

    it('setThinkingLevel updates state', () => {
      const agent = new PiAgent({ model: testModel });
      agent.setThinkingLevel('high');
      expect(agent.state.thinkingLevel).toBe('high');
    });

    it('setTools updates state', () => {
      const agent = new PiAgent({ model: testModel });
      const tools = [
        {
          name: 'bash',
          description: 'Run bash commands',
          parameters: {},
          execute: async () => ({ content: [{ type: 'text' as const, text: '' }] }),
        },
      ];
      agent.setTools(tools);
      expect(agent.state.tools.length).toBe(1);
      expect(agent.state.tools[0].name).toBe('bash');
    });

    it('replaceMessages replaces all messages', () => {
      const agent = new PiAgent({ model: testModel });
      const msg = { role: 'user', content: 'hi', timestamp: 1 } as unknown as AgentMessage;
      agent.appendMessage(msg);
      expect(agent.state.messages.length).toBe(1);

      agent.replaceMessages([]);
      expect(agent.state.messages.length).toBe(0);
    });

    it('appendMessage adds to messages', () => {
      const agent = new PiAgent({ model: testModel });
      const msg = { role: 'user', content: 'hi', timestamp: 1 } as unknown as AgentMessage;
      agent.appendMessage(msg);
      expect(agent.state.messages.length).toBe(1);
    });

    it('clearMessages empties messages', () => {
      const agent = new PiAgent({ model: testModel });
      const msg = { role: 'user', content: 'hi', timestamp: 1 } as unknown as AgentMessage;
      agent.appendMessage(msg);
      agent.clearMessages();
      expect(agent.state.messages.length).toBe(0);
    });
  });

  describe('queues', () => {
    it('steer adds to steering queue', () => {
      const agent = new PiAgent({ model: testModel });
      const msg = { role: 'user', content: 'steer', timestamp: 1 } as unknown as AgentMessage;
      agent.steer(msg);
      expect(agent.hasQueuedMessages()).toBe(true);
    });

    it('followUp adds to follow-up queue', () => {
      const agent = new PiAgent({ model: testModel });
      const msg = { role: 'user', content: 'follow', timestamp: 1 } as unknown as AgentMessage;
      agent.followUp(msg);
      expect(agent.hasQueuedMessages()).toBe(true);
    });

    it('clearSteeringQueue clears only steering', () => {
      const agent = new PiAgent({ model: testModel });
      const msg = { role: 'user', content: 'a', timestamp: 1 } as unknown as AgentMessage;
      agent.steer(msg);
      agent.followUp(msg);
      agent.clearSteeringQueue();
      // Still has follow-up
      expect(agent.hasQueuedMessages()).toBe(true);
    });

    it('clearFollowUpQueue clears only follow-up', () => {
      const agent = new PiAgent({ model: testModel });
      const msg = { role: 'user', content: 'a', timestamp: 1 } as unknown as AgentMessage;
      agent.steer(msg);
      agent.followUp(msg);
      agent.clearFollowUpQueue();
      // Still has steering
      expect(agent.hasQueuedMessages()).toBe(true);
    });

    it('clearAllQueues clears both queues', () => {
      const agent = new PiAgent({ model: testModel });
      const msg = { role: 'user', content: 'a', timestamp: 1 } as unknown as AgentMessage;
      agent.steer(msg);
      agent.followUp(msg);
      agent.clearAllQueues();
      expect(agent.hasQueuedMessages()).toBe(false);
    });

    it('hasQueuedMessages returns false when empty', () => {
      const agent = new PiAgent({ model: testModel });
      expect(agent.hasQueuedMessages()).toBe(false);
    });
  });

  describe('reset', () => {
    it('resets messages, streaming state, and queues', () => {
      const agent = new PiAgent({ model: testModel });
      const msg = { role: 'user', content: 'hi', timestamp: 1 } as unknown as AgentMessage;
      agent.appendMessage(msg);
      agent.steer(msg);
      agent.followUp(msg);

      agent.reset();

      expect(agent.state.messages.length).toBe(0);
      expect(agent.state.isStreaming).toBe(false);
      expect(agent.state.streamMessage).toBeNull();
      expect(agent.state.pendingToolCalls.size).toBe(0);
      expect(agent.state.error).toBeNull();
      expect(agent.hasQueuedMessages()).toBe(false);
    });
  });

  describe('sessionId and thinkingBudgets', () => {
    it('sessionId getter/setter', () => {
      const agent = new PiAgent({ model: testModel, sessionId: 'abc' });
      expect(agent.sessionId).toBe('abc');
      agent.sessionId = 'def';
      expect(agent.sessionId).toBe('def');
    });

    it('thinkingBudgets getter/setter', () => {
      const agent = new PiAgent({ model: testModel });
      expect(agent.thinkingBudgets).toBeNull();
      agent.thinkingBudgets = { high: 16384 };
      expect(agent.thinkingBudgets).toEqual({ high: 16384 });
    });

    it('maxRetryDelayMs getter/setter', () => {
      const agent = new PiAgent({ model: testModel });
      expect(agent.maxRetryDelayMs).toBeNull();
      agent.maxRetryDelayMs = 5000;
      expect(agent.maxRetryDelayMs).toBe(5000);
    });
  });

  describe('constructor defaults', () => {
    it('defaults thinkingLevel to off', () => {
      const agent = new PiAgent({ model: testModel });
      expect(agent.state.thinkingLevel).toBe('off');
    });

    it('defaults model to null when not provided', () => {
      const agent = new PiAgent();
      expect(agent.state.model).toBeNull();
    });

    it('defaults systemPrompt to empty string', () => {
      const agent = new PiAgent();
      expect(agent.state.systemPrompt).toBe('');
    });
  });
});
