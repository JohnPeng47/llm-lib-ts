/**
 * Agent class that uses the agent-loop directly.
 * No transport abstraction -- calls streamSimple via the loop.
 * TypeScript port of agents/pi_agent.py
 */

import { streamSimple } from '../stream';

import type {
  AssistantMessage,
  ImageContent,
  Message,
  Model,
  TextContent,
  ThinkingContent,
  ToolCall,
} from '../types';
import { Usage } from '../types';

import type {
  AgentContext,
  AgentEvent,
  AgentLoopConfig,
  AgentMessage,
  AgentTool,
  ConvertToLlmFn,
  GetApiKeyFn,
  StreamFn,
  TransformContextFn,
} from './agent-types';
import type { ThinkingLevel } from './agent-types';

import { agentLoop, agentLoopContinue } from './agent-loop';

// ---------------------------------------------------------------------------
// Default LLM conversion
// ---------------------------------------------------------------------------

function defaultConvertToLlm(messages: AgentMessage[]): Message[] {
  return messages.filter(
    (m) =>
      'role' in m &&
      ((m as { role: string }).role === 'user' ||
        (m as { role: string }).role === 'assistant' ||
        (m as { role: string }).role === 'toolResult'),
  ) as Message[];
}

// ---------------------------------------------------------------------------
// AgentState
// ---------------------------------------------------------------------------

export interface AgentState {
  systemPrompt: string;
  model: Model | null;
  thinkingLevel: ThinkingLevel;
  tools: AgentTool[];
  messages: AgentMessage[];
  isStreaming: boolean;
  streamMessage: AgentMessage | null;
  pendingToolCalls: Set<string>;
  error: string | null;
}

// ---------------------------------------------------------------------------
// PiAgent
// ---------------------------------------------------------------------------

export class PiAgent {
  private _state: AgentState;
  private _convertToLlm: ConvertToLlmFn;
  private _transformContext?: TransformContextFn;
  private _steeringMode: 'all' | 'one-at-a-time';
  private _followUpMode: 'all' | 'one-at-a-time';
  private _sessionId: string | null;
  private _thinkingBudgets: Record<string, number> | null;
  private _maxRetryDelayMs: number | null;

  streamFn: StreamFn;
  getApiKey?: GetApiKeyFn;

  private _listeners: Set<(event: AgentEvent) => void>;
  private _steeringQueue: AgentMessage[];
  private _followUpQueue: AgentMessage[];
  private _runningPromise: Promise<void> | null;
  private _runningResolve: (() => void) | null;
  private _aborted: boolean;

  constructor(opts?: {
    model?: Model | null;
    systemPrompt?: string;
    tools?: AgentTool[];
    thinkingLevel?: ThinkingLevel;
    convertToLlm?: ConvertToLlmFn;
    transformContext?: TransformContextFn;
    steeringMode?: 'all' | 'one-at-a-time';
    followUpMode?: 'all' | 'one-at-a-time';
    streamFn?: StreamFn;
    sessionId?: string | null;
    getApiKey?: GetApiKeyFn;
    thinkingBudgets?: Record<string, number> | null;
    maxRetryDelayMs?: number | null;
  }) {
    this._state = {
      systemPrompt: opts?.systemPrompt ?? '',
      model: opts?.model ?? null,
      thinkingLevel: opts?.thinkingLevel ?? 'off',
      tools: opts?.tools ?? [],
      messages: [],
      isStreaming: false,
      streamMessage: null,
      pendingToolCalls: new Set(),
      error: null,
    };
    this._convertToLlm = opts?.convertToLlm ?? defaultConvertToLlm;
    this._transformContext = opts?.transformContext;
    this._steeringMode = opts?.steeringMode ?? 'one-at-a-time';
    this._followUpMode = opts?.followUpMode ?? 'one-at-a-time';
    this.streamFn = opts?.streamFn ?? (streamSimple as unknown as StreamFn);
    this._sessionId = opts?.sessionId ?? null;
    this.getApiKey = opts?.getApiKey;
    this._thinkingBudgets = opts?.thinkingBudgets ?? null;
    this._maxRetryDelayMs = opts?.maxRetryDelayMs ?? null;

    this._listeners = new Set();
    this._steeringQueue = [];
    this._followUpQueue = [];
    this._runningPromise = null;
    this._runningResolve = null;
    this._aborted = false;
  }

  // -- Properties --

  get state(): AgentState {
    return this._state;
  }

  get sessionId(): string | null {
    return this._sessionId;
  }

  set sessionId(value: string | null) {
    this._sessionId = value;
  }

  get thinkingBudgets(): Record<string, number> | null {
    return this._thinkingBudgets;
  }

  set thinkingBudgets(value: Record<string, number> | null) {
    this._thinkingBudgets = value;
  }

