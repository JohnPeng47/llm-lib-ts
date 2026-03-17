/**
 * OpenAI Completions API provider stub.
 * TypeScript port of llm_lib/providers/openai_completions.py
 */

import type { Model, Context, ProviderOptions } from '../types';
import { AssistantMessageEventStream } from '../event-stream';

export function streamOpenaiCompletions(
  _model: Model,
  _context: Context,
  _options: ProviderOptions,
): AssistantMessageEventStream {
  throw new Error('Not implemented: streamOpenaiCompletions');
}
