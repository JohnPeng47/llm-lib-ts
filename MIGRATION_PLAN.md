# llm-lib: Python → TypeScript Migration Plan

Migration of `llm-lib/` (~10,500 lines Python) into a fully typed TypeScript implementation in `llm-lib-ts/`.

---

## Project Setup

```
llm-lib-ts/
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── src/
│   ├── index.ts
│   ├── types.ts
│   ├── models.ts
│   ├── registry.ts
│   ├── stream.ts
│   ├── session.ts
│   ├── cache.ts
│   ├── structured.ts
│   ├── event-stream.ts
│   ├── oauth.ts
│   ├── resource-params.ts
│   ├── providers/
│   │   ├── index.ts
│   │   ├── anthropic.ts
│   │   ├── openai-responses.ts
│   │   ├── openai-completions.ts
│   │   ├── google.ts
│   │   ├── mistral.ts
│   │   ├── bedrock.ts
│   │   ├── azure-openai-responses.ts
│   │   ├── claude-code-invoke.ts
│   │   ├── simple-options.ts
│   │   └── transform-messages.ts
│   ├── agents/
│   │   ├── index.ts
│   │   ├── base.ts
│   │   ├── agent-types.ts
│   │   ├── cli.ts
│   │   ├── pi-agent.ts
│   │   ├── agent-loop.ts
│   │   ├── tools.ts
│   │   ├── messages/
│   │   │   ├── index.ts
│   │   │   ├── types.ts
│   │   │   ├── codex.ts
│   │   │   ├── pi.ts
│   │   │   └── claude.ts
│   │   └── backends/
│   │       ├── index.ts
│   │       ├── base.ts
│   │       ├── streaming/
│   │       │   ├── index.ts
│   │       │   ├── base.ts
│   │       │   ├── codex.ts
│   │       │   └── pi.ts
│   │       ├── tui/
│   │       │   ├── index.ts
│   │       │   ├── tui.ts
│   │       │   ├── claude.ts
│   │       │   └── claude-fast.ts
│   │       └── in-process/
│   │           ├── index.ts
│   │           └── pi-agent.ts
│   └── utils/
│       ├── index.ts
│       ├── hash.ts
│       ├── json-parse.ts
│       ├── overflow.ts
│       ├── sanitize-unicode.ts
│       └── validation.ts
└── tests/
    ├── phase1/           # types, models, utils
    ├── phase2/           # providers, stream, registry
    ├── phase3/           # agent message types, event-stream
    ├── phase4/           # CLIAgent backends (Claude, Pi)
    ├── phase5/           # agent loop, PiAgent, session
    └── phase6/           # integration tests, full E2E
```

**Key tooling choices:**
- Runtime: Node.js 20+
- Build: `tsup` (esbuild-based bundler)
- Test: `vitest` (fast, native TS, Jest-compatible API)
- Validation: `zod` (replaces Pydantic)
- Linting: `eslint` + `prettier`

---

## Phase 1 — Foundation Types, Models & Utilities

**Goal:** Port all core data types, the model registry, and utility functions. This is the bedrock everything else depends on.

### Files to create
| Source (Python) | Target (TypeScript) |
|---|---|
| `types.py` | `src/types.ts` |
| `models.py` | `src/models.ts` |
| `utils/hash.py` | `src/utils/hash.ts` |
| `utils/json_parse.py` | `src/utils/json-parse.ts` |
| `utils/overflow.py` | `src/utils/overflow.ts` |
| `utils/sanitize_unicode.py` | `src/utils/sanitize-unicode.ts` |
| `utils/validation.py` | `src/utils/validation.ts` |
| `structured.py` | `src/structured.ts` |

### Key migration notes
- Replace Pydantic `BaseModel` with Zod schemas + inferred types (`z.infer<typeof Schema>`)
- Python `Enum` → TypeScript `const enum` or string union types
- `Union[UserMessage, AssistantMessage, ToolResultMessage]` → discriminated union on `role` field
- Content blocks → discriminated union on `type` field
- `Model`, `Context`, `Usage`, `Cost` → Zod schemas with `.parse()` validation
- Model registry (100+ models with pricing) → typed const object, exported as `MODELS`
- Port `parse_streaming_json()` for incremental JSON parsing
- Port `short_hash()` using Node `crypto` module
- Port context overflow detection and unicode sanitization

