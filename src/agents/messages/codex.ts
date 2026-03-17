/**
 * Codex protocol types and parsers.
 *
 * TypeScript port of agents/messages/codex.py.
 * Corresponds to the Rust protocol definitions in codex-rs/protocol/src/protocol.rs.
 */

import { z } from 'zod';
import {
  ContentBlock,
  ContentType,
  Message,
  MessageType,
} from './types';

// =============================================================================
// Enums
// =============================================================================

export const AskForApproval = {
  UNTRUSTED: 'untrusted',
  ON_FAILURE: 'on-failure',
  ON_REQUEST: 'on-request',
  NEVER: 'never',
} as const;
export type AskForApproval =
  (typeof AskForApproval)[keyof typeof AskForApproval];

export const ExecOutputStream = {
  STDOUT: 'stdout',
  STDERR: 'stderr',
} as const;
export type ExecOutputStream =
  (typeof ExecOutputStream)[keyof typeof ExecOutputStream];

export const ExecCommandSource = {
  AGENT: 'agent',
  USER_SHELL: 'user_shell',
  UNIFIED_EXEC_STARTUP: 'unified_exec_startup',
  UNIFIED_EXEC_INTERACTION: 'unified_exec_interaction',
} as const;
export type ExecCommandSource =
  (typeof ExecCommandSource)[keyof typeof ExecCommandSource];

export const TurnAbortReason = {
  INTERRUPTED: 'interrupted',
  REPLACED: 'replaced',
  REVIEW_ENDED: 'review_ended',
} as const;
export type TurnAbortReason =
  (typeof TurnAbortReason)[keyof typeof TurnAbortReason];

export const McpAuthStatus = {
  UNSUPPORTED: 'unsupported',
  NOT_LOGGED_IN: 'not_logged_in',
  BEARER_TOKEN: 'bearer_token',
  OAUTH: 'oauth',
} as const;
export type McpAuthStatus =
  (typeof McpAuthStatus)[keyof typeof McpAuthStatus];

export const SkillScope = {
  USER: 'user',
  REPO: 'repo',
} as const;
export type SkillScope = (typeof SkillScope)[keyof typeof SkillScope];

export const SessionSource = {
  CLI: 'cli',
  VSCODE: 'vscode',
  EXEC: 'exec',
  MCP: 'mcp',
  UNKNOWN: 'unknown',
} as const;
export type SessionSource =
  (typeof SessionSource)[keyof typeof SessionSource];

export const ReviewDelivery = {
  INLINE: 'inline',
  DETACHED: 'detached',
} as const;
export type ReviewDelivery =
  (typeof ReviewDelivery)[keyof typeof ReviewDelivery];

export const ReviewDecision = {
  APPROVED: 'approved',
  APPROVED_FOR_SESSION: 'approved_for_session',
  DENIED: 'denied',
  ABORT: 'abort',
} as const;
export type ReviewDecision =
  (typeof ReviewDecision)[keyof typeof ReviewDecision];

export const CodexErrorInfo = {
  CONTEXT_WINDOW_EXCEEDED: 'context_window_exceeded',
  USAGE_LIMIT_EXCEEDED: 'usage_limit_exceeded',
  HTTP_CONNECTION_FAILED: 'http_connection_failed',
  RESPONSE_STREAM_CONNECTION_FAILED: 'response_stream_connection_failed',
  INTERNAL_SERVER_ERROR: 'internal_server_error',
  UNAUTHORIZED: 'unauthorized',
  BAD_REQUEST: 'bad_request',
  SANDBOX_ERROR: 'sandbox_error',
  RESPONSE_STREAM_DISCONNECTED: 'response_stream_disconnected',
  RESPONSE_TOO_MANY_FAILED_ATTEMPTS: 'response_too_many_failed_attempts',
  OTHER: 'other',
} as const;
export type CodexErrorInfo =
  (typeof CodexErrorInfo)[keyof typeof CodexErrorInfo];

// =============================================================================
// Sandbox Policy Types
// =============================================================================