  get maxRetryDelayMs(): number | null {
    return this._maxRetryDelayMs;
  }

  set maxRetryDelayMs(value: number | null) {
    this._maxRetryDelayMs = value;
  }

  // -- Event subscription --

  subscribe(fn: (event: AgentEvent) => void): () => void {
    this._listeners.add(fn);
    return () => {
      this._listeners.delete(fn);
    };
  }

  private _emit(event: AgentEvent): void {
    for (const listener of this._listeners) {
      listener(event);
    }
  }

  // -- State mutators --

  setSystemPrompt(prompt: string): void {
    this._state.systemPrompt = prompt;
  }

  setModel(model: Model): void {
    this._state.model = model;
  }

  setThinkingLevel(level: ThinkingLevel): void {
    this._state.thinkingLevel = level;
  }

  setTools(tools: AgentTool[]): void {
    this._state.tools = tools;
  }

  setSteeringMode(mode: 'all' | 'one-at-a-time'): void {
    this._steeringMode = mode;
  }

  setFollowUpMode(mode: 'all' | 'one-at-a-time'): void {
    this._followUpMode = mode;
  }

  replaceMessages(messages: AgentMessage[]): void {
    this._state.messages = [...messages];
  }

  appendMessage(message: AgentMessage): void {
    this._state.messages = [...this._state.messages, message];
  }

  clearMessages(): void {
    this._state.messages = [];
  }

  // -- Steering / follow-up queues --

  steer(message: AgentMessage): void {
    this._steeringQueue.push(message);
  }

  followUp(message: AgentMessage): void {
    this._followUpQueue.push(message);
  }

  clearSteeringQueue(): void {
    this._steeringQueue.length = 0;
  }

  clearFollowUpQueue(): void {
    this._followUpQueue.length = 0;
  }

  clearAllQueues(): void {
    this._steeringQueue.length = 0;
    this._followUpQueue.length = 0;
  }

  hasQueuedMessages(): boolean {
    return this._steeringQueue.length > 0 || this._followUpQueue.length > 0;
  }

  private _dequeueSteering(): AgentMessage[] {
    if (this._steeringMode === 'one-at-a-time') {
      if (this._steeringQueue.length > 0) {
        return [this._steeringQueue.shift()!];
      }
      return [];
    }
    const msgs = [...this._steeringQueue];
    this._steeringQueue.length = 0;
    return msgs;
  }

  private _dequeueFollowUp(): AgentMessage[] {
    if (this._followUpMode === 'one-at-a-time') {
      if (this._followUpQueue.length > 0) {
        return [this._followUpQueue.shift()!];
      }
      return [];
    }
    const msgs = [...this._followUpQueue];
    this._followUpQueue.length = 0;
    return msgs;
  }

  // -- Lifecycle --

  abort(): void {
    this._aborted = true;
  }

  reset(): void {
    this._state.messages = [];
    this._state.isStreaming = false;
    this._state.streamMessage = null;
    this._state.pendingToolCalls = new Set();
    this._state.error = null;
    this._steeringQueue.length = 0;
    this._followUpQueue.length = 0;
  }

  async waitForIdle(): Promise<void> {
    if (this._runningPromise) {
      await this._runningPromise;
    }
  }

  // -- Prompt / Continue --

  async prompt(
    input: string | AgentMessage | AgentMessage[],
    images?: ImageContent[],
  ): Promise<void> {
    if (this._state.isStreaming) {
      throw new Error(
        'Agent is already processing. Use steer() or followUp() to queue messages.',
      );
    }

    const model = this._state.model;
    if (!model) {
      throw new Error('No model configured');
    }

    let msgs: AgentMessage[];
    if (Array.isArray(input)) {
      msgs = input;
    } else if (typeof input === 'string') {
      const content: Array<TextContent | ImageContent> = [
        { type: 'text' as const, text: input },
      ];
      if (images) {
        content.push(...images);
      }
      msgs = [
        {
          role: 'user' as const,
          content,
          timestamp: Date.now(),
        },
      ];
    } else {
      msgs = [input];
    }

    await this._runLoop(msgs);
  }

  async continue_(): Promise<void> {
    if (this._state.isStreaming) {
      throw new Error('Agent is already processing.');
    }

    const messages = this._state.messages;
    if (!messages.length) {
      throw new Error('No messages to continue from');
    }

    const last = messages[messages.length - 1];
    if ('role' in last && (last as { role: string }).role === 'assistant') {
      const queuedSteering = this._dequeueSteering();
      if (queuedSteering.length > 0) {
        await this._runLoop(queuedSteering, true);
        return;
      }

      const queuedFollowUp = this._dequeueFollowUp();
      if (queuedFollowUp.length > 0) {
        await this._runLoop(queuedFollowUp);
        return;
      }

      throw new Error('Cannot continue from message role: assistant');
    }

    await this._runLoop(undefined);
  }

