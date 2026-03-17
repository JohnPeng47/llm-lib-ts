/**
 * Azure OpenAI Responses API provider stub.
 * TypeScript port of llm_lib/providers/azure_openai_responses.py
 */

import type { Model, Context, ProviderOptions } from '../types';
import { AssistantMessageEventStream } from '../event-stream';

export function streamAzureOpenaiResponses(
  _model: Model,
  _context: Context,
  _options: ProviderOptions,
): AssistantMessageEventStream {
  throw new Error('Not implemented: streamAzureOpenaiResponses');
}
