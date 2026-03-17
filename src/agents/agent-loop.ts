/**
 * Agent loop that works with AgentMessage throughout.
 * Transforms to Message[] only at the LLM call boundary.
 * TypeScript port of agents/agent_loop.py
 */

import { EventStream } from '../event-stream';
import { streamSimple } from '../stream';

import type {
  AssistantMessage,
  AssistantMessageEvent,
  Context,
  SimpleStreamOptions,
  TextContent,
  ToolCall,
  ToolResultMessage,
} from '../types';
import { Usage } from '../types';

import type {
  AgentContext,
  AgentEvent,
  AgentLoopConfig,
  AgentMessage,
  AgentTool,
  AgentToolResult,
  GetSteeringMessagesFn,
  StreamFn,
} from './agent-types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function evt(type: string, extra?: Record<string, unknown>): AgentEvent {
  return { type, ...extra } as unknown as AgentEvent;
}

function isToolCall(c: unknown): c is ToolCall {
  return (c as ToolCall)?.type === 'toolCall';
}

// ---------------------------------------------------------------------------
// createAgentStream
// ---------------------------------------------------------------------------

function createAgentStream(): EventStream<AgentEvent, AgentMessage[]> {
  return new EventStream<AgentEvent, AgentMessage[]>(
    (event) => (event as unknown as { type: string }).type === 'agent_end',
    (event) => ((event as unknown as { messages: AgentMessage[] }).messages ?? []),
  );
}

// ---------------------------------------------------------------------------
// agentLoop
// ---------------------------------------------------------------------------

export function agentLoop(
  prompts: AgentMessage[],
  context: AgentContext,
  config: AgentLoopConfig,
  streamFn?: StreamFn,
): EventStream<AgentEvent, AgentMessage[]> {
  const es = createAgentStream();

  es.setProducer(async () => {
    const newMessages: AgentMessage[] = [...prompts];
    const currentContext: AgentContext = {
      systemPrompt: context.systemPrompt,
      messages: [...context.messages, ...prompts],
      tools: context.tools,
    };

    es.push(evt('agent_start'));
    es.push(evt('turn_start'));
    for (const prompt of prompts) {
      es.push(evt('message_start', { message: prompt }));
      es.push(evt('message_end', { message: prompt }));
    }

    await runLoop(currentContext, newMessages, config, es, streamFn);
  });

  return es;
}

// ---------------------------------------------------------------------------
// agentLoopContinue
// ---------------------------------------------------------------------------

export function agentLoopContinue(
  context: AgentContext,
  config: AgentLoopConfig,
  streamFn?: StreamFn,
): EventStream<AgentEvent, AgentMessage[]> {
  if (!context.messages.length) {
    throw new Error('Cannot continue: no messages in context');
  }

  const last = context.messages[context.messages.length - 1];
  if ('role' in last && (last as { role: string }).role === 'assistant') {
    throw new Error('Cannot continue from message role: assistant');
  }

  const es = createAgentStream();

  es.setProducer(async () => {
    const newMessages: AgentMessage[] = [];
    const currentContext: AgentContext = {
      systemPrompt: context.systemPrompt,
      messages: [...context.messages],
      tools: context.tools,
    };

    es.push(evt('agent_start'));
    es.push(evt('turn_start'));

    await runLoop(currentContext, newMessages, config, es, streamFn);
  });

  return es;
}

// ---------------------------------------------------------------------------
// runLoop
// ---------------------------------------------------------------------------

