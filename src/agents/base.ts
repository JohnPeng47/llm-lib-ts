/**
 * Base agent classes and enums.
 * TypeScript port of agents/base.py.
 */

import type { AgentResult } from './messages/types';

// =============================================================================
// Agent Mode
// =============================================================================

export const AgentMode = {
  READ: 'read',
  WRITE: 'write',
} as const;
export type AgentMode = (typeof AgentMode)[keyof typeof AgentMode];

// =============================================================================
// Agent Base Class
// =============================================================================

/**
 * Shared interface for all agents.
 */
export abstract class Agent {
  prompt: string;
  mode: AgentMode;

  constructor(prompt: string, mode: AgentMode = AgentMode.READ) {
    this.prompt = prompt;
    this.mode = mode;
  }

  abstract run(): AgentResult;
}
