import { describe, it, expect } from 'vitest';
import * as llm from '../../src/index';

describe('Public API exports - Phase 1 (Core)', () => {
  it('exports ModelRegistry', () => {
    expect(llm.ModelRegistry).toBeDefined();
    expect(typeof llm.ModelRegistry).toBe('function');
  });

  it('exports ModelClient', () => {
    expect(llm.ModelClient).toBeDefined();
    expect(typeof llm.ModelClient).toBe('function');
  });

  it('exports ModelCache', () => {
    expect(llm.ModelCache).toBeDefined();
    expect(typeof llm.ModelCache).toBe('function');
  });

  it('exports setTestName and getTestName', () => {
    expect(typeof llm.setTestName).toBe('function');
    expect(typeof llm.getTestName).toBe('function');
  });

  it('exports model functions', () => {
    expect(typeof llm.getModel).toBe('function');
    expect(typeof llm.getModelById).toBe('function');
    expect(typeof llm.getModels).toBe('function');
    expect(typeof llm.getProviders).toBe('function');
    expect(typeof llm.registerModel).toBe('function');
    expect(typeof llm.supportsXhigh).toBe('function');
    expect(typeof llm.modelsAreEqual).toBe('function');
    expect(typeof llm.calculateCost).toBe('function');
  });

  it('exports stream functions', () => {
    expect(typeof llm.stream).toBe('function');
    expect(typeof llm.complete).toBe('function');
    expect(typeof llm.streamSimple).toBe('function');
    expect(typeof llm.completeSimple).toBe('function');
    expect(typeof llm.setApiKey).toBe('function');
    expect(typeof llm.getApiKey).toBe('function');
  });

  it('exports structured output functions', () => {
    expect(typeof llm.extractJson).toBe('function');
    expect(typeof llm.getJsonSchemaPrompt).toBe('function');
    expect(typeof llm.getInstructorPrompt).toBe('function');
    expect(typeof llm.parseResponse).toBe('function');
  });

  it('exports Cost and Usage classes', () => {
    expect(llm.Cost).toBeDefined();
    expect(llm.Usage).toBeDefined();
    const c = new llm.Cost({ input: 1 });
    expect(c.input).toBe(1);
    const u = new llm.Usage({ input: 100 });
    expect(u.input).toBe(100);
  });

  it('exports Zod schemas', () => {
    expect(llm.TextContentSchema).toBeDefined();
    expect(llm.ThinkingContentSchema).toBeDefined();
    expect(llm.ImageContentSchema).toBeDefined();
    expect(llm.ToolCallSchema).toBeDefined();
    expect(llm.UserMessageSchema).toBeDefined();
    expect(llm.AssistantMessageSchema).toBeDefined();
    expect(llm.ToolResultMessageSchema).toBeDefined();
    expect(llm.ThinkingBudgetsSchema).toBeDefined();
  });

  it('exports string literal value arrays', () => {
    expect(llm.ApiValues).toBeDefined();
    expect(llm.KnownProviderValues).toBeDefined();
    expect(llm.ThinkingLevelValues).toBeDefined();
    expect(llm.StopReasonValues).toBeDefined();
    expect(llm.CacheRetentionValues).toBeDefined();
    expect(llm.TransportValues).toBeDefined();
    expect(llm.AnthropicEffortValues).toBeDefined();
    expect(llm.GoogleThinkingLevelValues).toBeDefined();
  });
});

describe('Public API exports - Phase 1 (Resource Params)', () => {
  it('exports resource param schemas', () => {
    expect(llm.ResourceTypeSchema).toBeDefined();
    expect(llm.RequestPartSchema).toBeDefined();
    expect(llm.ResourceSchema).toBeDefined();
    expect(llm.UserIDSchema).toBeDefined();
    expect(llm.RequestResourcesSchema).toBeDefined();
  });

  it('exports resource param helpers', () => {
    expect(typeof llm.resourceTypeToPromptStr).toBe('function');
  });

  it('exports prompt constants', () => {
    expect(typeof llm.EXTRACT_REQUESTS_PROMPT).toBe('string');
    expect(typeof llm.EXTRACT_REQUESTS_PROMPT_V2).toBe('string');
  });
});

describe('Public API exports - Phase 1 (Utils)', () => {
  it('exports utility functions', () => {
    expect(typeof llm.shortHash).toBe('function');
    expect(typeof llm.parseStreamingJson).toBe('function');
    expect(typeof llm.sanitizeSurrogates).toBe('function');
    expect(typeof llm.validateToolCall).toBe('function');
    expect(typeof llm.validateToolArguments).toBe('function');
    expect(typeof llm.isContextOverflow).toBe('function');
    expect(typeof llm.getOverflowPatterns).toBe('function');
    expect(llm.OVERFLOW_PATTERNS).toBeDefined();
    expect(Array.isArray(llm.OVERFLOW_PATTERNS)).toBe(true);
  });
});

