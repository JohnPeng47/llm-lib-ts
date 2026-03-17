/**
 * Main entry point for llm-lib.
 * Re-exports the full public API matching the Python llm_lib package.
 */

import { ModelRegistry as _ModelRegistry } from './registry';

// ---------------------------------------------------------------------------
// Core unified interface (Phase 1)
// ---------------------------------------------------------------------------
export { ModelRegistry, ModelClient, _UsageLog } from './registry';
export type { LMPResponse } from './registry';
export { ModelCache, setTestName, getTestName } from './cache';
export {
  getModel,
  getModelById,
  getModels,
  getProviders,
  registerModel,
  supportsXhigh,
  modelsAreEqual,
  calculateCost,
} from './models';
export { stream, complete, streamSimple, completeSimple, setApiKey, getApiKey } from './stream';
export {
  extractJson,
  getJsonSchemaPrompt,
  getInstructorPrompt,
  parseResponse,
} from './structured';

// ---------------------------------------------------------------------------
// Types (Phase 1)
// ---------------------------------------------------------------------------
export type {
  Api,
  KnownProvider,
  Provider,
  ReasoningEffort,
  StopReason,
  CacheRetention,
  Transport,
  AnthropicEffort,
  GoogleThinkingLevel,
  ThinkingBudgets,
  TextContent,
  ThinkingContent,
  ImageContent,
  ToolCall,
  UserMessage,
  AssistantMessage,
  ToolResultMessage,
  Message,
  Tool,
  Context,
  ModelCost,
  Model,
  StreamOptions,
  SimpleStreamOptions,
  AnthropicOptions,
  OpenAICompletionsOptions,
  OpenAIResponsesOptions,
  GoogleOptions,
  MistralOptions,
  BedrockOptions,
  AzureOpenAIResponsesOptions,
  ProviderOptions,
  ThinkingConfig,
  OpenAICompletionsCompat,
  OpenAIResponsesCompat,
  OpenRouterRouting,
  VercelGatewayRouting,
  AssistantMessageEvent,
  StartEvent,
  TextStartEvent,
  TextDeltaEvent,
  TextEndEvent,
  ThinkingStartEvent,
  ThinkingDeltaEvent,
  ThinkingEndEvent,
  ToolCallStartEvent,
  ToolCallDeltaEvent,
  ToolCallEndEvent,
  DoneEvent,
  ErrorEvent,
} from './types';

export {
  ApiValues,
  KnownProviderValues,
  ThinkingLevelValues,
  StopReasonValues,
  CacheRetentionValues,
  TransportValues,
  AnthropicEffortValues,
  GoogleThinkingLevelValues,
  Cost,
  Usage,
  TextContentSchema,
  ThinkingContentSchema,
  ImageContentSchema,
  ToolCallSchema,
  UserMessageSchema,
  AssistantMessageSchema,
  ToolResultMessageSchema,
  ThinkingBudgetsSchema,
} from './types';

export type { ThinkingLevel } from './types';

// ---------------------------------------------------------------------------
// Resource params
// ---------------------------------------------------------------------------
export {
  ResourceTypeSchema,
  RequestPartSchema,
  ResourceSchema,
  UserIDSchema,
  RequestResourcesSchema,
  resourceTypeToPromptStr,
  EXTRACT_REQUESTS_PROMPT,
  EXTRACT_REQUESTS_PROMPT_V2,
} from './resource-params';
export type {
  ResourceType,
  RequestPart,
  Resource,
  UserID,
  RequestResources,
} from './resource-params';

// ---------------------------------------------------------------------------
// Event stream (Phase 2)
// ---------------------------------------------------------------------------
export { EventStream, AssistantMessageEventStream } from './event-stream';

// ---------------------------------------------------------------------------
// Session (Phase 2)
// ---------------------------------------------------------------------------
export { LLMSession, BackendType } from './session';

// ---------------------------------------------------------------------------
// Agent framework (Phases 3-5)
// ---------------------------------------------------------------------------
export {
  // Base classes
  Agent,
  AgentMode,
  // CLIAgent and aliases
  CLIAgent,
  BaseAgent,
  formatMessageForConsole,
  BACKEND_REGISTRY,
  // Backends
  AgentBackend,
  AgentStreamingBackend,
  CodexBackend,
  PiBackend,
  AgentTUIBackend,
  ClaudeTUIBackend,
  ClaudeTUIFastBackend,
  PiAgentBackend,
  // Message types
  ContentBlock,
  ContentType,
  MessageParseError,
  MessageType,
  SessionUsage,
  TerminationReason,
  // Tools
  BashTool,
  WriteTool,
  ReadTool,
  createDefaultTools,
  // Agent loop
  agentLoop,
  agentLoopContinue,
  // PiAgent
  PiAgent,
  // TUI harness
  TUIHarness,
  readFor,
  waitForPrompt,
  maybeAcceptSafetyScreen,
  maybeAcceptPermissionPrompt,
} from './agents';

export type {
  AgentResult,
  ChildProcessResult,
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
  ToolExecutionEndEvent,
  ToolExecutionStartEvent,
  ToolExecutionUpdateEvent,
  TransformContextFn,
  TurnEndEvent,
  TurnStartEvent,
  AgentState,
} from './agents';

// Re-export Message from agents/messages/types as AgentMsg to avoid conflict
// The core Message type is from ./types; the agent Message is from ./agents/messages/types
export type { Message as AgentMsg } from './agents/messages/types';

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------
export {
  shortHash,
  parseStreamingJson,
  sanitizeSurrogates,
  validateToolCall,
  validateToolArguments,
  isContextOverflow,
  getOverflowPatterns,
  OVERFLOW_PATTERNS,
} from './utils';

// ---------------------------------------------------------------------------
// LMP base class
// ---------------------------------------------------------------------------

/**
 * Abstract base class for Language Model Programs (LMPs).
 *
 * An LMP wraps a ModelRegistry and provides a structured interface
 * for repeated LLM invocations with model binding.
 */
export abstract class LMP {
  protected _registry: _ModelRegistry;

  constructor(llmConfig: Record<string, string>) {
    this._registry = new _ModelRegistry(llmConfig);
  }

  get registry(): _ModelRegistry {
    return this._registry;
  }
}