### Tests (must all pass before Phase 2)
```
tests/phase1/
├── types.test.ts           # Schema validation, discriminated unions, serialization
├── models.test.ts          # Registry lookup, pricing calculations, model metadata
├── utils/
│   ├── hash.test.ts        # Deterministic hash output
│   ├── json-parse.test.ts  # Partial/streaming JSON edge cases
│   ├── overflow.test.ts    # Context window overflow detection
│   ├── sanitize.test.ts    # Unicode sanitization
│   └── validation.test.ts  # Tool call validation
└── structured.test.ts      # JSON extraction from LLM output
```

**Exit criteria:** `vitest run tests/phase1` — all green.

---

## Phase 2 — Provider Implementations & Streaming API

**Goal:** Port all LLM provider adapters and the unified streaming/completion API.

### Files to create
| Source (Python) | Target (TypeScript) |
|---|---|
| `stream.py` | `src/stream.ts` |
| `registry.py` | `src/registry.ts` |
| `event_stream.py` | `src/event-stream.ts` |
| `cache.py` | `src/cache.ts` |
| `session.py` | `src/session.ts` |
| `oauth.py` | `src/oauth.ts` |
| `providers/anthropic.py` | `src/providers/anthropic.ts` |
| `providers/openai_responses.py` | `src/providers/openai-responses.ts` |
| `providers/openai_completions.py` | `src/providers/openai-completions.ts` |
| `providers/google.py` | `src/providers/google.ts` |
| `providers/mistral.py` | `src/providers/mistral.ts` |
| `providers/bedrock.py` | `src/providers/bedrock.ts` |
| `providers/azure_openai_responses.py` | `src/providers/azure-openai-responses.ts` |
| `providers/claude_code_invoke.py` | `src/providers/claude-code-invoke.ts` |
| `providers/simple_options.py` | `src/providers/simple-options.ts` |
| `providers/transform_messages.py` | `src/providers/transform-messages.ts` |

### Key migration notes
- `EventStream` (async generator pattern) → TypeScript `AsyncGenerator` + typed event emitter
- Python `async for` → `for await ... of`
- SQLite cache → `better-sqlite3` (sync) or `sql.js` (wasm)
- Provider SDK mapping:
  - `anthropic` Python → `@anthropic-ai/sdk` npm
  - `openai` Python → `openai` npm
  - `@google/generative-ai` npm for Google
  - `@mistralai/mistralai` npm for Mistral
  - `@aws-sdk/client-bedrock-runtime` npm for Bedrock
- `LLMSession` thread-safety → not needed in Node (single-threaded), but keep atomic accumulation pattern
- `ModelClient` with optional caching and structured output (instructor) → use Zod + custom extraction
- Provider options → TypeScript interfaces per provider with a union `ProviderOptions` type

### Tests (must all pass before Phase 3)
```
tests/phase2/
├── event-stream.test.ts        # Async generator, producer/consumer, error propagation
├── cache.test.ts               # SQLite record/replay round-trip
├── session.test.ts             # Token accumulation, cost calculation, JSON serialization
├── stream.test.ts              # stream(), complete(), simple variants (mocked providers)
├── registry.test.ts            # ModelClient routing, structured output extraction
├── providers/
│   ├── anthropic.test.ts       # Message construction, thinking support, streaming
│   ├── openai-responses.test.ts
│   ├── openai-completions.test.ts
│   ├── google.test.ts
│   ├── mistral.test.ts
│   ├── bedrock.test.ts
│   ├── azure-openai.test.ts
│   ├── claude-code-invoke.test.ts
│   ├── simple-options.test.ts
│   └── transform-messages.test.ts  # Message format conversions
└── oauth.test.ts
```

**Exit criteria:** `vitest run tests/phase2` — all green. Providers tested against mocked SDK responses (no live API calls in CI).

---

## Phase 3 — Agent Message Types & Base Agent Classes

**Goal:** Port the unified agent message system, base agent classes, and tool definitions. This sets up the contracts that backends implement.

