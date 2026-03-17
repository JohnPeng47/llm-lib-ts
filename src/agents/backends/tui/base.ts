/**
 * TUI (PTY-driven) backend base classes.
 * TypeScript port of agents/backends/tui/base.py.
 */

import { AgentBackend } from '../base';

/**
 * Marker base class for PTY/TUI driven backends.
 *
 * TUI backends still implement `AgentBackend.execute()`; this class exists to
 * group helpers and semantics specific to TUI-driven agents.
 */
export abstract class AgentTUIBackend extends AgentBackend {}
