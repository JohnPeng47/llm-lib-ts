/**
 * Unified message types and parsers for agent output.
 */

// Unified message types
export {
  AgentResult,
  ChildProcessResult,
  ContentBlock,
  ContentType,
  Message,
  MessageParseError,
  MessageType,
  SessionUsage,
  TerminationReason,
} from './types';

// Legacy types (for backwards compatibility)
export type {
  AssistantMessage,
  LegacyContentBlock,
  LegacyMessage,
  PiEventMessage,
  ResultMessage,
  StreamEvent,
  SystemMessage,
  TextBlock,
  ThinkingBlock,
  ToolResultBlock,
  ToolUseBlock,
  UserMessage,
} from './types';

// Codex parsing
export {
  convertEventToMessage as convertCodexEvent,
  convertEventMsgToMessage as convertCodexEventMsg,
  iterCodexStream,
  parseCodexStream,
} from './codex';

// Pi parsing
export {
  convertPiEventToMessage,
  iterPiStream,
  parsePiStream,
  parsePiStreamUnified,
} from './pi';

// Claude legacy parsing
export {
  parseClaudeStream,
  parseClaudeStdout,
  parseContentBlock,
  parseMessage,
} from './claude';