### Files to create
| Source (Python) | Target (TypeScript) |
|---|---|
| `agents/messages/types.py` | `src/agents/messages/types.ts` |
| `agents/messages/codex.py` | `src/agents/messages/codex.ts` |
| `agents/messages/pi.py` | `src/agents/messages/pi.ts` |
| `agents/messages/claude.py` | `src/agents/messages/claude.ts` |
| `agents/base.py` | `src/agents/base.ts` |
| `agents/agent_types.py` | `src/agents/agent-types.ts` |
| `agents/tools.py` | `src/agents/tools.ts` |
| `agents/backends/base.py` | `src/agents/backends/base.ts` |
| `agents/backends/streaming/base.py` | `src/agents/backends/streaming/base.ts` |
| `agents/backends/tui/tui.py` | `src/agents/backends/tui/tui.ts` |

### Key migration notes
- `MessageType` enum + `ContentType` enum → string literal unions
- `Message` dataclass → TypeScript interface with discriminated content blocks
- `AgentResult` dataclass → interface with `ChildProcess` result instead of `subprocess.CompletedProcess`
- `TerminationReason` → string literal union
- `AgentBackend` abstract class → abstract class or interface with `execute()` signature
- `AgentStreamingBackend` → base class using `child_process.spawn()` instead of `subprocess`
- `AgentTUIBackend` → base class using `node-pty` for PTY interaction
- Pydantic models for Codex/Pi JSON parsing → Zod schemas
- `AgentEvent` subtypes → discriminated union on event `type`
- `AgentMode` (READ/WRITE) → string literal union
- `AgentContext`, `AgentLoopConfig`, `AgentTool` → TypeScript interfaces

### Tests (must all pass before Phase 4)
```
tests/phase3/
├── messages/
│   ├── types.test.ts       # Message construction, content block unions, serialization
│   ├── codex.test.ts       # Codex JSON stream parsing with fixture data
│   ├── pi.test.ts          # Pi JSON mode event parsing with fixture data
│   └── claude.test.ts      # Claude message parsing
├── base.test.ts            # Agent abstract class contract
├── agent-types.test.ts     # Type construction and validation
├── tools.test.ts           # Tool definition schema
└── backends/
    ├── base.test.ts        # AgentBackend interface contract
    ├── streaming-base.test.ts  # Command building, subprocess lifecycle
    └── tui-base.test.ts    # PTY harness utilities
```

**Exit criteria:** `vitest run tests/phase3` — all green.

---

## Phase 4 — CLIAgent Backend Implementations (Claude & Pi)

**Goal:** Implement the concrete backend classes for `CLIAgent`, specifically the **Claude** (`ClaudeTUIFastBackend`) and **Pi** (`PiAgentBackend` + `PiBackend`) backends. This is the critical phase where the agent execution engines are ported.

### Files to create
| Source (Python) | Target (TypeScript) |
|---|---|
| `agents/cli.py` | `src/agents/cli.ts` |
| `agents/backends/streaming/codex.py` | `src/agents/backends/streaming/codex.ts` |
| `agents/backends/streaming/pi.py` | `src/agents/backends/streaming/pi.ts` |
| `agents/backends/tui/claude.py` | `src/agents/backends/tui/claude.ts` |
| `agents/backends/tui/claude_fast.py` | `src/agents/backends/tui/claude-fast.ts` |
| `agents/backends/in_process/pi_agent.py` | `src/agents/backends/in-process/pi-agent.ts` |

### Key migration notes

#### CLIAgent (`cli.ts`)
- `subprocess.run()` / `subprocess.Popen()` → `child_process.spawn()` with proper stream handling
- `asyncio.run()` → native `async/await` (no event loop management needed)
- Message logging → `fs.appendFileSync()` to JSONL
- Token limiting → same logic, port `LLMSession` accumulation
- `BackendType` enum → string literal union mapped to factory function

#### ClaudeTUIFastBackend (`claude-fast.ts`)
- PTY interaction → `node-pty` (`IPty` interface)
- `os.read(fd)` / `os.write(fd)` → `pty.onData()` / `pty.write()`
- `select.select()` for PTY polling → event-driven via `pty.onData()` callback
- JSONL file polling → `fs.readFileSync()` + line offset tracking (same logic)
- Statusline metadata discovery → parse `~/.claude/statusline/metadata/*.json`
- Safety screen detection → regex match on PTY output
- `_fast_send_prompt()` paste detection → same retry-with-delay pattern
- `signal.SIGINT` / `signal.SIGTERM` → `pty.kill(signal)`
- 300s inactivity timeout → `setTimeout` / timestamp tracking

