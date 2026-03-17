/**
 * Pi agent JSON mode event types and parsers.
 *
 * TypeScript port of agents/messages/pi.py.
 * Captures all event types emitted when running pi-agent with --mode json.
 */

import { z } from 'zod';
import {
  ContentBlock,
  ContentType,
  Message,
  MessageType,
} from './types';

// =============================================================================
// Content Types (Zod schemas)
// =============================================================================

export const PiTextContentSchema = z.object({
  type: z.literal('text'),
  text: z.string(),
  textSignature: z.string().optional(),
});
export type PiTextContent = z.infer<typeof PiTextContentSchema>;

export const PiThinkingContentSchema = z.object({
  type: z.literal('thinking'),
  thinking: z.string(),
  thinkingSignature: z.string().optional(),
});
export type PiThinkingContent = z.infer<typeof PiThinkingContentSchema>;

export const PiImageContentSchema = z.object({
  type: z.literal('image'),
  data: z.string(), // base64 encoded
  mimeType: z.string(),
});
export type PiImageContent = z.infer<typeof PiImageContentSchema>;

export const PiToolCallSchema = z.object({
  type: z.literal('toolCall'),
  id: z.string(),
  name: z.string(),
  arguments: z.record(z.unknown()),
  thoughtSignature: z.string().optional(),
});
export type PiToolCall = z.infer<typeof PiToolCallSchema>;

export type PiContent = PiTextContent | PiThinkingContent | PiImageContent | PiToolCall;

// =============================================================================
// Usage & Cost (Zod schemas)
// =============================================================================

export const PiCostSchema = z.object({
  input: z.number(),
  output: z.number(),
  cacheRead: z.number(),
  cacheWrite: z.number(),
  total: z.number(),
});
export type PiCost = z.infer<typeof PiCostSchema>;

export const PiUsageSchema = z.object({
  input: z.number(),
  output: z.number(),
  cacheRead: z.number(),
  cacheWrite: z.number(),
  totalTokens: z.number(),
  cost: PiCostSchema,
});
export type PiUsage = z.infer<typeof PiUsageSchema>;

// =============================================================================
// Message Types
// =============================================================================

export const PiApiValues = [
  'openai-completions',
  'openai-responses',
  'anthropic-messages',
  'google-generative-ai',
  'google-gemini-cli',
] as const;

export const PiStopReasonValues = [
  'stop',
  'length',
  'toolUse',
  'error',
  'aborted',
] as const;

export interface PiUserMessage {
  role: 'user';
  content: string | Array<PiTextContent | PiImageContent>;
  timestamp: number;
}

export interface PiAssistantMessage {
  role: 'assistant';
  content: Array<PiTextContent | PiThinkingContent | PiToolCall>;
  api: (typeof PiApiValues)[number];
  provider: string;
  model: string;
  usage: PiUsage;
  stopReason: (typeof PiStopReasonValues)[number];
  errorMessage?: string;
  timestamp: number;
}

export interface PiToolResultMessage {
  role: 'toolResult';
  toolCallId: string;
  toolName: string;
  content: Array<PiTextContent | PiImageContent>;
  details?: unknown;
  isError: boolean;
  timestamp: number;
}

export type PiMessage = PiUserMessage | PiAssistantMessage | PiToolResultMessage;

// =============================================================================
// Tool Execution Result
// =============================================================================

export interface PiAgentToolResult {
  content: Array<PiTextContent | PiImageContent>;
  details: unknown;
}

// =============================================================================
// Assistant Message Streaming Events
// =============================================================================

export interface AssistantMessageEventStart {
  type: 'start';
  partial: PiAssistantMessage;
}

export interface AssistantMessageEventTextStart {
  type: 'text_start';
  contentIndex: number;
  partial: PiAssistantMessage;
}

export interface AssistantMessageEventTextDelta {
  type: 'text_delta';
  contentIndex: number;
  delta: string;
  partial: PiAssistantMessage;
}

export interface AssistantMessageEventTextEnd {
  type: 'text_end';
  contentIndex: number;
  content: string;
  partial: PiAssistantMessage;
}

export interface AssistantMessageEventThinkingStart {
  type: 'thinking_start';
  contentIndex: number;
  partial: PiAssistantMessage;
}

export interface AssistantMessageEventThinkingDelta {
  type: 'thinking_delta';
  contentIndex: number;
  delta: string;
  partial: PiAssistantMessage;
}

