import { describe, it, expect } from 'vitest';
import { CodexBackend } from '../../../../src/agents/backends/streaming/codex';
import { AgentMode } from '../../../../src/agents/base';

describe('CodexBackend', () => {
  describe('buildCommand', () => {
    it('builds command for READ mode', () => {
      const backend = new CodexBackend();
      const cmd = backend.buildCommand(AgentMode.READ);
      expect(cmd).toContain('codex');
      expect(cmd).toContain('exec');
      expect(cmd).toContain('--json');
      expect(cmd).toContain('--skip-git-repo-check');
      expect(cmd).not.toContain('--yolo');
      expect(cmd[cmd.length - 1]).toBe('-');
    });

    it('builds command for WRITE mode with --yolo', () => {
      const backend = new CodexBackend();
      const cmd = backend.buildCommand(AgentMode.WRITE);
      expect(cmd).toContain('--yolo');
      expect(cmd).toContain('--json');
    });

    it('uses custom executable from config', () => {
      const backend = new CodexBackend(2_000_000, { executable: '/custom/codex' });
      const cmd = backend.buildCommand(AgentMode.READ);
      expect(cmd[0]).toBe('/custom/codex');
    });

    it('appends extra_args', () => {
      const backend = new CodexBackend(2_000_000, { extra_args: ['--verbose'] });
      const cmd = backend.buildCommand(AgentMode.READ);
      expect(cmd).toContain('--verbose');
    });
  });

  describe('parseOutput', () => {
    it('delegates to parseCodexStream', () => {
      const backend = new CodexBackend();
      // Empty stdout produces empty messages
      const messages = backend.parseOutput('', '');
      expect(messages).toEqual([]);
    });
  });
});