async function runLoop(
  currentContext: AgentContext,
  newMessages: AgentMessage[],
  config: AgentLoopConfig,
  stream: EventStream<AgentEvent, AgentMessage[]>,
  streamFn?: StreamFn,
): Promise<void> {
  let firstTurn = true;

  // Check for steering messages at start
  let pending: AgentMessage[] = [];
  if (config.getSteeringMessages) {
    pending = (await config.getSteeringMessages()) ?? [];
  }

  while (true) {
    let hasMoreToolCalls = true;
    let steeringAfterTools: AgentMessage[] | null = null;

    while (hasMoreToolCalls || pending.length > 0) {
      if (!firstTurn) {
        stream.push(evt('turn_start'));
      } else {
        firstTurn = false;
      }

      // Inject pending messages before next assistant response
      if (pending.length > 0) {
        for (const msg of pending) {
          stream.push(evt('message_start', { message: msg }));
          stream.push(evt('message_end', { message: msg }));
          currentContext.messages.push(msg);
          newMessages.push(msg);
        }
        pending = [];
      }

      // Stream assistant response
      const message = await streamAssistantResponse(
        currentContext, config, stream, streamFn,
      );
      newMessages.push(message);

      if (message.stopReason === 'error' || message.stopReason === 'aborted') {
        stream.push(evt('turn_end', { message, toolResults: [] }));
        stream.push(evt('agent_end', { messages: newMessages }));
        stream.end(newMessages);
        return;
      }

      // Check for tool calls
      const toolCalls = message.content.filter(isToolCall);
      hasMoreToolCalls = toolCalls.length > 0;

      const toolResults: ToolResultMessage[] = [];
      if (hasMoreToolCalls) {
        const execution = await executeToolCalls(
          currentContext.tools ?? null,
          message,
          stream,
          config.getSteeringMessages,
        );
        toolResults.push(...execution.toolResults);
        steeringAfterTools = execution.steeringMessages ?? null;

        for (const result of toolResults) {
          currentContext.messages.push(result);
          newMessages.push(result);
        }
      }

      stream.push(evt('turn_end', { message, toolResults }));

      // Get steering messages after turn completes
      if (steeringAfterTools) {
        pending = steeringAfterTools;
        steeringAfterTools = null;
      } else if (config.getSteeringMessages) {
        pending = (await config.getSteeringMessages()) ?? [];
      } else {
        pending = [];
      }
    }

    // Agent would stop here. Check for follow-up messages.
    let followUps: AgentMessage[] = [];
    if (config.getFollowUpMessages) {
      followUps = (await config.getFollowUpMessages()) ?? [];
    }

    if (followUps.length > 0) {
      pending = followUps;
      continue;
    }

    break;
  }

  stream.push(evt('agent_end', { messages: newMessages }));
  stream.end(newMessages);
}

// ---------------------------------------------------------------------------
// streamAssistantResponse
// ---------------------------------------------------------------------------

async function streamAssistantResponse(
  context: AgentContext,
  config: AgentLoopConfig,
  stream: EventStream<AgentEvent, AgentMessage[]>,
  streamFn?: StreamFn,
): Promise<AssistantMessage> {
  let messages = context.messages;

  // Apply context transform if configured
  if (config.transformContext) {
    messages = await config.transformContext(messages);
  }

  // Convert to LLM-compatible messages
  const convertFn = config.convertToLlm ?? ((msgs: AgentMessage[]) => msgs);
  let llmMessages = convertFn(messages);
  if (llmMessages instanceof Promise) {
    llmMessages = await llmMessages;
  }

  // Build LLM context
  const llmContext: Context = {
    systemPrompt: context.systemPrompt,
    messages: llmMessages as import('../types').Message[],
    tools: context.tools,
  };

  const fn = (streamFn ?? streamSimple) as typeof streamSimple;

  // Resolve API key (important for expiring tokens)
  let resolvedApiKey = config.apiKey;
  if (config.getApiKey) {
    let key = config.getApiKey(config.model.provider);
    if (key instanceof Promise) {
      key = await key;
    }
    if (key) {
      resolvedApiKey = key as string;
    }
  }

  const opts: SimpleStreamOptions = {
    temperature: config.temperature,
    maxTokens: config.maxTokens,
    apiKey: resolvedApiKey,
    reasoning: config.reasoning as import('../types').ThinkingLevel | undefined,
    thinkingBudgets: config.thinkingBudgets as import('../types').ThinkingBudgets | undefined,
  };

  const response = fn(config.model, llmContext, opts);

  let partialMessage: AssistantMessage | null = null;
  let addedPartial = false;

  for await (const event of response) {
    const etype = event.type;

    if (etype === 'start') {
      partialMessage = event.partial;
      context.messages.push(partialMessage);
      addedPartial = true;
      stream.push(evt('message_start', { message: partialMessage }));
    } else if (
      etype === 'text_start' || etype === 'text_delta' || etype === 'text_end' ||
      etype === 'thinking_start' || etype === 'thinking_delta' || etype === 'thinking_end' ||
      etype === 'toolcall_start' || etype === 'toolcall_delta' || etype === 'toolcall_end'
    ) {
      if (partialMessage) {
        partialMessage = (event as { partial: AssistantMessage }).partial;
        context.messages[context.messages.length - 1] = partialMessage;
        stream.push(evt('message_update', {
          message: partialMessage,
          assistantMessageEvent: event,
        }));
      }
    } else if (etype === 'done' || etype === 'error') {
      const finalMessage = await response.result();
      if (addedPartial) {
        context.messages[context.messages.length - 1] = finalMessage;
      } else {
        context.messages.push(finalMessage);
      }
      if (!addedPartial) {
        stream.push(evt('message_start', { message: finalMessage }));
      }
      stream.push(evt('message_end', { message: finalMessage }));
      return finalMessage;
    }
  }

  return response.result();
}