export interface AssistantMessageEventThinkingEnd {
  type: 'thinking_end';
  contentIndex: number;
  content: string;
  partial: PiAssistantMessage;
}

export interface AssistantMessageEventToolcallStart {
  type: 'toolcall_start';
  contentIndex: number;
  partial: PiAssistantMessage;
}

export interface AssistantMessageEventToolcallDelta {
  type: 'toolcall_delta';
  contentIndex: number;
  delta: string;
  partial: PiAssistantMessage;
}

export interface AssistantMessageEventToolcallEnd {
  type: 'toolcall_end';
  contentIndex: number;
  toolCall: PiToolCall;
  partial: PiAssistantMessage;
}

export interface AssistantMessageEventDone {
  type: 'done';
  reason: 'stop' | 'length' | 'toolUse';
  message: PiAssistantMessage;
}

export interface AssistantMessageEventError {
  type: 'error';
  reason: 'aborted' | 'error';
  error: PiAssistantMessage;
}

export type PiAssistantMessageEvent =
  | AssistantMessageEventStart
  | AssistantMessageEventTextStart
  | AssistantMessageEventTextDelta
  | AssistantMessageEventTextEnd
  | AssistantMessageEventThinkingStart
  | AssistantMessageEventThinkingDelta
  | AssistantMessageEventThinkingEnd
  | AssistantMessageEventToolcallStart
  | AssistantMessageEventToolcallDelta
  | AssistantMessageEventToolcallEnd
  | AssistantMessageEventDone
  | AssistantMessageEventError;

// =============================================================================
// Agent Events (Core)
// =============================================================================

export interface PiAgentStartEvent {
  type: 'agent_start';
}

export interface PiAgentEndEvent {
  type: 'agent_end';
  messages: PiMessage[];
}

export interface PiTurnStartEvent {
  type: 'turn_start';
}

export interface PiTurnEndEvent {
  type: 'turn_end';
  message: PiAssistantMessage;
  toolResults: PiToolResultMessage[];
}

export interface PiMessageStartEvent {
  type: 'message_start';
  message: PiMessage;
}

export interface PiMessageUpdateEvent {
  type: 'message_update';
  message: PiAssistantMessage;
  assistantMessageEvent: PiAssistantMessageEvent;
}

export interface PiMessageEndEvent {
  type: 'message_end';
  message: PiMessage;
}

export interface PiToolExecutionStartEvent {
  type: 'tool_execution_start';
  toolCallId: string;
  toolName: string;
  args: unknown;
}

export interface PiToolExecutionUpdateEvent {
  type: 'tool_execution_update';
  toolCallId: string;
  toolName: string;
  args: unknown;
  partialResult: PiAgentToolResult;
}

export interface PiToolExecutionEndEvent {
  type: 'tool_execution_end';
  toolCallId: string;
  toolName: string;
  result: PiAgentToolResult;
  isError: boolean;
}

// =============================================================================
// Session Events (Coding Agent Specific)
// =============================================================================

export interface CompactionResult {
  tokensBefore: number;
  summary: string;
}

export interface PiAutoCompactionStartEvent {
  type: 'auto_compaction_start';
  reason: 'threshold' | 'overflow';
}

export interface PiAutoCompactionEndEvent {
  type: 'auto_compaction_end';
  result: CompactionResult | null;
  aborted: boolean;
  willRetry: boolean;
}

export interface PiAutoRetryStartEvent {
  type: 'auto_retry_start';
  attempt: number;
  maxAttempts: number;
  delayMs: number;
  errorMessage: string;
}

export interface PiAutoRetryEndEvent {
  type: 'auto_retry_end';
  success: boolean;
  attempt: number;
  finalError?: string;
}

export interface PiSessionTokenLimitExceededEvent {
  type: 'session_token_limit_exceeded';
  limit: number;
  currentTokens: number;
}

// =============================================================================
// Union of All Events
// =============================================================================

export type PiAgentSessionEvent =
  | PiAgentStartEvent
  | PiAgentEndEvent
  | PiTurnStartEvent
  | PiTurnEndEvent
  | PiMessageStartEvent
  | PiMessageUpdateEvent
  | PiMessageEndEvent
  | PiToolExecutionStartEvent
  | PiToolExecutionUpdateEvent
  | PiToolExecutionEndEvent
  | PiAutoCompactionStartEvent
  | PiAutoCompactionEndEvent
  | PiAutoRetryStartEvent
  | PiAutoRetryEndEvent
  | PiSessionTokenLimitExceededEvent;

