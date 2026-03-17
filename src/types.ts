/**
 * Core types for the unified LLM provider interface.
 * TypeScript port of llm_lib/types.py
 */
import { z } from 'zod';

// ---------------------------------------------------------------------------
// String literal unions
// ---------------------------------------------------------------------------

export const ApiValues = [
  'openai-completions',
  'openai-responses',
  'anthropic-messages',
  'google-generative-ai',
  'mistral-conversations',
  'azure-openai-responses',
  'openai-codex-responses',
  'bedrock-converse-stream',
  'google-gemini-cli',
  'google-vertex',
] as const;
export type Api = (typeof ApiValues)[number];

export const KnownProviderValues = [
  'amazon-bedrock',
  'anthropic',
  'google',
  'google-gemini-cli',
  'google-antigravity',
  'google-vertex',
  'openai',
  'azure-openai-responses',
  'openai-codex',
  'github-copilot',
  'xai',
  'groq',
  'cerebras',
  'openrouter',
  'vercel-ai-gateway',
  'zai',
  'mistral',
  'minimax',
  'minimax-cn',
  'huggingface',
  'opencode',
  'opencode-go',
  'kimi-coding',
] as const;
export type KnownProvider = (typeof KnownProviderValues)[number];

/** Provider can be a known provider or any custom string. */
export type Provider = string;

export const ThinkingLevelValues = ['minimal', 'low', 'medium', 'high', 'xhigh'] as const;
export type ThinkingLevel = (typeof ThinkingLevelValues)[number];

/** Backward-compat alias */
export type ReasoningEffort = ThinkingLevel;

export const StopReasonValues = ['stop', 'length', 'toolUse', 'error', 'aborted'] as const;
export type StopReason = (typeof StopReasonValues)[number];

export const CacheRetentionValues = ['none', 'short', 'long'] as const;
export type CacheRetention = (typeof CacheRetentionValues)[number];

export const TransportValues = ['sse', 'websocket', 'auto'] as const;
export type Transport = (typeof TransportValues)[number];

export const AnthropicEffortValues = ['low', 'medium', 'high', 'max'] as const;
export type AnthropicEffort = (typeof AnthropicEffortValues)[number];

export const GoogleThinkingLevelValues = [
  'THINKING_LEVEL_UNSPECIFIED',
  'MINIMAL',
  'LOW',
  'MEDIUM',
  'HIGH',
] as const;
export type GoogleThinkingLevel = (typeof GoogleThinkingLevelValues)[number];

// ---------------------------------------------------------------------------
// ThinkingBudgets
// ---------------------------------------------------------------------------

export const ThinkingBudgetsSchema = z.object({
  minimal: z.number().int().optional(),
  low: z.number().int().optional(),
  medium: z.number().int().optional(),
  high: z.number().int().optional(),
});
export type ThinkingBudgets = z.infer<typeof ThinkingBudgetsSchema>;

// ---------------------------------------------------------------------------
// Content types (Zod schemas + inferred types)
// ---------------------------------------------------------------------------

export const TextContentSchema = z.object({
  type: z.literal('text'),
  text: z.string(),
  textSignature: z.string().optional(),
});
export type TextContent = z.infer<typeof TextContentSchema>;

export const ThinkingContentSchema = z.object({
  type: z.literal('thinking'),
  thinking: z.string(),
  thinkingSignature: z.string().optional(),
  redacted: z.boolean().optional(),
});
export type ThinkingContent = z.infer<typeof ThinkingContentSchema>;

export const ImageContentSchema = z.object({
  type: z.literal('image'),
  data: z.string(),
  mimeType: z.string(),
});
export type ImageContent = z.infer<typeof ImageContentSchema>;

export const ToolCallSchema = z.object({
  type: z.literal('toolCall'),
  id: z.string(),
  name: z.string(),
  arguments: z.record(z.unknown()),
  thoughtSignature: z.string().optional(),
});
export type ToolCall = z.infer<typeof ToolCallSchema>;

// ---------------------------------------------------------------------------
// Cost & Usage (classes with add())
// ---------------------------------------------------------------------------

export class Cost {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  total: number;

  constructor(init?: Partial<Cost>) {
    this.input = init?.input ?? 0;
    this.output = init?.output ?? 0;
    this.cacheRead = init?.cacheRead ?? 0;
    this.cacheWrite = init?.cacheWrite ?? 0;
    this.total = init?.total ?? 0;
  }