export const SandboxPermission = {
  READ_ONLY: 'read-only',
  READ_WRITE_DIR: 'read-write-dir',
  FULL_READ_WRITE: 'full-read-write',
  NETWORK_ONLY: 'network-only',
  FULL_ACCESS: 'full-access',
} as const;
export type SandboxPermission =
  (typeof SandboxPermission)[keyof typeof SandboxPermission];

export interface SandboxPolicyPermissioned {
  type: 'Permissioned';
  permissions: SandboxPermission[];
}

export interface SandboxPolicyNone {
  type: 'None';
}

export type SandboxPolicy = SandboxPolicyPermissioned | SandboxPolicyNone;

// =============================================================================
// File Change Types
// =============================================================================

export interface FileChangeAdd {
  type: 'add';
  content: string;
}

export interface FileChangeDelete {
  type: 'delete';
}

export interface FileChangeUpdate {
  type: 'update';
  unified_diff: string;
  move_path?: string;
}

export type FileChange = FileChangeAdd | FileChangeDelete | FileChangeUpdate;

// =============================================================================
// Token Usage Types
// =============================================================================

export const TokenUsageSchema = z.object({
  input_tokens: z.number().default(0),
  cached_input_tokens: z.number().default(0),
  output_tokens: z.number().default(0),
  reasoning_output_tokens: z.number().default(0),
  total_tokens: z.number().default(0),
});
export type TokenUsage = z.infer<typeof TokenUsageSchema>;

export const TokenUsageInfoSchema = z.object({
  total_token_usage: TokenUsageSchema,
  last_token_usage: TokenUsageSchema,
  model_context_window: z.number().optional(),
});
export type TokenUsageInfo = z.infer<typeof TokenUsageInfoSchema>;

export const RateLimitWindowSchema = z.object({
  used_percent: z.number(),
  window_minutes: z.number().optional(),
  resets_at: z.number().optional(),
});
export type RateLimitWindow = z.infer<typeof RateLimitWindowSchema>;

export const CreditsSnapshotSchema = z.object({
  has_credits: z.boolean(),
  unlimited: z.boolean(),
  balance: z.string().optional(),
});
export type CreditsSnapshot = z.infer<typeof CreditsSnapshotSchema>;

export const RateLimitSnapshotSchema = z.object({
  primary: RateLimitWindowSchema.optional(),
  secondary: RateLimitWindowSchema.optional(),
  credits: CreditsSnapshotSchema.optional(),
  plan_type: z.string().optional(),
});
export type RateLimitSnapshot = z.infer<typeof RateLimitSnapshotSchema>;

// =============================================================================
// Parsed Command
// =============================================================================

export const ParsedCommandSchema = z.object({
  program: z.string(),
  arguments: z.array(z.string()).default([]),
});
export type ParsedCommand = z.infer<typeof ParsedCommandSchema>;

// =============================================================================
// MCP Types
// =============================================================================

export const McpInvocationSchema = z.object({
  server: z.string(),
  tool: z.string(),
  arguments: z.record(z.unknown()).optional(),
});
export type McpInvocation = z.infer<typeof McpInvocationSchema>;

export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpResource {
  uri: string;
  name?: string;
  description?: string;
  mimeType?: string;
}

export interface McpStartupFailure {
  server: string;
  error: string;
}

export interface CallToolResult {
  content: Array<Record<string, unknown>>;
  is_error?: boolean;
}

// =============================================================================
// Review Types
// =============================================================================

export interface ReviewTargetUncommittedChanges {
  type: 'UncommittedChanges';
}

export interface ReviewTargetBaseBranch {
  type: 'BaseBranch';
  branch: string;
}

export interface ReviewTargetCommit {
  type: 'Commit';
  sha: string;
  title?: string;
}

export interface ReviewTargetCustom {
  type: 'Custom';
  instructions: string;
}

export type ReviewTarget =
  | ReviewTargetUncommittedChanges
  | ReviewTargetBaseBranch
  | ReviewTargetCommit
  | ReviewTargetCustom;

export interface ReviewLineRange {
  start: number;
  end: number;
}

export interface ReviewCodeLocation {
  absolute_file_path: string;
  line_range: ReviewLineRange;
}

export interface ReviewFinding {
  title: string;
  body: string;
  confidence_score: number;
  priority: number;
  code_location: ReviewCodeLocation;
}

