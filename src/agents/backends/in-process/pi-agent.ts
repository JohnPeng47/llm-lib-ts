/**
 * Pi in-process agent backend.
 * TypeScript port of agents/backends/in-process/pi_agent.py.
 *
 * Runs the Pi agent loop in-process (rather than as a subprocess),
 * converting agent events to unified Messages.
 */

import { Usage, Cost, type Model } from '../../../types';
import { AgentMode } from '../../base';
import type {
  AgentTool,
  AgentEvent,
  AgentLoopConfig,
} from '../../agent-types';
import {
  ContentBlock,
  ContentType,
  Message,
  MessageType,
  TerminationReason,
  type AgentResult,
  type ChildProcessResult,
} from '../../messages/types';
import { AgentBackend } from '../base';

// =============================================================================
// Event Conversion Helpers
// =============================================================================

/**
 * Convert an AgentEvent to a unified Message.
 *
 * Returns null for events that don't map to meaningful messages.
 */
export function convertAgentEventToMessage(
  event: Record<string, unknown>,
): Message | null {
  const eventType = event.type as string;
  if (!eventType) return null;

  const raw = event;

  // Agent start
  if (eventType === 'agent_start') {
    return { type: MessageType.AGENT_START, content: [], raw };
  }

  // Agent end
  if (eventType === 'agent_end') {
    return { type: MessageType.AGENT_END, content: [], raw };
  }

  // Turn start
  if (eventType === 'turn_start') {
    return { type: MessageType.TURN_START, content: [], raw };
  }

  // Turn end
  if (eventType === 'turn_end') {
    const msg = event.message as Record<string, unknown> | undefined;
    const contentBlocks: ContentBlock[] = [];
    if (msg) {
      const content = msg.content;
      if (Array.isArray(content)) {
        for (const block of content) {
          const b = block as Record<string, unknown>;
          const converted = convertContentBlock(b);
          if (converted) contentBlocks.push(converted);
        }
      }
    }
    return {
      type: MessageType.TURN_END,
      content: contentBlocks,
      model: (msg?.model as string) ?? undefined,
      usage: (msg?.usage as Record<string, unknown>) ?? undefined,
      raw,
    };
  }

  // Message start
  if (eventType === 'message_start') {
    return convertLlmMessage(event.message as Record<string, unknown>, true);
  }

  // Message update (streaming)
  if (eventType === 'message_update') {
    const assistantEvent = event.assistantMessageEvent as Record<string, unknown>;
    if (assistantEvent) {
      return makeStreamDelta(event.message as Record<string, unknown>, assistantEvent);
    }
    return { type: MessageType.SYSTEM, content: [], raw };
  }

  // Message end
  if (eventType === 'message_end') {
    return convertLlmMessage(event.message as Record<string, unknown>, false);
  }

  // Tool execution start
  if (eventType === 'tool_execution_start') {
    return {
      type: MessageType.TOOL_EXEC_START,
      content: [
        {
          type: ContentType.TOOL_CALL,
          toolCallId: (event.toolCallId as string) ?? '',
          toolName: (event.toolName as string) ?? '',
          toolInput:
            typeof event.args === 'object' && event.args !== null
              ? (event.args as Record<string, unknown>)
              : {},
        },
      ],
      toolCallId: (event.toolCallId as string) ?? '',
      toolName: (event.toolName as string) ?? '',
      raw,
    };
  }

  // Tool execution update
  if (eventType === 'tool_execution_update') {
    const partialResult = event.partialResult as Record<string, unknown>;
    const contentBlocks: ContentBlock[] = [];
    if (partialResult?.content && Array.isArray(partialResult.content)) {
      for (const block of partialResult.content) {
        const b = block as Record<string, unknown>;
        const converted = convertContentBlock(b);
        if (converted) contentBlocks.push(converted);
      }
    }
    return {
      type: MessageType.STREAM_DELTA,
      content: contentBlocks,
      toolCallId: (event.toolCallId as string) ?? '',
      toolName: (event.toolName as string) ?? '',
      deltaType: 'tool_output',
      raw,
    };
  }

  // Tool execution end
  if (eventType === 'tool_execution_end') {
    const result = event.result as Record<string, unknown>;
    const contentBlocks: ContentBlock[] = [];
    if (result?.content && Array.isArray(result.content)) {
      for (const block of result.content) {
        const b = block as Record<string, unknown>;
        const converted = convertContentBlock(b);
        if (converted) contentBlocks.push(converted);
      }
    }
    return {
      type: MessageType.TOOL_EXEC_END,
      content: contentBlocks,
      toolCallId: (event.toolCallId as string) ?? '',
      toolName: (event.toolName as string) ?? '',
      isError: (event.isError as boolean) ?? false,
      raw,
    };
  }

  // Fallback
  return { type: MessageType.SYSTEM, content: [], raw };
}