  add(other: Cost): Cost {
    return new Cost({
      input: this.input + other.input,
      output: this.output + other.output,
      cacheRead: this.cacheRead + other.cacheRead,
      cacheWrite: this.cacheWrite + other.cacheWrite,
      total: this.total + other.total,
    });
  }
}

export class Usage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  totalTokens: number;
  cost: Cost;

  constructor(init?: Partial<Usage>) {
    this.input = init?.input ?? 0;
    this.output = init?.output ?? 0;
    this.cacheRead = init?.cacheRead ?? 0;
    this.cacheWrite = init?.cacheWrite ?? 0;
    this.totalTokens = init?.totalTokens ?? 0;
    this.cost = init?.cost ?? new Cost();
  }

  add(other: Usage): Usage {
    return new Usage({
      input: this.input + other.input,
      output: this.output + other.output,
      cacheRead: this.cacheRead + other.cacheRead,
      cacheWrite: this.cacheWrite + other.cacheWrite,
      totalTokens: this.totalTokens + other.totalTokens,
      cost: this.cost.add(other.cost),
    });
  }
}

// ---------------------------------------------------------------------------
// Messages (Zod schemas for validation + discriminated union)
// ---------------------------------------------------------------------------

export const UserMessageSchema = z.object({
  role: z.literal('user'),
  content: z.union([
    z.string(),
    z.array(z.discriminatedUnion('type', [TextContentSchema, ImageContentSchema])),
  ]),
  timestamp: z.number().int(),
});
export type UserMessage = z.infer<typeof UserMessageSchema>;

export const AssistantMessageSchema = z.object({
  role: z.literal('assistant'),
  content: z.array(
    z.discriminatedUnion('type', [TextContentSchema, ThinkingContentSchema, ToolCallSchema])
  ),
  api: z.enum(ApiValues),
  provider: z.string(),
  model: z.string(),
  usage: z.any(), // Usage class instance
  stopReason: z.enum(StopReasonValues),
  errorMessage: z.string().optional(),
  timestamp: z.number().int(),
});
export type AssistantMessage = z.infer<typeof AssistantMessageSchema>;

export const ToolResultMessageSchema = z.object({
  role: z.literal('toolResult'),
  toolCallId: z.string(),
  toolName: z.string(),
  content: z.array(
    z.discriminatedUnion('type', [TextContentSchema, ImageContentSchema])
  ),
  details: z.any().optional(),
  isError: z.boolean().default(false),
  timestamp: z.number().int(),
});
export type ToolResultMessage = z.infer<typeof ToolResultMessageSchema>;

export type Message = UserMessage | AssistantMessage | ToolResultMessage;

// ---------------------------------------------------------------------------
// Tool, Context, ModelCost, Model
// ---------------------------------------------------------------------------

export interface Tool {
  name: string;
  description: string;
  parameters: Record<string, unknown>; // JSON Schema
}

export interface Context {
  systemPrompt?: string;
  messages: Message[];
  tools?: Tool[];
}