export interface ReviewOutputEvent {
  findings: ReviewFinding[];
  overall_correctness: string;
  overall_explanation: string;
  overall_confidence_score: number;
}

// =============================================================================
// Skill Types
// =============================================================================

export interface SkillMetadata {
  name: string;
  description: string;
  path: string;
  scope: SkillScope;
}

export interface SkillErrorInfo {
  path: string;
  message: string;
}

export interface SkillsListEntry {
  cwd: string;
  skills: SkillMetadata[];
  errors: SkillErrorInfo[];
}

export interface CustomPrompt {
  name: string;
  description?: string;
  content: string;
}

export interface GitInfo {
  commit_hash?: string;
  branch?: string;
  repository_url?: string;
}

export interface HistoryEntry {
  timestamp: string;
  message: string;
}

// =============================================================================
// Event Payload Types
// =============================================================================

export interface ErrorEvent {
  type: 'error';
  message: string;
  codex_error_info?: CodexErrorInfo;
}

export interface WarningEvent {
  type: 'warning';
  message: string;
}

export interface ContextCompactedEvent {
  type: 'context_compacted';
}

export interface TaskStartedEvent {
  type: 'task_started';
  model_context_window?: number;
}

export interface TaskCompleteEvent {
  type: 'task_complete';
  last_agent_message?: string;
}

export interface TokenCountEvent {
  type: 'token_count';
  info?: TokenUsageInfo;
  rate_limits?: RateLimitSnapshot;
}

export interface AgentMessageEvent {
  type: 'agent_message';
  message: string;
}

export interface UserMessageEvent {
  type: 'user_message';
  message: string;
  images?: string[];
}

export interface AgentMessageDeltaEvent {
  type: 'agent_message_delta';
  delta: string;
}

export interface AgentReasoningEvent {
  type: 'agent_reasoning';
  text: string;
}

export interface AgentReasoningDeltaEvent {
  type: 'agent_reasoning_delta';
  delta: string;
}

export interface AgentReasoningRawContentEvent {
  type: 'agent_reasoning_raw_content';
  text: string;
}

export interface AgentReasoningRawContentDeltaEvent {
  type: 'agent_reasoning_raw_content_delta';
  delta: string;
}

export interface AgentReasoningSectionBreakEvent {
  type: 'agent_reasoning_section_break';
  item_id: string;
  summary_index: number;
}

export interface SessionConfiguredEvent {
  type: 'session_configured';
  session_id: string;
  model: string;
  model_provider_id: string;
  approval_policy: AskForApproval;
  sandbox_policy: SandboxPolicy;
  cwd: string;
  reasoning_effort?: string;
  history_log_id: number;
  history_entry_count: number;
  initial_messages?: EventMsg[];
  rollout_path: string;
}

export interface McpStartupUpdateEvent {
  type: 'mcp_startup_update';
  server: string;
  status: Record<string, unknown>;
}

export interface McpStartupCompleteEvent {
  type: 'mcp_startup_complete';
  ready: string[];
  failed: McpStartupFailure[];
  cancelled: string[];
}

export interface McpToolCallBeginEvent {
  type: 'mcp_tool_call_begin';
  call_id: string;
  invocation: McpInvocation;
}

export interface McpToolCallEndEvent {
  type: 'mcp_tool_call_end';
  call_id: string;
  invocation: McpInvocation;
  duration: string;
  result: CallToolResult | string;
}

export interface WebSearchBeginEvent {
  type: 'web_search_begin';
  call_id: string;
}

export interface WebSearchEndEvent {
  type: 'web_search_end';
  call_id: string;
  query: string;
}

export interface ExecCommandBeginEvent {
  type: 'exec_command_begin';
  call_id: string;
  process_id?: string;
  turn_id: string;
  command: string[];
  cwd: string;
  parsed_cmd: ParsedCommand[];
  source: ExecCommandSource;
  interaction_input?: string;
}

export interface ExecCommandOutputDeltaEvent {
  type: 'exec_command_output_delta';
  call_id: string;
  stream: ExecOutputStream;
  chunk: string; // Base64 encoded
}

export interface TerminalInteractionEvent {
  type: 'terminal_interaction';
  call_id: string;
  process_id: string;
  stdin: string;
}