// =============================================================================
// Event Parsing Helper
// =============================================================================

/**
 * Parse a JSON event dict into the appropriate typed event.
 *
 * @throws {Error} If event type is unknown
 */
export function parseEvent(data: Record<string, unknown>): PiAgentSessionEvent {
  const eventType = data.type as string;
  if (!eventType) {
    throw new Error('Event missing "type" field');
  }

  const knownTypes: ReadonlySet<string> = new Set([
    'agent_start',
    'agent_end',
    'turn_start',
    'turn_end',
    'message_start',
    'message_update',
    'message_end',
    'tool_execution_start',
    'tool_execution_update',
    'tool_execution_end',
    'auto_compaction_start',
    'auto_compaction_end',
    'auto_retry_start',
    'auto_retry_end',
    'session_token_limit_exceeded',
  ]);

  if (!knownTypes.has(eventType)) {
    throw new Error(`Unknown event type: ${eventType}`);
  }

  // The data itself is the event - cast to the appropriate type.
  // In a stricter implementation, we'd use Zod to validate each variant.
  return data as unknown as PiAgentSessionEvent;
}

// =============================================================================
// Stream Parsing
// =============================================================================

/**
 * Parse NDJSON stream output from pi-agent --mode json.
 */
export function parsePiStream(streamText: string): PiAgentSessionEvent[] {
  const events: PiAgentSessionEvent[] = [];

  for (const rawLine of streamText.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    try {
      const data = JSON.parse(line) as Record<string, unknown>;
      const event = parseEvent(data);
      events.push(event);
    } catch {
      continue;
    }
  }

  return events;
}

// =============================================================================
// Unified Message Conversion
// =============================================================================

/**
 * Convert Pi content block to unified ContentBlock.
 */
function convertPiContent(
  content: PiContent,
): ContentBlock {
  if (content.type === 'text') {
    return { type: ContentType.TEXT, text: content.text };
  }
  if (content.type === 'thinking') {
    return { type: ContentType.THINKING, text: content.thinking };
  }
  if (content.type === 'image') {
    return {
      type: ContentType.IMAGE,
      imageData: content.data,
      imageMimeType: content.mimeType,
    };
  }
  if (content.type === 'toolCall') {
    return {
      type: ContentType.TOOL_CALL,
      toolCallId: content.id,
      toolName: content.name,
      toolInput: content.arguments as Record<string, unknown>,
    };
  }
  // Fallback
  return { type: ContentType.TEXT, text: String(content) };
}

/**
 * Convert a Pi AgentSessionEvent to unified Message format.
 *
 * VERSION LOSS: See types.ts module docstring for fields moved to `raw`.
 */
