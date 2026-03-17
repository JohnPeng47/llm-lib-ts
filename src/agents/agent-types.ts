/**
 * Agent types for the in-process agent loop.
 * TypeScript port of agents/agent_types.py (Python port of pi-mono/packages/agent/src/types.ts).
 */

import type {
  AssistantMessage as LlmAssistantMessage,
  AssistantMessageEvent,
  Message as LlmMessage,
  Model,
  SimpleStreamOptions,
  TextContent,
  ImageContent,
  Tool,
  ToolResultMessage as LlmToolResultMessage,
} from '../types';

// =============================================================================
// Thinking Level
// =============================================================================

export type ThinkingLevel = 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';

// =============================================================================
// Agent Tool Result
// =============================================================================

export interface AgentToolResult {
  content: Array<TextContent | ImageContent>;
  details?: unknown;
}

/** Callback for streaming tool execution updates */
export type AgentToolUpdateCallback = (result: AgentToolResult) => void;

// =============================================================================
// Agent Tool
// =============================================================================

/**
 * Tool with execute function for the agent loop.
 * Extends the base Tool interface with an async execute method.
 */
export interface AgentTool extends Tool {
  label?: string;

  execute(
    toolCallId: string,
    params: Record<string, unknown>,
    onUpdate?: AgentToolUpdateCallback,
  ): Promise<AgentToolResult>;
}

// =============================================================================
// Agent Message & Context
// =============================================================================

/** Agent message: union of LLM messages + custom messages. */
export type AgentMessage = LlmMessage;

export interface AgentContext {
  systemPrompt: string;
  messages: AgentMessage[];
  tools?: AgentTool[];
}

// =============================================================================
// Agent Events
// =============================================================================

export interface AgentStartEvent {
  type: 'agent_start';
}

export interface AgentEndEvent {
  type: 'agent_end';
  messages: AgentMessage[];
}

export interface TurnStartEvent {
  type: 'turn_start';
}

export interface TurnEndEvent {
  type: 'turn_end';
  message: AgentMessage | null;
  toolResults: LlmToolResultMessage[];
}

export interface MessageStartEvent {
  type: 'message_start';
  message: AgentMessage | null;
}

export interface MessageUpdateEvent {
  type: 'message_update';
  message: AgentMessage | null;
  assistantMessageEvent: AssistantMessageEvent | null;
}

export interface MessageEndEvent {
  type: 'message_end';
  message: AgentMessage | null;
}

export interface ToolExecutionStartEvent {
  type: 'tool_execution_start';
  toolCallId: string;
  toolName: string;
  args: unknown;
}

export interface ToolExecutionUpdateEvent {
  type: 'tool_execution_update';
  toolCallId: string;
  toolName: string;
  args: unknown;
  partialResult: unknown;
}

export interface ToolExecutionEndEvent {
  type: 'tool_execution_end';
  toolCallId: string;
  toolName: string;
  result: unknown;
  isError: boolean;
}

export type AgentEvent =
  | AgentStartEvent
  | AgentEndEvent
  | TurnStartEvent
  | TurnEndEvent
  | MessageStartEvent
  | MessageUpdateEvent
  | MessageEndEvent
  | ToolExecutionStartEvent
  | ToolExecutionUpdateEvent
  | ToolExecutionEndEvent;

// =============================================================================
// Callback Types
// =============================================================================

/** StreamFn type - a callable with the same signature as streamSimple */
export type StreamFn = (...args: unknown[]) => unknown;

/** Convert agent messages to LLM messages */
export type ConvertToLlmFn = (
  messages: AgentMessage[],
) => LlmMessage[] | Promise<LlmMessage[]>;

/** Transform context messages before sending */
export type TransformContextFn = (
  messages: AgentMessage[],
) => Promise<AgentMessage[]>;

/** Get steering messages to prepend */
export type GetSteeringMessagesFn = () => Promise<AgentMessage[]>;

/** Get follow-up messages to append */
export type GetFollowUpMessagesFn = () => Promise<AgentMessage[]>;

/** Get API key for a given provider */
export type GetApiKeyFn = (
  provider: string,
) => string | null | Promise<string | null>;

// =============================================================================
// Agent Loop Config
// =============================================================================

export interface AgentLoopConfig {
  model: Model;
  convertToLlm?: ConvertToLlmFn;
  transformContext?: TransformContextFn;
  getApiKey?: GetApiKeyFn;
  getSteeringMessages?: GetSteeringMessagesFn;
  getFollowUpMessages?: GetFollowUpMessagesFn;

  /** SimpleStreamOptions fields */
  temperature?: number;
  maxTokens?: number;
  apiKey?: string;
  reasoning?: string;
  thinkingBudgets?: Record<string, number>;
}