export interface ModelCost {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

// ---------------------------------------------------------------------------
// Compat settings
// ---------------------------------------------------------------------------

export interface OpenRouterRouting {
  only?: string[];
  order?: string[];
}

export interface VercelGatewayRouting {
  only?: string[];
  order?: string[];
}

export interface OpenAICompletionsCompat {
  supportsStore?: boolean;
  supportsDeveloperRole?: boolean;
  supportsReasoningEffort?: boolean;
  reasoningEffortMap?: Record<string, string>;
  supportsUsageInStreaming?: boolean;
  maxTokensField?: 'max_completion_tokens' | 'max_tokens';
  requiresToolResultName?: boolean;
  requiresAssistantAfterToolResult?: boolean;
  requiresThinkingAsText?: boolean;
  thinkingFormat?: 'openai' | 'zai' | 'qwen';
  openRouterRouting?: OpenRouterRouting;
  vercelGatewayRouting?: VercelGatewayRouting;
  supportsStrictMode?: boolean;
}

export interface OpenAIResponsesCompat {}

export interface Model {
  id: string;
  name: string;
  api: Api;
  provider: Provider;
  baseUrl: string;
  reasoning: boolean;
  input: Array<'text' | 'image'>;
  cost: ModelCost;
  contextWindow: number;
  maxTokens: number;
  headers?: Record<string, string>;
  compat?: OpenAICompletionsCompat | OpenAIResponsesCompat;
}

// ---------------------------------------------------------------------------
// Provider option types
// ---------------------------------------------------------------------------

export interface StreamOptions {
  temperature?: number;
  maxTokens?: number;
  apiKey?: string;
  transport?: Transport;
  cacheRetention?: CacheRetention;
  sessionId?: string;
  headers?: Record<string, string>;
  maxRetryDelayMs?: number;
  metadata?: Record<string, unknown>;
}

export interface SimpleStreamOptions extends StreamOptions {
  reasoning?: ThinkingLevel;
  thinkingBudgets?: ThinkingBudgets;
}

export interface AnthropicOptions extends StreamOptions {
  thinkingEnabled?: boolean;
  thinkingBudgetTokens?: number;
  effort?: AnthropicEffort;
  interleavedThinking?: boolean;
  toolChoice?: 'auto' | 'any' | 'none' | { type: string; name: string };
}

export interface OpenAICompletionsOptions extends StreamOptions {
  reasoningEffort?: ThinkingLevel;
  toolChoice?:
    | 'auto'
    | 'none'
    | 'required'
    | { type: string; function: { name: string } };
}

export interface OpenAIResponsesOptions extends StreamOptions {
  reasoningEffort?: ThinkingLevel;
  reasoningSummary?: 'auto' | 'detailed' | 'concise';
  serviceTier?: string;
}

export interface ThinkingConfig {
  enabled: boolean;
  budgetTokens?: number;
  level?: GoogleThinkingLevel;
}

export interface GoogleOptions extends StreamOptions {
  thinking?: ThinkingConfig;
  toolChoice?: 'auto' | 'none' | 'any';
}

export interface MistralOptions extends StreamOptions {
  toolChoice?: 'auto' | 'none' | 'any' | 'required';
  promptMode?: boolean;
}

export interface BedrockOptions extends StreamOptions {
  region?: string;
  profile?: string;
  toolChoice?: 'auto' | 'any' | 'none' | { type: string; name: string };
  reasoning?: ThinkingLevel;
  thinkingBudgets?: ThinkingBudgets;
  interleavedThinking?: boolean;
}

export interface AzureOpenAIResponsesOptions extends StreamOptions {
  reasoningEffort?: ThinkingLevel;
  reasoningSummary?: 'auto' | 'detailed' | 'concise';
  azureApiVersion?: string;
  azureResourceName?: string;
  azureBaseUrl?: string;
  azureDeploymentName?: string;
}

export type ProviderOptions =
  | AnthropicOptions
  | OpenAICompletionsOptions
  | OpenAIResponsesOptions
  | GoogleOptions
  | MistralOptions
  | BedrockOptions
  | AzureOpenAIResponsesOptions
  | StreamOptions;

// ---------------------------------------------------------------------------
// Streaming event types
// ---------------------------------------------------------------------------

export interface StartEvent {
  type: 'start';
  partial: AssistantMessage;
}

export interface TextStartEvent {
  type: 'text_start';
  contentIndex: number;
  partial: AssistantMessage;
}

export interface TextDeltaEvent {
  type: 'text_delta';
  contentIndex: number;
  delta: string;
  partial: AssistantMessage;
}

export interface TextEndEvent {
  type: 'text_end';
  contentIndex: number;
  content: string;
  partial: AssistantMessage;
}

export interface ThinkingStartEvent {
  type: 'thinking_start';
  contentIndex: number;
  partial: AssistantMessage;
}

export interface ThinkingDeltaEvent {
  type: 'thinking_delta';
  contentIndex: number;
  delta: string;
  partial: AssistantMessage;
}

export interface ThinkingEndEvent {
  type: 'thinking_end';
  contentIndex: number;
  content: string;
  partial: AssistantMessage;
}

export interface ToolCallStartEvent {
  type: 'toolcall_start';
  contentIndex: number;
  partial: AssistantMessage;
}

export interface ToolCallDeltaEvent {
  type: 'toolcall_delta';
  contentIndex: number;
  delta: string;
  partial: AssistantMessage;
}

export interface ToolCallEndEvent {
  type: 'toolcall_end';
  contentIndex: number;
  toolCall: ToolCall;
  partial: AssistantMessage;
}

export interface DoneEvent {
  type: 'done';
  reason: StopReason;
  message: AssistantMessage;
}

export interface ErrorEvent {
  type: 'error';
  reason: StopReason;
  error: AssistantMessage;
}

export type AssistantMessageEvent =
  | StartEvent
  | TextStartEvent
  | TextDeltaEvent
  | TextEndEvent
  | ThinkingStartEvent
  | ThinkingDeltaEvent
  | ThinkingEndEvent
  | ToolCallStartEvent
  | ToolCallDeltaEvent
  | ToolCallEndEvent
  | DoneEvent
  | ErrorEvent;
