/**
 * Unified message types for agent output parsing.
 *
 * This module defines a common Message structure that both Codex and Pi agent
 * outputs are normalized to. This enables consistent downstream processing
 * regardless of which agent backend is used.
 *
 * VERSION LOSS NOTES:
 *   When converting from native formats to the unified Message type, some
 *   agent-specific information is not preserved in the top-level fields.
 *   This information is retained in the `raw` field for full access.
 *
 *   Codex fields moved to `raw`:
 *     - parent_tool_use_id: Can be reconstructed from message sequence
 *     - signature: Only needed for verification
 *     - session_id, uuid: Session tracking metadata
 *
 *   Pi fields moved to `raw`:
 *     - api, provider: API/provider identification
 *     - signature fields (text_signature, thinking_signature, thought_signature)
 *     - Streaming sub-event details (start/delta/end granularity)
 *     - stop_reason, error_message: Available in raw AssistantMessage
 *     - Compaction/retry event details
 */

import { Usage, Cost } from '../../types';

// =============================================================================
// Message Type Enum
// =============================================================================

export const MessageType = {
  /** Standard conversation messages */
  USER: 'user',
  ASSISTANT: 'assistant',
  TOOL_RESULT: 'tool_result',
  /** Lifecycle events */
  AGENT_START: 'agent_start',
  AGENT_END: 'agent_end',
  TURN_START: 'turn_start',
  TURN_END: 'turn_end',
  /** Streaming (deltas during generation) */
  STREAM_DELTA: 'stream_delta',
  /** Tool execution lifecycle */
  TOOL_EXEC_START: 'tool_exec_start',
  TOOL_EXEC_END: 'tool_exec_end',
  /** System/fallback */
  SYSTEM: 'system',
  RESULT: 'result',
} as const;
export type MessageType = (typeof MessageType)[keyof typeof MessageType];

// =============================================================================
// Content Block Types
// =============================================================================

export const ContentType = {
  TEXT: 'text',
  THINKING: 'thinking',
  TOOL_CALL: 'tool_call',
  TOOL_RESULT: 'tool_result',
  IMAGE: 'image',
} as const;
export type ContentType = (typeof ContentType)[keyof typeof ContentType];

export interface ContentBlock {
  type: ContentType;

  /** TEXT / THINKING content */
  text?: string;

  /** TOOL_CALL content */
  toolCallId?: string;
  toolName?: string;
  toolInput?: Record<string, unknown>;

  /** TOOL_RESULT content (uses toolCallId, text for content) */
  isError?: boolean;

  /** IMAGE content */
  imageData?: string; // base64 encoded
  imageMimeType?: string;
}

// =============================================================================
// Unified Message
// =============================================================================

export interface Message {
  type: MessageType;
  content: ContentBlock[];

  /** Optional metadata (filled based on type) */
  model?: string;
  toolCallId?: string;
  toolName?: string;
  isError?: boolean;
  timestamp?: number;
  usage?: Record<string, unknown>;

  /** For STREAM_DELTA messages: "text", "thinking", "tool_call", "tool_output" */
  deltaType?: string;

  /** For RESULT messages */
  durationMs?: number;
  numTurns?: number;
  resultText?: string;

  /** Original event for full access */
  raw?: unknown;
}

// =============================================================================
// Exceptions
// =============================================================================

export class MessageParseError extends Error {
  data?: unknown;

  constructor(message: string, data?: unknown) {
    super(message);
    this.name = 'MessageParseError';
    this.data = data;
  }
}

// =============================================================================
// Agent Result
// =============================================================================

export const TerminationReason = {
  TASK_COMPLETE: 'task_complete',
  TOKEN_LIMIT: 'token_limit',
  PROCESS_EXIT: 'process_exit',
  TIMEOUT: 'timeout',
  ERROR: 'error',
} as const;
export type TerminationReason =
  (typeof TerminationReason)[keyof typeof TerminationReason];

/** Represents the result of a child process execution (Node.js equivalent). */
export interface ChildProcessResult {
  args: string[];
  exitCode: number | null;
  stdout: string;
  stderr: string;
}

export interface AgentResult {
  processResult: ChildProcessResult;
  messages: Message[];
  stderrOutput: string;
  sessionUsage?: Usage;
  sessionFile?: string;
  sessionDir?: string;
  terminationReason?: TerminationReason;
}

/**
 * Backward-compatible factory that returns a Usage instance.
 *
 * Old callers used SessionUsage({ inputTokens: ..., cost: 0.5 }).
 * This translates those kwargs to Usage field names.
 */
export function SessionUsage(opts?: {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  totalTokens?: number;
  cost?: number;
}): Usage {
  return new Usage({
    input: opts?.inputTokens ?? 0,
    output: opts?.outputTokens ?? 0,
    cacheRead: opts?.cacheReadTokens ?? 0,
    cacheWrite: opts?.cacheWriteTokens ?? 0,
    totalTokens: opts?.totalTokens ?? 0,
    cost: new Cost({ total: opts?.cost ?? 0 }),
  });
}

// =============================================================================
// Legacy Types (for backwards compatibility during migration)
// =============================================================================

export interface TextBlock {
  text: string;
}

export interface ThinkingBlock {
  thinking: string;
  signature: string;
}

export interface ToolUseBlock {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolResultBlock {
  toolUseId: string;
  content?: string | Array<Record<string, unknown>>;
  isError?: boolean;
}

export type LegacyContentBlock =
  | TextBlock
  | ThinkingBlock
  | ToolUseBlock
  | ToolResultBlock;

export interface UserMessage {
  content: string | LegacyContentBlock[];
  parentToolUseId?: string;
}

export interface AssistantMessage {
  content: LegacyContentBlock[];
  model: string;
  parentToolUseId?: string;
  error?: string;
}

export interface SystemMessage {
  subtype: string;
  data: Record<string, unknown>;
}

export interface ResultMessage {
  subtype: string;
  durationMs: number;
  durationApiMs: number;
  isError: boolean;
  numTurns: number;
  sessionId: string;
  totalCostUsd?: number;
  usage?: Record<string, unknown>;
  result?: string;
  structuredOutput?: unknown;
}

export interface StreamEvent {
  uuid: string;
  sessionId: string;
  event: Record<string, unknown>;
  parentToolUseId?: string;
}

export interface PiEventMessage {
  eventType: string;
  event: unknown;
}

export type LegacyMessage =
  | UserMessage
  | AssistantMessage
  | SystemMessage
  | ResultMessage
  | StreamEvent
  | PiEventMessage
  | string;
