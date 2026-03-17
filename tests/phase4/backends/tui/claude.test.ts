import { describe, it, expect } from 'vitest';
import * as path from 'path';
import * as os from 'os';
import { ClaudeTUIBackend } from '../../../../src/agents/backends/tui/claude';
import {
  ContentType,
  MessageType,
  type Message,
} from '../../../../src/agents/messages/types';

describe('ClaudeTUIBackend', () => {
  describe('_cwdToSessionDir', () => {
    it('returns a path under ~/.claude/projects/', () => {
      const dir = ClaudeTUIBackend._cwdToSessionDir('/tmp/test-project');
      expect(dir).toContain(path.join('.claude', 'projects'));
      expect(dir.startsWith(os.homedir())).toBe(true);
    });

    it('returns different dirs for different cwds', () => {
      const a = ClaudeTUIBackend._cwdToSessionDir('/tmp/project-a');
      const b = ClaudeTUIBackend._cwdToSessionDir('/tmp/project-b');
      expect(a).not.toBe(b);
    });

    it('returns the same dir for the same cwd', () => {
      const a = ClaudeTUIBackend._cwdToSessionDir('/tmp/same');
      const b = ClaudeTUIBackend._cwdToSessionDir('/tmp/same');
      expect(a).toBe(b);
    });
  });

  describe('_buildAugmentedPrompt', () => {
    it('appends token limit instruction', () => {
      const backend = new ClaudeTUIBackend();
      // Access protected method via cast
      const augmented = (backend as any)._buildAugmentedPrompt('Do the thing');
      expect(augmented).toContain('Do the thing');
      expect(augmented).toContain('TOKENLIMIT');
      expect(augmented).toContain('running low on context');
    });
  });

  describe('_checkIamdoneMessage', () => {
    it('returns true when a RESULT message is present', () => {
      const backend = new ClaudeTUIBackend();
      const messages: Message[] = [
        { type: MessageType.ASSISTANT, content: [{ type: ContentType.TEXT, text: 'working...' }] },
        { type: MessageType.RESULT, content: [], resultText: 'Done' },
      ];
      expect((backend as any)._checkIamdoneMessage(messages)).toBe(true);
    });

    it('returns false when no RESULT message', () => {
      const backend = new ClaudeTUIBackend();
      const messages: Message[] = [
        { type: MessageType.ASSISTANT, content: [{ type: ContentType.TEXT, text: 'working...' }] },
      ];
      expect((backend as any)._checkIamdoneMessage(messages)).toBe(false);
    });

    it('returns false for empty messages', () => {
      const backend = new ClaudeTUIBackend();
      expect((backend as any)._checkIamdoneMessage([])).toBe(false);
    });
  });

  describe('_checkTokenLimitStopMessage', () => {
    it('returns true when TOKENLIMIT phrase is in assistant text', () => {
      const backend = new ClaudeTUIBackend();
      const messages: Message[] = [
        {
          type: MessageType.ASSISTANT,
          content: [{ type: ContentType.TEXT, text: 'I need to stop now TOKENLIMIT reached' }],
        },
      ];
      expect((backend as any)._checkTokenLimitStopMessage(messages)).toBe(true);
    });

    it('returns false when no TOKENLIMIT phrase', () => {
      const backend = new ClaudeTUIBackend();
      const messages: Message[] = [
        {
          type: MessageType.ASSISTANT,
          content: [{ type: ContentType.TEXT, text: 'All tasks completed' }],
        },
      ];
      expect((backend as any)._checkTokenLimitStopMessage(messages)).toBe(false);
    });

    it('returns false for non-assistant messages', () => {
      const backend = new ClaudeTUIBackend();
      const messages: Message[] = [
        { type: MessageType.USER, content: [{ type: ContentType.TEXT, text: 'TOKENLIMIT' }] },
      ];
      expect((backend as any)._checkTokenLimitStopMessage(messages)).toBe(false);
    });
  });
});