// ---------------------------------------------------------------------------
// executeToolCalls
// ---------------------------------------------------------------------------

async function executeToolCalls(
  tools: AgentTool[] | null,
  assistantMessage: AssistantMessage,
  stream: EventStream<AgentEvent, AgentMessage[]>,
  getSteeringMessages?: GetSteeringMessagesFn,
): Promise<{ toolResults: ToolResultMessage[]; steeringMessages?: AgentMessage[] }> {
  const toolCalls = assistantMessage.content.filter(isToolCall);
  const results: ToolResultMessage[] = [];
  let steeringMessages: AgentMessage[] | undefined;

  for (let i = 0; i < toolCalls.length; i++) {
    const toolCall = toolCalls[i];
    const tool = tools?.find((t) => t.name === toolCall.name) ?? null;

    stream.push(evt('tool_execution_start', {
      toolCallId: toolCall.id,
      toolName: toolCall.name,
      args: toolCall.arguments,
    }));

    let result: AgentToolResult;
    let isError = false;

    try {
      if (!tool) {
        throw new Error(`Tool ${toolCall.name} not found`);
      }

      const onUpdate = (partialResult: AgentToolResult): void => {
        stream.push(evt('tool_execution_update', {
          toolCallId: toolCall.id,
          toolName: toolCall.name,
          args: toolCall.arguments,
          partialResult,
        }));
      };

      result = await tool.execute(toolCall.id, toolCall.arguments, onUpdate);
    } catch (e) {
      result = {
        content: [{ type: 'text' as const, text: String(e) }],
        details: {},
      };
      isError = true;
    }

    stream.push(evt('tool_execution_end', {
      toolCallId: toolCall.id,
      toolName: toolCall.name,
      result,
      isError,
    }));

    const toolResultMessage: ToolResultMessage = {
      role: 'toolResult' as const,
      toolCallId: toolCall.id,
      toolName: toolCall.name,
      content: result.content,
      details: result.details,
      isError,
      timestamp: Date.now(),
    };

    results.push(toolResultMessage);
    stream.push(evt('message_start', { message: toolResultMessage }));
    stream.push(evt('message_end', { message: toolResultMessage }));

    // Check for steering messages -- skip remaining tools if user interrupted
    if (getSteeringMessages) {
      const steering = await getSteeringMessages();
      if (steering && steering.length > 0) {
        steeringMessages = steering;
        for (const skipped of toolCalls.slice(i + 1)) {
          results.push(skipToolCall(skipped, stream));
        }
        break;
      }
    }
  }

  return { toolResults: results, steeringMessages };
}

// ---------------------------------------------------------------------------
// skipToolCall
// ---------------------------------------------------------------------------

function skipToolCall(
  toolCall: ToolCall,
  stream: EventStream<AgentEvent, AgentMessage[]>,
): ToolResultMessage {
  const result: AgentToolResult = {
    content: [{ type: 'text' as const, text: 'Skipped due to queued user message.' }],
    details: {},
  };

  stream.push(evt('tool_execution_start', {
    toolCallId: toolCall.id,
    toolName: toolCall.name,
    args: toolCall.arguments,
  }));
  stream.push(evt('tool_execution_end', {
    toolCallId: toolCall.id,
    toolName: toolCall.name,
    result,
    isError: true,
  }));

  const toolResultMessage: ToolResultMessage = {
    role: 'toolResult' as const,
    toolCallId: toolCall.id,
    toolName: toolCall.name,
    content: result.content,
    details: {},
    isError: true,
    timestamp: Date.now(),
  };

  stream.push(evt('message_start', { message: toolResultMessage }));
  stream.push(evt('message_end', { message: toolResultMessage }));

  return toolResultMessage;
}
