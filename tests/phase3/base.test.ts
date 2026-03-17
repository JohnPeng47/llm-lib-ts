import { describe, it, expect } from 'vitest';
import { Agent, AgentMode } from '../../src/agents/base';
import type { AgentResult } from '../../src/agents/messages/types';

describe('AgentMode', () => {
  it('has READ and WRITE values', () => {
    expect(AgentMode.READ).toBe('read');
    expect(AgentMode.WRITE).toBe('write');
  });
});

describe('Agent abstract class', () => {
  class TestAgent extends Agent {
    run(): AgentResult {
      return {
        processResult: { args: [], exitCode: 0, stdout: '', stderr: '' },
        messages: [],
        stderrOutput: '',
      };
    }
  }

  it('stores prompt and mode', () => {
    const agent = new TestAgent('do something', AgentMode.WRITE);
    expect(agent.prompt).toBe('do something');
    expect(agent.mode).toBe(AgentMode.WRITE);
  });

  it('defaults to READ mode', () => {
    const agent = new TestAgent('test');
    expect(agent.mode).toBe(AgentMode.READ);
  });

  it('run() returns an AgentResult', () => {
    const agent = new TestAgent('test');
    const result = agent.run();
    expect(result.processResult).toBeDefined();
    expect(result.messages).toBeDefined();
  });
});