#### PiBackend (`pi.ts` — streaming subprocess)
- Command building: `["pi", "-p", "--mode", "json", ...]`
- `iter_pi_stream()` → async generator reading from `stdout` stream
- `parse_pi_stream_unified()` → Zod-validated event parsing

#### PiAgentBackend (`pi-agent.ts` — in-process)
- Runs `agent_loop()` directly (depends on Phase 5 for `agent_loop`)
- Event → Message conversion (port `_convert_agent_event_to_message()`)
- For Phase 4, stub `agent_loop()` with a mock that emits fixture events
- Full integration tested in Phase 5

#### CodexBackend (`codex.ts`)
- Command building: `["codex", "exec", "--json", ...]`
- `iter_codex_stream()` → async generator
- Codex JSON event parsing

### Tests (must ALL pass before Phase 5)

```
tests/phase4/
├── cli.test.ts                         # CLIAgent lifecycle, backend selection, token limiting
├── backends/
│   ├── streaming/
│   │   ├── codex.test.ts               # Command building, stream parsing, process lifecycle
│   │   └── pi.test.ts                  # Command building, JSON mode parsing, streaming
│   ├── tui/
│   │   ├── claude.test.ts              # Base TUI: PTY read/write, file polling, message parsing
│   │   └── claude-fast.test.ts         # Fast variant: single-launch, statusline discovery,
│   │                                   #   safety screen, paste detection, timeout, IAMDONE
│   └── in-process/
│       └── pi-agent.test.ts            # Event→Message conversion, usage accumulation
├── integration/
│   ├── claude-backend.integration.ts   # End-to-end: launch PTY → send prompt → poll messages
│   │                                   #   → detect completion → cleanup (mocked claude binary)
│   ├── pi-backend.integration.ts       # End-to-end: spawn pi subprocess → stream events
│   │                                   #   → parse messages → detect termination (mocked pi binary)
│   └── cli-agent.integration.ts        # CLIAgent with each backend type, verify:
│                                       #   - correct backend instantiation
│                                       #   - message callback invocation
│                                       #   - session usage accumulation
│                                       #   - termination reason detection
│                                       #   - JSONL message logging
└── fixtures/
    ├── claude-session.jsonl            # Real Claude JSONL session data for parsing tests
    ├── pi-stream.jsonl                 # Real Pi JSON mode output for parsing tests
    └── codex-stream.jsonl              # Real Codex JSON output for parsing tests
```

**Test strategy for backends:**
- **Unit tests:** Mock `node-pty` and `child_process` — verify command construction, output parsing, state machine transitions
- **Integration tests:** Use mock binaries (simple Node scripts that emit fixture data to stdout/files) to test full lifecycle without real LLM calls
- **Claude backend specifics to test:**
  - Statusline metadata JSON parsing
  - JSONL file polling with line offset tracking
  - Safety screen regex detection and dismissal
  - Paste detection and retry logic
  - 300s inactivity timeout
  - IAMDONE termination detection
  - Token limit termination
  - Process cleanup (SIGINT → SIGTERM → SIGKILL escalation)
- **Pi backend specifics to test:**
  - JSON mode event stream parsing (all event types)
  - `--max-session-tokens` argument passthrough
  - Streaming generator backpressure

**Exit criteria:** `vitest run tests/phase4` — all green. Both Claude and Pi backends execute against mocked processes and produce correct `AgentResult` objects.

---

## Phase 5 — Agent Loop, PiAgent & Session Integration

**Goal:** Port the core agent loop, the `PiAgent` class (in-process agent with event subscriptions, steering, follow-up), and wire up full session integration.

### Files to create
| Source (Python) | Target (TypeScript) |
|---|---|
| `agents/agent_loop.py` | `src/agents/agent-loop.ts` |
| `agents/pi_agent.py` | `src/agents/pi-agent.ts` |
| `resource_params.py` | `src/resource-params.ts` |

