/**
 * Google Generative AI provider stub.
 * TypeScript port of llm_lib/providers/google.py
 */

import type { Model, Context, ProviderOptions } from '../types';
import { AssistantMessageEventStream } from '../event-stream';

export function streamGoogle(
  _model: Model,
  _context: Context,
  _options: ProviderOptions,
): AssistantMessageEventStream {
  throw new Error('Not implemented: streamGoogle');
}
