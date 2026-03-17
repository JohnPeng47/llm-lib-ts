/**
 * Agent backend implementations for different CLI agents.
 */

export { AgentBackend } from './base';

// Streaming backends
export { AgentStreamingBackend } from './streaming/base';
export { CodexBackend } from './streaming/codex';
export { PiBackend } from './streaming/pi';

// TUI backends
export { AgentTUIBackend } from './tui/base';
export { ClaudeTUIBackend } from './tui/claude';
export { ClaudeTUIFastBackend } from './tui/claude-fast';
export {
  TUIHarness,
  readFor,
  waitForPrompt,
  maybeAcceptSafetyScreen,
  maybeAcceptPermissionPrompt,
} from './tui/tui';

// In-process backends
export {
  PiAgentBackend,
  convertAgentEventToMessage,
  convertLlmMessage,
  makeStreamDelta,
} from './in-process/pi-agent';
