import { describe, it, expect } from 'vitest';
import { PiBackend } from '../../../../src/agents/backends/streaming/pi';
import { AgentMode } from '../../../../src/agents/base';

describe('PiBackend', () => {
  describe('buildCommand', () => {
    it('includes -p and --mode json', () => {
      const backend = new PiBackend();
      const cmd = backend.buildCommand(AgentMode.READ);
      expect(cmd).toContain('pi');
      expect(cmd).toContain('-p');
      expect(cmd).toContain('--mode');
      expect(cmd).toContain('json');
    });

    it('includes prompt and max-session-tokens when set', () => {
      const backend = new PiBackend(2_000_000, {
        max_session_tokens: 500000,
        prompt: 'hello world',
      });
      const cmd = backend.buildCommand(AgentMode.READ);
      expect(cmd).toContain('--max-session-tokens');
      expect(cmd).toContain('500000');
      expect(cmd).toContain('hello world');
    });

    it('uses custom executable', () => {
      const backend = new PiBackend(2_000_000, { executable: '/custom/pi' });
      const cmd = backend.buildCommand(AgentMode.READ);
      expect(cmd[0]).toBe('/custom/pi');
    });
  });

  describe('parseOutput', () => {
    it('delegates to parsePiStreamUnified', () => {
      const backend = new PiBackend();
      const ndjson = JSON.stringify({ type: 'agent_start' });
      const messages = backend.parseOutput(ndjson, '');
      expect(messages.length).toBe(1);
    });

    it('returns empty for empty input', () => {
      const backend = new PiBackend();
      const messages = backend.parseOutput('', '');
      expect(messages).toEqual([]);
    });
  });
});