### Key migration notes
- `agent_loop()` → async generator yielding `AgentEvent` discriminated union
- `agent_loop_continue()` → same pattern, picks up from existing context
- `PiAgent` state management → class with typed state object
- `subscribe(fn)` → `EventEmitter` or custom typed subscription pattern
- Steering queue (interrupt mid-run) → same `Promise`-based interrupt pattern
- Follow-up queue (after run completes) → simple async queue
- Wire `PiAgentBackend` (from Phase 4) to real `agent_loop()` instead of stub
- `resource_params.py` → port extraction prompts and types

### Tests (must all pass before Phase 6)
```
tests/phase5/
├── agent-loop.test.ts          # Loop lifecycle, multi-turn, tool execution, termination
├── pi-agent.test.ts            # State management, subscribe/unsubscribe, prompt/continue
├── pi-agent-steering.test.ts   # Mid-run steering interrupts
├── pi-agent-follow-up.test.ts  # Post-run follow-up queue
├── session-integration.test.ts # Cross-backend session accumulation, JSON export
├── resource-params.test.ts     # Extraction prompt templates, type validation
└── integration/
    └── pi-agent-backend-full.test.ts  # PiAgentBackend with real agent_loop (mocked LLM)
```

**Exit criteria:** `vitest run tests/phase5` — all green.

---

## Phase 6 — Public API, Index Exports & End-to-End Integration

**Goal:** Wire up the public API surface (`src/index.ts`), ensure all 100+ exports match the Python package, and run full end-to-end integration tests.

### Files to create
| Source (Python) | Target (TypeScript) |
|---|---|
| `__init__.py` | `src/index.ts` |

### Key migration notes
- Match all public exports from Python `__init__.py`
- Ensure `tsup` bundle produces both ESM and CJS outputs
- Add JSDoc comments on public API functions
- Verify type exports are usable from consumer packages

### Tests (must all pass for migration to be complete)
```
tests/phase6/
├── index.test.ts               # All public exports exist and have correct types
├── api-parity.test.ts          # Verify export names match Python __init__.py
├── e2e/
│   ├── stream-complete.e2e.ts  # stream() + complete() with mocked provider
│   ├── cli-agent-claude.e2e.ts # Full CLIAgent run with Claude backend (mocked)
│   ├── cli-agent-pi.e2e.ts     # Full CLIAgent run with Pi backend (mocked)
│   ├── pi-agent-loop.e2e.ts    # PiAgent multi-turn with steering (mocked LLM)
│   └── cache-replay.e2e.ts     # Record a session, replay from cache, verify identical output
└── regression/
    └── python-parity.test.ts   # Given same inputs, verify TS outputs match Python outputs
                                # (run both implementations, compare serialized results)
```

**Exit criteria:** `vitest run` (all phases) — all green. Package builds with `tsup` and exports resolve correctly.

---

## Dependency Summary

| Python | TypeScript Equivalent |
|---|---|
| `pydantic` | `zod` |
| `anthropic` | `@anthropic-ai/sdk` |
| `openai` | `openai` |
| `google-generativeai` | `@google/generative-ai` |
| `mistralai` | `@mistralai/mistralai` |
| `boto3` (bedrock) | `@aws-sdk/client-bedrock-runtime` |
| `instructor` | Custom Zod extraction or `instructor-js` |
| `jinja2` | `nunjucks` or template literals |
| `opik` | Custom instrumentation or OpenTelemetry |
| `asyncio` | Native `async/await` |
| `subprocess` | `child_process` |
| `pty` (via claudeline) | `node-pty` |
| `sqlite3` | `better-sqlite3` |
| `pytest` / `pytest-asyncio` | `vitest` |
| `dataclasses` | TypeScript interfaces / classes |

---

## Phase Dependency Graph

```
Phase 1 (Types, Models, Utils)
    │
    v
Phase 2 (Providers, Streaming API)
    │
    v
Phase 3 (Agent Messages, Base Classes)
    │
    v
Phase 4 (CLIAgent Backends: Claude & Pi)  ← critical phase
    │
    v
Phase 5 (Agent Loop, PiAgent, Session)
    │
    v
Phase 6 (Public API, E2E Integration)
```

Each phase is gated by its test suite. No phase begins until the previous phase's tests are 100% passing.