export interface ExecCommandEndEvent {
  type: 'exec_command_end';
  call_id: string;
  process_id?: string;
  turn_id: string;
  command: string[];
  cwd: string;
  parsed_cmd: ParsedCommand[];
  source: ExecCommandSource;
  interaction_input?: string;
  stdout: string;
  stderr: string;
  aggregated_output: string;
  exit_code: number;
  duration: string;
  formatted_output: string;
}

export interface ViewImageToolCallEvent {
  type: 'view_image_tool_call';
  call_id: string;
  path: string;
}

export interface ExecApprovalRequestEvent {
  type: 'exec_approval_request';
  call_id: string;
  turn_id: string;
  command: string[];
  cwd: string;
  parsed_cmd: ParsedCommand[];
}

export interface ElicitationRequestEvent {
  type: 'elicitation_request';
  server_name: string;
  request_id: string;
  message: string;
}

export interface ApplyPatchApprovalRequestEvent {
  type: 'apply_patch_approval_request';
  call_id: string;
  turn_id: string;
  changes: Record<string, FileChange>;
}

export interface DeprecationNoticeEvent {
  type: 'deprecation_notice';
  summary: string;
  details?: string;
}

export interface BackgroundEventEvent {
  type: 'background_event';
  message: string;
}

export interface UndoStartedEvent {
  type: 'undo_started';
  message?: string;
}

export interface UndoCompletedEvent {
  type: 'undo_completed';
  success: boolean;
  message?: string;
}

export interface StreamErrorEvent {
  type: 'stream_error';
  message: string;
  codex_error_info?: CodexErrorInfo;
}

export interface PatchApplyBeginEvent {
  type: 'patch_apply_begin';
  call_id: string;
  turn_id: string;
  auto_approved: boolean;
  changes: Record<string, FileChange>;
}

export interface PatchApplyEndEvent {
  type: 'patch_apply_end';
  call_id: string;
  turn_id: string;
  stdout: string;
  stderr: string;
  success: boolean;
  changes: Record<string, FileChange>;
}

export interface TurnDiffEvent {
  type: 'turn_diff';
  unified_diff: string;
}

export interface GetHistoryEntryResponseEvent {
  type: 'get_history_entry_response';
  offset: number;
  log_id: number;
  entry?: HistoryEntry;
}

export interface McpListToolsResponseEvent {
  type: 'mcp_list_tools_response';
  tools: Record<string, McpTool>;
  resources: Record<string, McpResource[]>;
  resource_templates: Record<string, unknown[]>;
  auth_statuses: Record<string, McpAuthStatus>;
}

export interface ListCustomPromptsResponseEvent {
  type: 'list_custom_prompts_response';
  custom_prompts: CustomPrompt[];
}

export interface ListSkillsResponseEvent {
  type: 'list_skills_response';
  skills: SkillsListEntry[];
}

export interface PlanUpdateEvent {
  type: 'plan_update';
  plan?: Record<string, unknown>;
}

export interface TurnAbortedEvent {
  type: 'turn_aborted';
  reason: TurnAbortReason;
}

export interface ShutdownCompleteEvent {
  type: 'shutdown_complete';
}

export interface EnteredReviewModeEvent {
  type: 'entered_review_mode';
  target: ReviewTarget;
  user_facing_hint?: string;
}

export interface ExitedReviewModeEvent {
  type: 'exited_review_mode';
  review_output?: ReviewOutputEvent;
}

export interface RawResponseItemEvent {
  type: 'raw_response_item';
  item: Record<string, unknown>;
}

export interface ItemStartedEvent {
  type: 'item_started' | 'item.started';
  thread_id: string;
  turn_id: string;
  item: Record<string, unknown>;
}

export interface ItemCompletedEvent {
  type: 'item_completed' | 'item.completed';
  thread_id: string;
  turn_id: string;
  item: Record<string, unknown>;
}

export interface ThreadStartedEvent {
  type: 'thread.started';
  thread_id: string;
}

export interface TurnStartedEvent {
  type: 'turn.started';
  thread_id: string;
  turn_id: string;
}

export interface TurnCompletedEvent {
  type: 'turn.completed';
  thread_id: string;
  turn_id: string;
  usage?: Record<string, unknown>;
}

