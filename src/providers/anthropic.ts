/**
 * Anthropic provider stub.
 * TypeScript port of llm_lib/providers/anthropic.py
 */

import type { Model, Context, ProviderOptions } from '../types';
import { AssistantMessageEventStream } from '../event-stream';

export function streamAnthropic(
  _model: Model,
  _context: Context,
  _options: ProviderOptions,
): AssistantMessageEventStream {
  throw new Error('Not implemented: streamAnthropic');
}
