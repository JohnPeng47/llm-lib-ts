import { describe, it, expect } from 'vitest';
import { ClaudeTUIFastBackend } from '../../../../src/agents/backends/tui/claude-fast';
import { ClaudeTUIBackend } from '../../../../src/agents/backends/tui/claude';

describe('ClaudeTUIFastBackend', () => {
  describe('_isSafetyScreen', () => {
    it('detects "Quick safety check"', () => {
      expect(ClaudeTUIFastBackend._isSafetyScreen('Quick safety check for your project')).toBe(true);
    });

    it('detects "Trust this project"', () => {
      expect(ClaudeTUIFastBackend._isSafetyScreen('Trust this project to run tools?')).toBe(true);
    });

    it('detects "trust this workspace"', () => {
      expect(ClaudeTUIFastBackend._isSafetyScreen('Do you trust this workspace?')).toBe(true);
    });

    it('returns false for normal text', () => {
      expect(ClaudeTUIFastBackend._isSafetyScreen('Hello, how can I help?')).toBe(false);
    });

    it('returns false for empty string', () => {
      expect(ClaudeTUIFastBackend._isSafetyScreen('')).toBe(false);
    });
  });

  describe('constructor', () => {
    it('creates with default parameters', () => {
      const backend = new ClaudeTUIFastBackend();
      expect(backend.maxSessionTokens).toBe(2_000_000);
    });

    it('accepts custom maxSessionTokens', () => {
      const backend = new ClaudeTUIFastBackend(500_000);
      expect(backend.maxSessionTokens).toBe(500_000);
    });

    it('accepts config and cliArgs', () => {
      const backend = new ClaudeTUIFastBackend(
        2_000_000,
        0.5,
        600,
        false,
        { model: 'claude-sonnet-4-0' },
        { extra_args: ['--verbose'] },
      );
      expect(backend.config).toEqual({ model: 'claude-sonnet-4-0' });
      expect(backend.cliArgs).toEqual({ extra_args: ['--verbose'] });
    });
  });

  describe('inheritance', () => {
    it('extends ClaudeTUIBackend', () => {
      const backend = new ClaudeTUIFastBackend();
      expect(backend).toBeInstanceOf(ClaudeTUIBackend);
    });

    it('inherits _cwdToSessionDir from parent', () => {
      const dir = ClaudeTUIFastBackend._cwdToSessionDir('/tmp/test');
      expect(dir).toContain('.claude');
    });

    it('has its own _isSafetyScreen static method', () => {
      expect(typeof ClaudeTUIFastBackend._isSafetyScreen).toBe('function');
    });
  });
});