export interface AgentMessageContentDeltaEvent {
  type: 'agent_message_content_delta';
  thread_id: string;
  turn_id: string;
  item_id: string;
  delta: string;
}

export interface ReasoningContentDeltaEvent {
  type: 'reasoning_content_delta';
  thread_id: string;
  turn_id: string;
  item_id: string;
  delta: string;
  summary_index: number;
}

export interface ReasoningRawContentDeltaEvent {
  type: 'reasoning_raw_content_delta';
  thread_id: string;
  turn_id: string;
  item_id: string;
  delta: string;
  content_index: number;
}

// =============================================================================
// EventMsg Union Type
// =============================================================================

export type EventMsg =
  | ErrorEvent
  | WarningEvent
  | ContextCompactedEvent
  | TaskStartedEvent
  | TaskCompleteEvent
  | TokenCountEvent
  | AgentMessageEvent
  | UserMessageEvent
  | AgentMessageDeltaEvent
  | AgentReasoningEvent
  | AgentReasoningDeltaEvent
  | AgentReasoningRawContentEvent
  | AgentReasoningRawContentDeltaEvent
  | AgentReasoningSectionBreakEvent
  | SessionConfiguredEvent
  | McpStartupUpdateEvent
  | McpStartupCompleteEvent
  | McpToolCallBeginEvent
  | McpToolCallEndEvent
  | WebSearchBeginEvent
  | WebSearchEndEvent
  | ExecCommandBeginEvent
  | ExecCommandOutputDeltaEvent
  | TerminalInteractionEvent
  | ExecCommandEndEvent
  | ViewImageToolCallEvent
  | ExecApprovalRequestEvent
  | ElicitationRequestEvent
  | ApplyPatchApprovalRequestEvent
  | DeprecationNoticeEvent
  | BackgroundEventEvent
  | UndoStartedEvent
  | UndoCompletedEvent
  | StreamErrorEvent
  | PatchApplyBeginEvent
  | PatchApplyEndEvent
  | TurnDiffEvent
  | GetHistoryEntryResponseEvent
  | McpListToolsResponseEvent
  | ListCustomPromptsResponseEvent
  | ListSkillsResponseEvent
  | PlanUpdateEvent
  | TurnAbortedEvent
  | ShutdownCompleteEvent
  | EnteredReviewModeEvent
  | ExitedReviewModeEvent
  | RawResponseItemEvent
  | ThreadStartedEvent
  | TurnStartedEvent
  | TurnCompletedEvent
  | ItemStartedEvent
  | ItemCompletedEvent
  | AgentMessageContentDeltaEvent
  | ReasoningContentDeltaEvent
  | ReasoningRawContentDeltaEvent;

// =============================================================================
// Top-Level Event
// =============================================================================

export interface CodexEvent {
  id: string;
  msg: EventMsg;
}

// =============================================================================
// Rollout File Types
// =============================================================================

export interface SessionMeta {
  id: string;
  timestamp: string;
  cwd: string;
  originator: string;
  cli_version: string;
  instructions?: string;
  source?: SessionSource;
  model_provider?: string;
}

export interface RolloutLine {
  timestamp: string;
  type: string;
  payload: Record<string, unknown>;
}

// =============================================================================
// Unified Message Conversion
// =============================================================================

/**
 * Decode a base64-encoded chunk to text.
 */
function decodeBase64Chunk(chunk: string): string {
  try {
    return Buffer.from(chunk, 'base64').toString('utf-8');
  } catch {
    return chunk;
  }
}

/**
 * Convert a Codex EventMsg to unified Message format.
 */