/**
 * Convert a content block from an LLM message.
 */
function convertContentBlock(
  block: Record<string, unknown>,
): ContentBlock | null {
  const blockType = block.type as string;

  if (blockType === 'text') {
    return { type: ContentType.TEXT, text: (block.text as string) ?? '' };
  }
  if (blockType === 'thinking') {
    return {
      type: ContentType.THINKING,
      text: (block.thinking as string) ?? '',
    };
  }
  if (blockType === 'toolCall') {
    return {
      type: ContentType.TOOL_CALL,
      toolCallId: (block.id as string) ?? '',
      toolName: (block.name as string) ?? '',
      toolInput: (block.arguments as Record<string, unknown>) ?? {},
    };
  }
  if (blockType === 'image') {
    return {
      type: ContentType.IMAGE,
      imageData: (block.data as string) ?? '',
      imageMimeType: (block.mimeType as string) ?? '',
    };
  }

  return null;
}

/**
 * Convert an LLM message (from message_start / message_end) to a Message.
 */
export function convertLlmMessage(
  msg: Record<string, unknown> | null | undefined,
  isStart: boolean,
): Message | null {
  if (!msg) return null;

  const role = msg.role as string;
  const raw = msg;
  const contentBlocks: ContentBlock[] = [];

  if (msg.content) {
    if (typeof msg.content === 'string') {
      contentBlocks.push({
        type: ContentType.TEXT,
        text: msg.content as string,
      });
    } else if (Array.isArray(msg.content)) {
      for (const block of msg.content) {
        const b = block as Record<string, unknown>;
        const converted = convertContentBlock(b);
        if (converted) contentBlocks.push(converted);
      }
    }
  }

  if (role === 'user') {
    return {
      type: MessageType.USER,
      content: contentBlocks,
      timestamp: (msg.timestamp as number) ?? undefined,
      raw,
    };
  }

  if (role === 'assistant') {
    return {
      type: MessageType.ASSISTANT,
      content: contentBlocks,
      model: (msg.model as string) ?? undefined,
      usage: (msg.usage as Record<string, unknown>) ?? undefined,
      timestamp: (msg.timestamp as number) ?? undefined,
      raw,
    };
  }

  if (role === 'toolResult') {
    return {
      type: MessageType.TOOL_RESULT,
      content: contentBlocks,
      toolCallId: (msg.toolCallId as string) ?? '',
      toolName: (msg.toolName as string) ?? '',
      isError: (msg.isError as boolean) ?? false,
      timestamp: (msg.timestamp as number) ?? undefined,
      raw,
    };
  }

  return { type: MessageType.SYSTEM, content: contentBlocks, raw };
}

/**
 * Create a stream delta message from a message_update event.
 */
export function makeStreamDelta(
  msg: Record<string, unknown> | null | undefined,
  assistantEvent: Record<string, unknown>,
): Message | null {
  const subType = assistantEvent.type as string;
  const raw = { message: msg, assistantMessageEvent: assistantEvent };

  if (subType === 'text_delta') {
    return {
      type: MessageType.STREAM_DELTA,
      content: [
        {
          type: ContentType.TEXT,
          text: (assistantEvent.delta as string) ?? '',
        },
      ],
      deltaType: 'text',
      raw,
    };
  }

  if (subType === 'thinking_delta') {
    return {
      type: MessageType.STREAM_DELTA,
      content: [
        {
          type: ContentType.THINKING,
          text: (assistantEvent.delta as string) ?? '',
        },
      ],
      deltaType: 'thinking',
      raw,
    };
  }

  if (subType === 'toolcall_delta') {
    return {
      type: MessageType.STREAM_DELTA,
      content: [
        {
          type: ContentType.TEXT,
          text: (assistantEvent.delta as string) ?? '',
        },
      ],
      deltaType: 'tool_call',
      raw,
    };
  }

  // Start/end sub-events
  return { type: MessageType.SYSTEM, content: [], raw };
}

// =============================================================================
// PiAgentBackend
// =============================================================================

/**
 * In-process Pi agent backend.
 *
 * Runs the agent loop directly in the current Node.js process,
 * consuming agent events and converting them to unified Messages.
 */
export class PiAgentBackend extends AgentBackend {
  model: Model;
  systemPrompt: string;
  tools: AgentTool[];
  reasoning?: string;
  thinkingBudgets?: Record<string, number>;

  constructor(
    model: Model,
    systemPrompt = '',
    tools: AgentTool[] = [],
    maxSessionTokens = 2_000_000,
    reasoning?: string,
    thinkingBudgets?: Record<string, number>,
    config?: Record<string, unknown>,
    cliArgs?: Record<string, unknown>,
  ) {
    super(maxSessionTokens, config, cliArgs);
    this.model = model;
    this.systemPrompt = systemPrompt;
    this.tools = tools;
    this.reasoning = reasoning;
    this.thinkingBudgets = thinkingBudgets;
  }