describe('Public API exports - Phase 2 (Event Stream & Session)', () => {
  it('exports EventStream and AssistantMessageEventStream', () => {
    expect(llm.EventStream).toBeDefined();
    expect(llm.AssistantMessageEventStream).toBeDefined();
  });

  it('exports LLMSession and BackendType', () => {
    expect(llm.LLMSession).toBeDefined();
    expect(llm.BackendType).toBeDefined();
    expect(llm.BackendType.CODEX).toBe('codex');
    expect(llm.BackendType.CLAUDE).toBe('claude');
    expect(llm.BackendType.PI_AGENT).toBe('pi_agent');
  });
});

describe('Public API exports - Phase 3 (Agent Messages)', () => {
  it('exports MessageType', () => {
    expect(llm.MessageType).toBeDefined();
    expect(llm.MessageType.USER).toBe('user');
    expect(llm.MessageType.ASSISTANT).toBe('assistant');
  });

  it('exports ContentType', () => {
    expect(llm.ContentType).toBeDefined();
    expect(llm.ContentType.TEXT).toBe('text');
    expect(llm.ContentType.THINKING).toBe('thinking');
    expect(llm.ContentType.TOOL_CALL).toBe('tool_call');
  });

  it('exports TerminationReason', () => {
    expect(llm.TerminationReason).toBeDefined();
    expect(llm.TerminationReason.TASK_COMPLETE).toBe('task_complete');
    expect(llm.TerminationReason.TOKEN_LIMIT).toBe('token_limit');
  });

  it('exports SessionUsage factory', () => {
    expect(typeof llm.SessionUsage).toBe('function');
  });

  it('exports MessageParseError', () => {
    expect(llm.MessageParseError).toBeDefined();
    const err = new llm.MessageParseError('test');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('MessageParseError');
  });
});

describe('Public API exports - Phase 3-4 (Agent Base & Backends)', () => {
  it('exports Agent and AgentMode', () => {
    expect(llm.AgentMode).toBeDefined();
    expect(llm.AgentMode.READ).toBe('read');
    expect(llm.AgentMode.WRITE).toBe('write');
  });

  it('exports CLIAgent and BaseAgent', () => {
    expect(llm.CLIAgent).toBeDefined();
    expect(llm.BaseAgent).toBeDefined();
  });

  it('exports formatMessageForConsole', () => {
    expect(typeof llm.formatMessageForConsole).toBe('function');
  });

  it('exports BACKEND_REGISTRY', () => {
    expect(llm.BACKEND_REGISTRY).toBeDefined();
    expect(typeof llm.BACKEND_REGISTRY).toBe('object');
  });

  it('exports backend classes', () => {
    expect(llm.AgentBackend).toBeDefined();
    expect(llm.AgentStreamingBackend).toBeDefined();
    expect(llm.CodexBackend).toBeDefined();
    expect(llm.PiBackend).toBeDefined();
    expect(llm.AgentTUIBackend).toBeDefined();
    expect(llm.ClaudeTUIBackend).toBeDefined();
    expect(llm.ClaudeTUIFastBackend).toBeDefined();
    expect(llm.PiAgentBackend).toBeDefined();
  });
});

describe('Public API exports - Phase 4 (Tools)', () => {
  it('exports tool classes', () => {
    expect(llm.BashTool).toBeDefined();
    expect(llm.WriteTool).toBeDefined();
    expect(llm.ReadTool).toBeDefined();
    expect(typeof llm.createDefaultTools).toBe('function');
  });
});

describe('Public API exports - Phase 5 (Agent Loop & PiAgent)', () => {
  it('exports agentLoop and agentLoopContinue', () => {
    expect(typeof llm.agentLoop).toBe('function');
    expect(typeof llm.agentLoopContinue).toBe('function');
  });

  it('exports PiAgent', () => {
    expect(llm.PiAgent).toBeDefined();
    expect(typeof llm.PiAgent).toBe('function');
  });
});

describe('Public API exports - Phase 5 (TUI Harness)', () => {
  it('exports TUI harness utilities', () => {
    expect(llm.TUIHarness).toBeDefined();
    expect(typeof llm.readFor).toBe('function');
    expect(typeof llm.waitForPrompt).toBe('function');
    expect(typeof llm.maybeAcceptSafetyScreen).toBe('function');
    expect(typeof llm.maybeAcceptPermissionPrompt).toBe('function');
  });
});

describe('Public API exports - LMP base class', () => {
  it('exports LMP abstract class', () => {
    expect(llm.LMP).toBeDefined();
    expect(typeof llm.LMP).toBe('function');
  });

  it('LMP constructor creates a registry', () => {
    class TestLMP extends llm.LMP {}
    const lmp = new TestLMP({ summarize: 'claude-3-haiku-20240307' });
    expect(lmp.registry).toBeInstanceOf(llm.ModelRegistry);
  });
});