export function convertEventMsgToMessage(
  msg: EventMsg,
  raw: Record<string, unknown>,
): Message {
  const t = msg.type;

  // Agent message (complete)
  if (t === 'agent_message') {
    const m = msg as AgentMessageEvent;
    return {
      type: MessageType.ASSISTANT,
      content: [{ type: ContentType.TEXT, text: m.message }],
      raw,
    };
  }

  // Agent message delta (streaming)
  if (t === 'agent_message_delta') {
    const m = msg as AgentMessageDeltaEvent;
    return {
      type: MessageType.STREAM_DELTA,
      content: [{ type: ContentType.TEXT, text: m.delta }],
      deltaType: 'text',
      raw,
    };
  }

  // Agent message content delta (streaming with item context)
  if (t === 'agent_message_content_delta') {
    const m = msg as AgentMessageContentDeltaEvent;
    return {
      type: MessageType.STREAM_DELTA,
      content: [{ type: ContentType.TEXT, text: m.delta }],
      deltaType: 'text',
      raw,
    };
  }

  // User message
  if (t === 'user_message') {
    const m = msg as UserMessageEvent;
    return {
      type: MessageType.USER,
      content: [{ type: ContentType.TEXT, text: m.message }],
      raw,
    };
  }

  // Reasoning (thinking)
  if (t === 'agent_reasoning') {
    const m = msg as AgentReasoningEvent;
    return {
      type: MessageType.ASSISTANT,
      content: [{ type: ContentType.THINKING, text: m.text }],
      raw,
    };
  }

  // Reasoning delta (streaming thinking)
  if (
    t === 'agent_reasoning_delta' ||
    t === 'reasoning_content_delta' ||
    t === 'reasoning_raw_content_delta'
  ) {
    const m = msg as { delta: string };
    return {
      type: MessageType.STREAM_DELTA,
      content: [{ type: ContentType.THINKING, text: m.delta }],
      deltaType: 'thinking',
      raw,
    };
  }

  // Task started
  if (t === 'task_started') {
    return {
      type: MessageType.AGENT_START,
      content: [],
      raw,
    };
  }

  // Task complete
  if (t === 'task_complete') {
    const m = msg as TaskCompleteEvent;
    const content: ContentBlock[] = [];
    if (m.last_agent_message) {
      content.push({ type: ContentType.TEXT, text: m.last_agent_message });
    }
    return {
      type: MessageType.AGENT_END,
      content,
      resultText: m.last_agent_message ?? undefined,
      raw,
    };
  }

  // Session configured
  if (t === 'session_configured') {
    const m = msg as SessionConfiguredEvent;
    return {
      type: MessageType.SYSTEM,
      content: [],
      model: m.model,
      raw,
    };
  }

  // Command execution begin
  if (t === 'exec_command_begin') {
    const m = msg as ExecCommandBeginEvent;
    return {
      type: MessageType.TOOL_EXEC_START,
      content: [
        {
          type: ContentType.TOOL_CALL,
          toolCallId: m.call_id,
          toolName: 'exec',
          toolInput: { command: m.command, cwd: m.cwd },
        },
      ],
      toolCallId: m.call_id,
      toolName: 'exec',
      raw,
    };
  }

  // Command execution end
  if (t === 'exec_command_end') {
    const m = msg as ExecCommandEndEvent;
    return {
      type: MessageType.TOOL_EXEC_END,
      content: [
        {
          type: ContentType.TOOL_RESULT,
          toolCallId: m.call_id,
          text: m.formatted_output || m.aggregated_output,
          isError: m.exit_code !== 0,
        },
      ],
      toolCallId: m.call_id,
      toolName: 'exec',
      isError: m.exit_code !== 0,
      raw,
    };
  }

  // Command output delta (streaming)
  if (t === 'exec_command_output_delta') {
    const m = msg as ExecCommandOutputDeltaEvent;
    return {
      type: MessageType.STREAM_DELTA,
      content: [
        { type: ContentType.TEXT, text: decodeBase64Chunk(m.chunk) },
      ],
      toolCallId: m.call_id,
      deltaType: 'tool_output',
      raw,
    };
  }

  // MCP tool call begin
  if (t === 'mcp_tool_call_begin') {
    const m = msg as McpToolCallBeginEvent;
    return {
      type: MessageType.TOOL_EXEC_START,
      content: [
        {
          type: ContentType.TOOL_CALL,
          toolCallId: m.call_id,
          toolName: m.invocation.tool,
          toolInput: (m.invocation.arguments as Record<string, unknown>) ?? {},
        },
      ],
      toolCallId: m.call_id,
      toolName: `${m.invocation.server}:${m.invocation.tool}`,
      raw,
    };
  }

  // MCP tool call end
  if (t === 'mcp_tool_call_end') {
    const m = msg as McpToolCallEndEvent;
    const isError = typeof m.result === 'string';
    const resultText = isError
      ? (m.result as string)
      : String((m.result as CallToolResult).content);
    return {
      type: MessageType.TOOL_EXEC_END,
      content: [
        {
          type: ContentType.TOOL_RESULT,
          toolCallId: m.call_id,
          text: resultText,
          isError,
        },
      ],
      toolCallId: m.call_id,
      toolName: `${m.invocation.server}:${m.invocation.tool}`,
      isError,
      raw,
    };
  }

  // Patch apply begin
  if (t === 'patch_apply_begin') {
    const m = msg as PatchApplyBeginEvent;
    return {
      type: MessageType.TOOL_EXEC_START,
      content: [],
      toolCallId: m.call_id,
      toolName: 'patch',
      raw,
    };
  }

  // Patch apply end
  if (t === 'patch_apply_end') {
    const m = msg as PatchApplyEndEvent;
    return {
      type: MessageType.TOOL_EXEC_END,
      content: [],
      toolCallId: m.call_id,
      toolName: 'patch',
      isError: !m.success,
      raw,
    };
  }

  // Token count update
  if (t === 'token_count') {
    const m = msg as TokenCountEvent;
    return {
      type: MessageType.SYSTEM,
      content: [],
      usage: m.info ? (m.info as unknown as Record<string, unknown>) : undefined,
      raw,
    };
  }

  // Error events
  if (t === 'error' || t === 'stream_error') {
    const m = msg as ErrorEvent | StreamErrorEvent;
    return {
      type: MessageType.SYSTEM,
      content: [{ type: ContentType.TEXT, text: m.message }],
      isError: true,
      raw,
    };
  }

  // Warning
  if (t === 'warning') {
    const m = msg as WarningEvent;
    return {
      type: MessageType.SYSTEM,
      content: [{ type: ContentType.TEXT, text: m.message }],
      raw,
    };
  }

  // Turn aborted
  if (t === 'turn_aborted') {
    return {
      type: MessageType.TURN_END,
      content: [],
      isError: true,
      raw,
    };
  }

  // Context compacted
  if (t === 'context_compacted') {
    return { type: MessageType.SYSTEM, content: [], raw };
  }

  // Thread started
  if (t === 'thread.started') {
    return { type: MessageType.AGENT_START, content: [], raw };
  }

  // Turn started
  if (t === 'turn.started') {
    return { type: MessageType.TURN_START, content: [], raw };
  }

  // Turn completed
  if (t === 'turn.completed') {
    const m = msg as TurnCompletedEvent;
    return {
      type: MessageType.TURN_END,
      content: [],
      usage: m.usage,
      raw,
    };
  }

  // Item started
  if (t === 'item_started' || t === 'item.started') {
    const m = msg as ItemStartedEvent;
    const item = m.item;
    const itemType = (item.type as string) ?? '';
    const role = (item.role as string) ?? '';

    if (itemType === 'message' && role === 'assistant') {
      return { type: MessageType.ASSISTANT, content: [], raw };
    }
    if (itemType === 'message' && role === 'user') {
      return { type: MessageType.USER, content: [], raw };
    }
    if (itemType === 'function_call') {
      return {
        type: MessageType.TOOL_EXEC_START,
        content: [],
        toolCallId: (item.call_id as string) ?? '',
        toolName: (item.name as string) ?? '',
        raw,
      };
    }
    return { type: MessageType.SYSTEM, content: [], raw };
  }

  // Item completed
  if (t === 'item_completed' || t === 'item.completed') {
    const m = msg as ItemCompletedEvent;
    const item = m.item;
    const itemType = (item.type as string) ?? '';
    const role = (item.role as string) ?? '';

    if (itemType === 'agent_message') {
      const text = (item.text as string) ?? '';
      const contentBlocks: ContentBlock[] = [];
      if (text) {
        contentBlocks.push({ type: ContentType.TEXT, text });
      }
      return { type: MessageType.ASSISTANT, content: contentBlocks, raw };
    }

    if (itemType === 'reasoning') {
      const text = (item.text as string) ?? '';
      const contentBlocks: ContentBlock[] = [];
      if (text) {
        contentBlocks.push({ type: ContentType.THINKING, text });
      }
      return { type: MessageType.ASSISTANT, content: contentBlocks, raw };
    }

    if (itemType === 'command_execution') {
      const output = (item.aggregated_output as string) ?? '';
      const exitCode = item.exit_code as number | undefined;
      const isError = exitCode !== undefined && exitCode !== 0;
      const contentBlocks: ContentBlock[] = [];
      if (output) {
        contentBlocks.push({
          type: ContentType.TOOL_RESULT,
          toolCallId: (item.id as string) ?? '',
          text: output,
          isError,
        });
      }
      return {
        type: MessageType.TOOL_EXEC_END,
        content: contentBlocks,
        toolCallId: (item.id as string) ?? '',
        toolName: 'exec',
        isError,
        raw,
      };
    }

    if (itemType === 'message') {
      const contentBlocks: ContentBlock[] = [];
      const contents = item.content;
      if (Array.isArray(contents)) {
        for (const c of contents) {
          const cObj = c as Record<string, unknown>;
          const cType = (cObj.type as string) ?? '';
          if (cType === 'output_text') {
            const text = (cObj.text as string) ?? '';
            if (text) contentBlocks.push({ type: ContentType.TEXT, text });
          } else if (cType === 'refusal') {
            const text = (cObj.refusal as string) ?? '';
            if (text) contentBlocks.push({ type: ContentType.TEXT, text });
          }
        }
      }
      const msgType =
        role === 'assistant' ? MessageType.ASSISTANT : MessageType.USER;
      return { type: msgType, content: contentBlocks, raw };
    }

    if (itemType === 'function_call_output') {
      const output = item.output ?? '';
      return {
        type: MessageType.TOOL_EXEC_END,
        content: [
          {
            type: ContentType.TOOL_RESULT,
            toolCallId: (item.call_id as string) ?? '',
            text: typeof output === 'string' ? output : String(output),
          },
        ],
        toolCallId: (item.call_id as string) ?? '',
        raw,
      };
    }

    return { type: MessageType.SYSTEM, content: [], raw };
  }

  // Default: wrap as system message
  return { type: MessageType.SYSTEM, content: [], raw };
}