  private async _runLoop(
    messages?: AgentMessage[],
    skipInitialSteeringPoll = false,
  ): Promise<void> {
    const model = this._state.model;
    if (!model) {
      throw new Error('No model configured');
    }

    this._runningPromise = new Promise<void>((resolve) => {
      this._runningResolve = resolve;
    });
    this._aborted = false;
    this._state.isStreaming = true;
    this._state.streamMessage = null;
    this._state.error = null;

    const reasoning =
      this._state.thinkingLevel === 'off' ? undefined : this._state.thinkingLevel;

    const context: AgentContext = {
      systemPrompt: this._state.systemPrompt,
      messages: [...this._state.messages],
      tools: this._state.tools.length > 0 ? this._state.tools : undefined,
    };

    let skip = skipInitialSteeringPoll;

    const getSteering = async (): Promise<AgentMessage[]> => {
      if (skip) {
        skip = false;
        return [];
      }
      return this._dequeueSteering();
    };

    const getFollowUp = async (): Promise<AgentMessage[]> => {
      return this._dequeueFollowUp();
    };

    const config: AgentLoopConfig = {
      model,
      reasoning: reasoning as string | undefined,
      thinkingBudgets: this._thinkingBudgets ?? undefined,
      convertToLlm: this._convertToLlm,
      transformContext: this._transformContext,
      getApiKey: this.getApiKey,
      getSteeringMessages: getSteering,
      getFollowUpMessages: getFollowUp,
    };

    let partial: AgentMessage | null = null;

    try {
      const stream =
        messages !== undefined
          ? agentLoop(messages, context, config, this.streamFn as unknown as StreamFn)
          : agentLoopContinue(context, config, this.streamFn as unknown as StreamFn);

      for await (const event of stream) {
        const e = event as unknown as Record<string, unknown>;
        const etype = e.type as string;

        if (etype === 'message_start') {
          const msg = e.message as AgentMessage | null;
          partial = msg;
          this._state.streamMessage = msg;
        } else if (etype === 'message_update') {
          const msg = e.message as AgentMessage | null;
          partial = msg;
          this._state.streamMessage = msg;
        } else if (etype === 'message_end') {
          const msg = e.message as AgentMessage | null;
          partial = null;
          this._state.streamMessage = null;
          if (msg) {
            this.appendMessage(msg);
          }
        } else if (etype === 'tool_execution_start') {
          const tcId = e.toolCallId as string | undefined;
          if (tcId) {
            this._state.pendingToolCalls = new Set([
              ...this._state.pendingToolCalls,
              tcId,
            ]);
          }
        } else if (etype === 'tool_execution_end') {
          const tcId = e.toolCallId as string | undefined;
          if (tcId) {
            const next = new Set(this._state.pendingToolCalls);
            next.delete(tcId);
            this._state.pendingToolCalls = next;
          }
        } else if (etype === 'turn_end') {
          const msg = e.message as Record<string, unknown> | null;
          if (msg && msg.errorMessage) {
            this._state.error = msg.errorMessage as string;
          }
        } else if (etype === 'agent_end') {
          this._state.isStreaming = false;
          this._state.streamMessage = null;
        }

        this._emit(event);
      }

      // Handle remaining partial message
      if (partial && 'role' in partial && (partial as { role: string }).role === 'assistant') {
        const p = partial as AssistantMessage;
        if (p.content && p.content.length > 0) {
          const hasContent = p.content.some((c) => {
            if (c.type === 'thinking') {
              return ((c as ThinkingContent).thinking ?? '').trim().length > 0;
            }
            if (c.type === 'text') {
              return ((c as TextContent).text ?? '').trim().length > 0;
            }
            if (c.type === 'toolCall') {
              return ((c as ToolCall).name ?? '').trim().length > 0;
            }
            return false;
          });
          if (hasContent) {
            this.appendMessage(partial);
          }
        }
      }
    } catch (err) {
      const errorMsg: AssistantMessage = {
        role: 'assistant' as const,
        content: [{ type: 'text' as const, text: '' }],
        api: model.api,
        provider: model.provider,
        model: model.id,
        usage: new Usage(),
        stopReason: 'error' as const,
        errorMessage: String(err),
        timestamp: Date.now(),
      };
      this.appendMessage(errorMsg);
      this._state.error = String(err);
      this._emit({ type: 'agent_end', messages: [errorMsg] } as unknown as AgentEvent);
    } finally {
      this._state.isStreaming = false;
      this._state.streamMessage = null;
      this._state.pendingToolCalls = new Set();
      this._aborted = false;
      if (this._runningResolve) {
        this._runningResolve();
      }
      this._runningPromise = null;
      this._runningResolve = null;
    }
  }
}
