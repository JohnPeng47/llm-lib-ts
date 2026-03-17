/**
 * Agent execution framework for CLI-based AI agents.
 *
 * This module provides tools for executing various AI agent backends
 * (CLI-based) with unified message parsing.
 */

// Base classes
export { Agent, AgentMode } from './base';

// CLIAgent and aliases
export { CLIAgent, BaseAgent, formatMessageForConsole, BACKEND_REGISTRY } from './cli';

// Backends
export { AgentBackend } from './backends/base';
export { AgentStreamingBackend } from './backends/streaming/base';
export { CodexBackend } from './backends/streaming/codex';
export { PiBackend } from './backends/streaming/pi';
export { AgentTUIBackend } from './backends/tui/base';
export { ClaudeTUIBackend } from './backends/tui/claude';
export { ClaudeTUIFastBackend } from './backends/tui/claude-fast';
export { PiAgentBackend } from './backends/in-process/pi-agent';

// Message types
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
} from './messages/types';

// Agent types
export type {
  AgentContext,
  AgentEndEvent,
  AgentEvent,
  AgentLoopConfig,
  AgentMessage,
  AgentStartEvent,
  AgentTool,
  AgentToolResult,
  AgentToolUpdateCallback,
  ConvertToLlmFn,
  GetApiKeyFn,
  GetFollowUpMessagesFn,
  GetSteeringMessagesFn,
  MessageEndEvent,
  MessageStartEvent,
  MessageUpdateEvent,
  StreamFn,
  ThinkingLevel,
  ToolExecutionEndEvent,
  ToolExecutionStartEvent,
  ToolExecutionUpdateEvent,
  TransformContextFn,
  TurnEndEvent,
  TurnStartEvent,
} from './agent-types';

// Tools
export {
  BashTool,
  WriteTool,
  ReadTool,
  createDefaultTools,
} from './tools';

// Agent loop
export { agentLoop, agentLoopContinue } from './agent-loop';

// PiAgent
export { PiAgent } from './pi-agent';
export type { AgentState } from './pi-agent';

// TUI harness
export {
  TUIHarness,
  readFor,
  waitForPrompt,
  maybeAcceptSafetyScreen,
  maybeAcceptPermissionPrompt,
} from './backends/tui/tui';
