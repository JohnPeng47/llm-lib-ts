/**
 * Transform messages for cross-model compatibility.
 * TypeScript port of llm_lib/providers/transform_messages.py
 */

import type {
  AssistantMessage,
  Message,
  Model,
  TextContent,
  ThinkingContent,
  ToolCall,
  ToolResultMessage,
  UserMessage,
} from '../types';

/**
 * Normalize tool call ID for cross-provider compatibility and handle
 * thinking blocks across different models.
 *
 * Two-pass logic:
 *   Pass 1 - Content transformation (thinking blocks, tool call IDs)
 *   Pass 2 - Insert synthetic tool results for orphaned tool calls
 */
export function transformMessages(
  messages: Message[],
  model: Model,
  normalizeToolCallId?: (
    id: string,
    model: Model,
    msg: AssistantMessage,
  ) => string,
): Message[] {
  const toolCallIdMap: Record<string, string> = {};

  // --- Pass 1: transform content per message ---
  const transformed: Message[] = [];

  for (const msg of messages) {
    if (msg.role === 'user') {
      transformed.push(msg);
      continue;
    }

    if (msg.role === 'toolResult') {
      const toolMsg = msg as ToolResultMessage;
      const normalizedId = toolCallIdMap[toolMsg.toolCallId];
      if (normalizedId && normalizedId !== toolMsg.toolCallId) {
        transformed.push({ ...toolMsg, toolCallId: normalizedId });
      } else {
        transformed.push(msg);
      }
      continue;
    }

    if (msg.role === 'assistant') {
      const assistantMsg = msg as AssistantMessage;
      const isSameModel =
        assistantMsg.provider === model.provider &&
        assistantMsg.api === model.api &&
        assistantMsg.model === model.id;

      const newContent: Array<TextContent | ThinkingContent | ToolCall> = [];

      for (const block of assistantMsg.content) {
        if (block.type === 'thinking') {
          const thinkingBlock = block as ThinkingContent;

          // Redacted thinking: only valid for same model
          if (thinkingBlock.redacted) {
            if (isSameModel) {
              newContent.push(block);
            }
            continue;
          }

          // Signed thinking: keep for same model even if empty
          if (isSameModel && thinkingBlock.thinkingSignature) {
            newContent.push(block);
            continue;
          }

          // Drop empty thinking blocks
          if (
            !thinkingBlock.thinking ||
            thinkingBlock.thinking.trim() === ''
          ) {
            continue;
          }

          if (isSameModel) {
            newContent.push(block);
          } else {
            newContent.push({
              type: 'text',
              text: thinkingBlock.thinking,
            } as TextContent);
          }
        } else if (block.type === 'text') {
          const textBlock = block as TextContent;
          if (isSameModel) {
            newContent.push(block);
          } else {
            newContent.push({ type: 'text', text: textBlock.text } as TextContent);
          }
        } else if (block.type === 'toolCall') {
          const toolCallBlock = block as ToolCall;
          let normalizedToolCall = toolCallBlock;

          if (!isSameModel && toolCallBlock.thoughtSignature) {
            normalizedToolCall = {
              ...normalizedToolCall,
              thoughtSignature: undefined,
            };
          }

          if (
            !isSameModel &&
            normalizeToolCallId
          ) {
            const newId = normalizeToolCallId(
              toolCallBlock.id,
              model,
              assistantMsg,
            );
            if (newId !== toolCallBlock.id) {
              toolCallIdMap[toolCallBlock.id] = newId;
              normalizedToolCall = {
                ...normalizedToolCall,
                id: newId,
              };
            }
          }

          newContent.push(normalizedToolCall);
        } else {
          newContent.push(block);
        }
      }

      transformed.push({ ...assistantMsg, content: newContent });
      continue;
    }

    // Unknown message type: pass through
    transformed.push(msg);
  }

  // --- Pass 2: synthetic tool results for orphaned tool calls ---
  const result: Message[] = [];
  let pendingToolCalls: ToolCall[] = [];
  let existingToolResultIds: Set<string> = new Set();

  function flushOrphans(): void {
    for (const tc of pendingToolCalls) {
      if (!existingToolResultIds.has(tc.id)) {
        result.push({
          role: 'toolResult',
          toolCallId: tc.id,
          toolName: tc.name,
          content: [{ type: 'text', text: 'No result provided' }],
          isError: true,
          timestamp: Date.now(),
        } as ToolResultMessage);
      }
    }
    pendingToolCalls = [];
    existingToolResultIds = new Set();
  }

  for (const msg of transformed) {
    if (msg.role === 'assistant') {
      const assistantMsg = msg as AssistantMessage;

      // Flush orphaned tool calls from a previous assistant turn
      if (pendingToolCalls.length > 0) {
        flushOrphans();
      }

      // Skip errored/aborted assistant messages entirely
      if (
        assistantMsg.stopReason === 'error' ||
        assistantMsg.stopReason === 'aborted'
      ) {
        continue;
      }

      // Track tool calls from this assistant message
      const toolCalls = assistantMsg.content.filter(
        (b): b is ToolCall => b.type === 'toolCall',
      );
      if (toolCalls.length > 0) {
        pendingToolCalls = toolCalls;
        existingToolResultIds = new Set();
      }

      result.push(msg);
    } else if (msg.role === 'toolResult') {
      existingToolResultIds.add((msg as ToolResultMessage).toolCallId);
      result.push(msg);
    } else if (msg.role === 'user') {
      // User message interrupts tool flow
      if (pendingToolCalls.length > 0) {
        flushOrphans();
      }
      result.push(msg);
    } else {
      result.push(msg);
    }
  }

  return result;
}
