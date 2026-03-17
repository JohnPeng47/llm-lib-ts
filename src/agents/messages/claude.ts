/**
 * Legacy Claude CLI message parsing.
 *
 * TypeScript port of agents/messages/claude.py.
 * Parses JSON messages from Claude CLI text stream output.
 */

import {
  type AssistantMessage,
  type LegacyContentBlock,
  type LegacyMessage,
  MessageParseError,
  type ResultMessage,
  type StreamEvent,
  type SystemMessage,
  type TextBlock,
  type ThinkingBlock,
  type ToolResultBlock,
  type ToolUseBlock,
  type UserMessage,
} from './types';

// =============================================================================
// Content Block Parsing
// =============================================================================

/**
 * Parse a content block from raw data.
 */
export function parseContentBlock(
  block: Record<string, unknown>,
): LegacyContentBlock {
  const blockType = block.type as string | undefined;

  if (blockType === 'text') {
    return { text: block.text as string } as TextBlock;
  }
  if (blockType === 'thinking') {
    return {
      thinking: block.thinking as string,
      signature: block.signature as string,
    } as ThinkingBlock;
  }
  if (blockType === 'tool_use') {
    return {
      id: block.id as string,
      name: block.name as string,
      input: block.input as Record<string, unknown>,
    } as ToolUseBlock;
  }
  if (blockType === 'tool_result') {
    return {
      toolUseId: block.tool_use_id as string,
      content: block.content as string | Array<Record<string, unknown>> | undefined,
      isError: block.is_error as boolean | undefined,
    } as ToolResultBlock;
  }

  throw new MessageParseError(`Unknown content block type: ${blockType}`, block);
}

// =============================================================================
// Message Parsing
// =============================================================================

/**
 * Parse message from CLI output into typed Message objects.
 */
export function parseMessage(
  data: Record<string, unknown>,
): LegacyMessage {
  if (typeof data !== 'object' || data === null) {
    throw new MessageParseError(
      `Invalid message data type (expected object, got ${typeof data})`,
      data,
    );
  }

  const messageType = data.type as string | undefined;
  if (!messageType) {
    throw new MessageParseError('Message missing "type" field', data);
  }

  try {
    if (messageType === 'user') {
      const parentToolUseId = data.parent_tool_use_id as string | undefined;
      const messageData = data.message as Record<string, unknown>;
      const content = messageData.content;

      if (Array.isArray(content)) {
        const userContentBlocks = content.map((block) =>
          parseContentBlock(block as Record<string, unknown>),
        );
        return {
          content: userContentBlocks,
          parentToolUseId,
        } as UserMessage;
      }

      return {
        content: content as string,
        parentToolUseId,
      } as UserMessage;
    }

    if (messageType === 'assistant') {
      const messageData = data.message as Record<string, unknown>;
      const contentBlocks = (messageData.content as Array<Record<string, unknown>>).map(
        parseContentBlock,
      );
      return {
        content: contentBlocks,
        model: messageData.model as string,
        parentToolUseId: data.parent_tool_use_id as string | undefined,
        error: (messageData.error as string) ?? undefined,
      } as AssistantMessage;
    }

    if (messageType === 'system') {
      return {
        subtype: data.subtype as string,
        data: data as Record<string, unknown>,
      } as SystemMessage;
    }

    if (messageType === 'result') {
      return {
        subtype: data.subtype as string,
        durationMs: data.duration_ms as number,
        durationApiMs: data.duration_api_ms as number,
        isError: data.is_error as boolean,
        numTurns: data.num_turns as number,
        sessionId: data.session_id as string,
        totalCostUsd: data.total_cost_usd as number | undefined,
        usage: data.usage as Record<string, unknown> | undefined,
        result: data.result as string | undefined,
        structuredOutput: data.structured_output,
      } as ResultMessage;
    }

    if (messageType === 'stream_event') {
      return {
        uuid: data.uuid as string,
        sessionId: data.session_id as string,
        event: data.event as Record<string, unknown>,
        parentToolUseId: data.parent_tool_use_id as string | undefined,
      } as StreamEvent;
    }

    throw new MessageParseError(`Unknown message type: ${messageType}`, data);
  } catch (err) {
    if (err instanceof MessageParseError) throw err;
    const keyErr = err as Error;
    throw new MessageParseError(
      `Missing required field in ${messageType} message: ${keyErr.message}`,
      data,
    );
  }
}

// =============================================================================
// Stream Parsing
// =============================================================================

function looksLikeJsonStart(text: string): boolean {
  return text.length > 0 && (text[0] === '{' || text[0] === '[');
}

function flushPlainTextMessage(
  accumulator: string[],
  messages: LegacyMessage[],
): void {
  if (accumulator.length === 0) return;
  const text = accumulator.join('\n');
  messages.push({
    subtype: 'stdout_text',
    data: { text },
  } as SystemMessage);
  accumulator.length = 0;
}

/**
 * Parse JSON messages from a Claude CLI text stream.
 */
export function parseClaudeStream(
  streamText: string,
  maxBufferSize = 1024 * 1024,
): LegacyMessage[] {
  const messages: LegacyMessage[] = [];
  let jsonBuffer = '';
  const plainTextLines: string[] = [];

  for (const rawLine of streamText.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    if (!jsonBuffer && !looksLikeJsonStart(line)) {
      plainTextLines.push(line);
      continue;
    }

    if (!jsonBuffer) {
      flushPlainTextMessage(plainTextLines, messages);
    }

    jsonBuffer += line;

    if (jsonBuffer.length > maxBufferSize) {
      console.warn(
        `Warning: JSON buffer exceeded ${maxBufferSize} bytes, truncating`,
      );
      jsonBuffer = '';
      continue;
    }

    try {
      const data = JSON.parse(jsonBuffer) as Record<string, unknown>;
      jsonBuffer = '';

      try {
        const message = parseMessage(data);
        messages.push(message);
      } catch (exc) {
        if (exc instanceof MessageParseError) {
          console.warn(`Error parsing message: ${exc.message}`);
          if (exc.data) {
            console.warn(`Raw data:`, exc.data);
          }
        }
      }
    } catch {
      // JSON not complete yet, continue accumulating
      continue;
    }
  }

  if (jsonBuffer.trim()) {
    try {
      const data = JSON.parse(jsonBuffer) as Record<string, unknown>;
      const message = parseMessage(data);
      messages.push(message);
    } catch (exc) {
      const e = exc as Error;
      console.warn(`Warning: Failed to parse remaining buffer content: ${e.message}`);
      console.warn(`Buffer content: ${jsonBuffer.slice(0, 200)}...`);
    }
  }

  flushPlainTextMessage(plainTextLines, messages);

  return messages;
}

/** Backwards compatibility alias. */
export const parseClaudeStdout = parseClaudeStream;