export function convertPiEventToMessage(
  event: PiAgentSessionEvent,
): Message {
  const raw = event as unknown;
  const t = event.type;

  // Agent start
  if (t === 'agent_start') {
    return { type: MessageType.AGENT_START, content: [], raw };
  }

  // Agent end
  if (t === 'agent_end') {
    return { type: MessageType.AGENT_END, content: [], raw };
  }

  // Turn start
  if (t === 'turn_start') {
    return { type: MessageType.TURN_START, content: [], raw };
  }

  // Turn end
  if (t === 'turn_end') {
    const ev = event as PiTurnEndEvent;
    const content = ev.message.content.map(convertPiContent);
    return {
      type: MessageType.TURN_END,
      content,
      model: ev.message.model,
      usage: ev.message.usage as unknown as Record<string, unknown>,
      timestamp: ev.message.timestamp,
      raw,
    };
  }

  // Message start
  if (t === 'message_start') {
    const ev = event as PiMessageStartEvent;
    const msg = ev.message;

    if (msg.role === 'user') {
      const content: ContentBlock[] = [];
      if (typeof msg.content === 'string') {
        content.push({ type: ContentType.TEXT, text: msg.content });
      } else {
        for (const block of msg.content) {
          content.push(convertPiContent(block));
        }
      }
      return {
        type: MessageType.USER,
        content,
        timestamp: msg.timestamp,
        raw,
      };
    }

    if (msg.role === 'assistant') {
      const content = msg.content.map(convertPiContent);
      return {
        type: MessageType.ASSISTANT,
        content,
        model: msg.model,
        usage: msg.usage as unknown as Record<string, unknown>,
        timestamp: msg.timestamp,
        raw,
      };
    }

    if (msg.role === 'toolResult') {
      const content = msg.content.map(convertPiContent);
      return {
        type: MessageType.TOOL_RESULT,
        content,
        toolCallId: msg.toolCallId,
        toolName: msg.toolName,
        isError: msg.isError,
        timestamp: msg.timestamp,
        raw,
      };
    }
  }

  // Message update (streaming)
  if (t === 'message_update') {
    const ev = event as PiMessageUpdateEvent;
    const subEvent = ev.assistantMessageEvent;

    // Text delta
    if (subEvent.type === 'text_delta') {
      return {
        type: MessageType.STREAM_DELTA,
        content: [{ type: ContentType.TEXT, text: subEvent.delta }],
        deltaType: 'text',
        raw,
      };
    }

    // Thinking delta
    if (subEvent.type === 'thinking_delta') {
      return {
        type: MessageType.STREAM_DELTA,
        content: [{ type: ContentType.THINKING, text: subEvent.delta }],
        deltaType: 'thinking',
        raw,
      };
    }

    // Tool call delta
    if (subEvent.type === 'toolcall_delta') {
      return {
        type: MessageType.STREAM_DELTA,
        content: [{ type: ContentType.TEXT, text: subEvent.delta }],
        deltaType: 'tool_call',
        raw,
      };
    }

    // Start/end events - treat as system
    return { type: MessageType.SYSTEM, content: [], raw };
  }

  // Message end
  if (t === 'message_end') {
    const ev = event as PiMessageEndEvent;
    const msg = ev.message;
    if (msg.role === 'assistant') {
      const content = msg.content.map(convertPiContent);
      return {
        type: MessageType.ASSISTANT,
        content,
        model: msg.model,
        usage: msg.usage as unknown as Record<string, unknown>,
        timestamp: msg.timestamp,
        raw,
      };
    }
    return { type: MessageType.SYSTEM, content: [], raw };
  }

  // Tool execution start
  if (t === 'tool_execution_start') {
    const ev = event as PiToolExecutionStartEvent;
    return {
      type: MessageType.TOOL_EXEC_START,
      content: [
        {
          type: ContentType.TOOL_CALL,
          toolCallId: ev.toolCallId,
          toolName: ev.toolName,
          toolInput:
            typeof ev.args === 'object' && ev.args !== null
              ? (ev.args as Record<string, unknown>)
              : { args: ev.args },
        },
      ],
      toolCallId: ev.toolCallId,
      toolName: ev.toolName,
      raw,
    };
  }

  // Tool execution end
  if (t === 'tool_execution_end') {
    const ev = event as PiToolExecutionEndEvent;
    const content = ev.result.content.map(convertPiContent);
    return {
      type: MessageType.TOOL_EXEC_END,
      content,
      toolCallId: ev.toolCallId,
      toolName: ev.toolName,
      isError: ev.isError,
      raw,
    };
  }

  // Tool execution update (streaming)
  if (t === 'tool_execution_update') {
    const ev = event as PiToolExecutionUpdateEvent;
    const content = ev.partialResult.content.map(convertPiContent);
    return {
      type: MessageType.STREAM_DELTA,
      content,
      toolCallId: ev.toolCallId,
      toolName: ev.toolName,
      deltaType: 'tool_output',
      raw,
    };
  }

  // Session events
  if (
    t === 'auto_compaction_start' ||
    t === 'auto_compaction_end' ||
    t === 'auto_retry_start' ||
    t === 'auto_retry_end' ||
    t === 'session_token_limit_exceeded'
  ) {
    return { type: MessageType.SYSTEM, content: [], raw };
  }

  // Default fallback
  return { type: MessageType.SYSTEM, content: [], raw };
}

/**
 * Parse NDJSON stream output from pi-agent --mode json to unified Messages.
 */
export function parsePiStreamUnified(streamText: string): Message[] {
  const messages: Message[] = [];

  for (const rawLine of streamText.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    try {
      const data = JSON.parse(line) as Record<string, unknown>;
      const event = parseEvent(data);
      const message = convertPiEventToMessage(event);
      messages.push(message);
    } catch {
      continue;
    }
  }

  return messages;
}

/**
 * Iterate over Pi JSON stream, yielding messages as they arrive.
 */
export function* iterPiStream(
  lines: Iterable<string>,
): Generator<Message> {
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    try {
      const data = JSON.parse(line) as Record<string, unknown>;
      const event = parseEvent(data);
      const message = convertPiEventToMessage(event);
      yield message;
    } catch {
      continue;
    }
  }
}