  /**
   * Execute the agent loop in-process.
   *
   * Note: This requires the agent-loop module (Phase 5).
   * The import is deferred so the module can be loaded lazily.
   */
  execute(
    prompt: string,
    cwd: string,
    mode: AgentMode = AgentMode.READ,
    onMessage?: (message: Message) => void,
  ): AgentResult {
    this._messages = [];
    this._sessionUsage = null;

    const startTime = Date.now();

    // Attempt to load the agent loop module
    let agentLoop: ((config: AgentLoopConfig, ...args: unknown[]) => AsyncGenerator<AgentEvent>) | null = null;
    try {
      // Deferred import - will be available after Phase 5
      const agentLoopModule = require('../../agent-loop');
      agentLoop = agentLoopModule.agentLoop ?? agentLoopModule.default;
    } catch {
      // Agent loop not yet available - return an error result
      const errorMsg: Message = {
        type: MessageType.SYSTEM,
        content: [
          {
            type: ContentType.TEXT,
            text: 'Error: agent-loop module not available. This backend requires Phase 5 implementation.',
          },
        ],
        isError: true,
      };
      this._messages.push(errorMsg);
      if (onMessage) onMessage(errorMsg);

      const processResult: ChildProcessResult = {
        args: ['pi-agent', 'in-process'],
        exitCode: 1,
        stdout: '',
        stderr: 'agent-loop module not available',
      };

      return {
        processResult,
        messages: this.getMessages(),
        stderrOutput: 'agent-loop module not available',
        terminationReason: TerminationReason.ERROR,
      };
    }

    // Run the agent loop synchronously by consuming the async generator
    // In a real async context, this would use for-await-of
    // For now, we use a synchronous wrapper pattern
    const events: AgentEvent[] = [];

    try {
      // Build loop config
      const loopConfig: AgentLoopConfig = {
        model: this.model,
        reasoning: this.reasoning,
        thinkingBudgets: this.thinkingBudgets,
      };

      // Note: In a real implementation, we would need to run this
      // asynchronously. For the synchronous execute() interface,
      // we capture events and process them.
      // This is a limitation of the current API design.
      const gen = agentLoop!(loopConfig, prompt, this.systemPrompt, this.tools, cwd);

      // Consume the generator. The agent loop may return either a sync or
      // async generator depending on the implementation.
      if (gen && typeof (gen as any)[Symbol.iterator] === 'function') {
        // Synchronous generator
        for (const event of gen as unknown as Iterable<AgentEvent>) {
          events.push(event);
          const msg = convertAgentEventToMessage(
            event as unknown as Record<string, unknown>,
          );
          if (msg) {
            this._messages.push(msg);
            if (onMessage) onMessage(msg);
          }
        }
      } else if (gen && typeof (gen as any)[Symbol.asyncIterator] === 'function') {
        // Async generator - in a synchronous execute() context, we cannot
        // consume async generators. This is a known limitation.
        // Callers needing async support should use the agent loop directly.
        console.warn(
          'PiAgentBackend: async agent loop detected. ' +
          'Use the agent loop directly for proper async support.',
        );
      }
    } catch (err) {
      const errorMsg: Message = {
        type: MessageType.SYSTEM,
        content: [
          {
            type: ContentType.TEXT,
            text: `Agent loop error: ${(err as Error).message}`,
          },
        ],
        isError: true,
      };
      this._messages.push(errorMsg);
      if (onMessage) onMessage(errorMsg);
    }

    const durationMs = Date.now() - startTime;

    // Calculate usage from messages
    let totalUsage: Usage | null = null;
    for (const msg of this._messages) {
      if (msg.usage) {
        const u = msg.usage;
        const msgUsage = new Usage({
          input: (u.input as number) ?? 0,
          output: (u.output as number) ?? 0,
          cacheRead: (u.cacheRead as number) ?? 0,
          cacheWrite: (u.cacheWrite as number) ?? 0,
          totalTokens: (u.totalTokens as number) ?? 0,
          cost: new Cost({
            total: (u.cost as number) ?? 0,
          }),
        });
        totalUsage = totalUsage ? totalUsage.add(msgUsage) : msgUsage;
      }
    }

    this._sessionUsage = totalUsage;

    // Check for errors in messages
    const hasError = this._messages.some((m) => m.isError);

    const processResult: ChildProcessResult = {
      args: ['pi-agent', 'in-process'],
      exitCode: hasError ? 1 : 0,
      stdout: '',
      stderr: '',
    };

    return {
      processResult,
      messages: this.getMessages(),
      stderrOutput: '',
      sessionUsage: this.getSessionUsage() ?? undefined,
      terminationReason: hasError
        ? TerminationReason.ERROR
        : TerminationReason.TASK_COMPLETE,
    };
  }
}