/**
 * Convert a top-level Codex Event to unified Message format.
 */
export function convertEventToMessage(event: CodexEvent): Message {
  return convertEventMsgToMessage(
    event.msg,
    event as unknown as Record<string, unknown>,
  );
}

// =============================================================================
// Stream Parsing
// =============================================================================

/**
 * Parse event data flexibly, handling both old and new formats.
 *
 * Old format: { id: "...", msg: {...} }
 * New format: { type: "...", ... } (direct event)
 */
function parseEventFlexible(
  data: Record<string, unknown>,
): [EventMsg, Record<string, unknown>] {
  if ('id' in data && 'msg' in data) {
    // Old wrapped format
    const eventMsg = data.msg as EventMsg;
    return [eventMsg, data];
  }
  // New format: direct event with "type" field
  return [data as unknown as EventMsg, data];
}

/**
 * Parse complete Codex JSON stream output to unified Messages.
 */
export function parseCodexStream(streamText: string): Message[] {
  const messages: Message[] = [];

  for (const rawLine of streamText.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    try {
      const data = JSON.parse(line) as Record<string, unknown>;
      const [eventMsg, raw] = parseEventFlexible(data);
      const message = convertEventMsgToMessage(eventMsg, raw);
      messages.push(message);
    } catch {
      // Skip unparseable lines
      continue;
    }
  }

  return messages;
}

/**
 * Iterate over Codex JSON stream, yielding messages as they arrive.
 */
export async function* iterCodexStream(
  stream: AsyncIterable<string>,
): AsyncGenerator<Message> {
  for await (const rawLine of stream) {
    const line = rawLine.trim();
    if (!line) continue;

    try {
      const data = JSON.parse(line) as Record<string, unknown>;
      const [eventMsg, raw] = parseEventFlexible(data);
      const message = convertEventMsgToMessage(eventMsg, raw);
      yield message;
    } catch {
      continue;
    }
  }
}
