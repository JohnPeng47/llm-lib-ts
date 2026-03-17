/**
 * Model registry that maps function names to llm_lib Models.
 * TypeScript port of llm_lib/registry.py
 */

import type { Model, Context, Usage, AnthropicOptions } from './types';
import { Usage as UsageClass } from './types';
import { getModelById } from './models';
import { complete } from './stream';
import { getOAuthApiKeySync } from './oauth';

/**
 * Response from ModelClient.invoke / ainvoke.
 */
export interface LMPResponse {
  content: string;
  completion: any; // string for plain text, parsed object for structured output
  usage?: Usage;
}

/**
 * Client for invoking LLM models with optional structured output.
 */
export class ModelClient {
  private readonly _llmModel: Model;
  private readonly _modelName: string;
  private readonly _cache: any | null; // Optional ModelCache
  private readonly _functionName: string;
  private readonly _usageLog: _UsageLog | null;

  constructor(
    model: Model,
    cache: any | null = null,
    functionName: string = '',
    usageLog: _UsageLog | null = null,
  ) {
    this._llmModel = model;
    this._modelName = model.id;
    this._cache = cache;
    this._functionName = functionName;
    this._usageLog = usageLog;
  }

  get modelName(): string {
    return this._modelName;
  }

  // -- cache helpers -------------------------------------------------------

  private _cacheCapture(
    testName: string,
    result: LMPResponse,
    responseFormat: any | null,
  ): void {
    let content: string;
    if (responseFormat !== null && responseFormat !== undefined) {
      content =
        typeof result.completion === 'string'
          ? result.completion
          : JSON.stringify(result.completion);
    } else {
      content = result.content;
    }

    this._cache.store(testName, this._functionName, content, this._modelName);
  }

  private _cacheReplay(
    testName: string,
    _responseFormat: any | null,
  ): LMPResponse {
    const cached = this._cache.readNext(testName, this._functionName);
    if (cached === null) {
      throw new Error(
        `LLM cache exhausted: no more cached responses for ` +
          `test=${testName}, function=${this._functionName}`,
      );
    }

    // For now, return as plain text (structured parsing can be added later)
    return { content: cached, completion: cached, usage: undefined };
  }

  // -- invoke / ainvoke ----------------------------------------------------

  /**
   * Invoke the model asynchronously.
   */
  async ainvoke(
    prompt: string,
    responseFormat: any | null = null,
    maxRetries: number = 3,
    options?: { oauth?: boolean },
  ): Promise<LMPResponse> {
    const oauth = options?.oauth ?? true;

    if (this._cache !== null) {
      const testName = this._cache.requireTestName();
      if (this._cache.mode === 'replay') {
        return this._cacheReplay(testName, responseFormat);
      }
    }

    const result = await this._ainvokeLlm(prompt, responseFormat, maxRetries, oauth);

    if (this._cache !== null && this._cache.mode === 'capture') {
      const testName = this._cache.requireTestName();
      this._cacheCapture(testName, result, responseFormat);
    }

    return result;
  }

  private async _ainvokeLlm(
    prompt: string,
    _responseFormat: any | null,
    _maxRetries: number,
    oauth: boolean,
  ): Promise<LMPResponse> {
    // Create context from prompt string
    const context: Context = {
      messages: [
        {
          role: 'user' as const,
          content: prompt,
          timestamp: Date.now(),
        },
      ],
    };

    // Build options with OAuth API key if requested for Anthropic
    let opts: AnthropicOptions | undefined;
    if (oauth && this._llmModel.provider === 'anthropic') {
      const oauthKey = getOAuthApiKeySync('anthropic');
      if (oauthKey) {
        opts = { apiKey: oauthKey };
      }
    }

    // Call llm_lib.complete()
    const response = await complete(this._llmModel, context, opts);

    // Check for errors
    if (response.stopReason === 'error') {
      const errorMsg = response.errorMessage ?? 'Unknown LLM error';
      throw new Error(`LLM API error: ${errorMsg}`);
    }

    // Extract text content from response
    const textParts: string[] = [];
    for (const block of response.content) {
      if (block.type === 'text') {
        textParts.push(block.text);
      }
    }
    const content = textParts.join('');

    // Record usage
    if (this._usageLog && response.usage) {
      this._usageLog.record(
        this._functionName,
        this._modelName,
        response.usage,
      );
    }

    return { content, completion: content, usage: response.usage };
  }

  /**
   * Synchronous invoke - not recommended in Node.js.
   * Prefer ainvoke() instead.
   */
  invoke(
    prompt: string,
    responseFormat: any | null = null,
    maxRetries: number = 3,
    options?: { oauth?: boolean },
  ): Promise<LMPResponse> {
    // In Node.js, we can't synchronously run async code easily.
    // Return the promise and let the caller await it.
    return this.ainvoke(prompt, responseFormat, maxRetries, options);
  }
}

/**
 * Thread-safe accumulator for LLM call usage across a ModelRegistry.
 */
export class _UsageLog {
  private _records: Array<[string, string, Usage]> = [];

  record(functionName: string, modelName: string, usage: Usage): void {
    this._records.push([functionName, modelName, usage]);
  }

  get total(): Usage {
    let acc = new UsageClass();
    for (const [, , u] of this._records) {
      acc = acc.add(u as UsageClass);
    }
    return acc;
  }

  get records(): Array<[string, string, Usage]> {
    return [...this._records];
  }

  summaryByFunction(): Record<string, Record<string, any>> {
    const out: Record<string, Record<string, any>> = {};
    for (const [fn, model, u] of this._records) {
      if (!(fn in out)) {
        out[fn] = {
          model,
          calls: 0,
          input_tokens: 0,
          output_tokens: 0,
          cache_read_tokens: 0,
          cache_write_tokens: 0,
          cost: 0,
        };
      }
      const s = out[fn];
      s.calls += 1;
      s.input_tokens += u.input;
      s.output_tokens += u.output;
      s.cache_read_tokens += u.cacheRead;
      s.cache_write_tokens += u.cacheWrite;
      s.cost += u.cost.total;
    }
    return out;
  }
}

/**
 * Maps function names to llm_lib Models.
 */
export class ModelRegistry {
  private readonly _functionMap: Record<string, string>;
  private readonly _logDir: string | null;
  private readonly _adapters: Record<string, any> = {};
  readonly usage: _UsageLog;
  private readonly _cache: any | null;

  constructor(
    functionMap: Record<string, string>,
    logDir: string | null = null,
  ) {
    this._functionMap = functionMap;
    this._logDir = logDir;
    this.usage = new _UsageLog();
    this._cache = null;

    const cacheMode = (process.env.LLM_CACHE_MODE ?? '').trim().toLowerCase();
    if (cacheMode === 'capture' || cacheMode === 'replay') {
      const { ModelCache } = require('./cache');
      const dbPath = process.env.LLM_CACHE_DB ?? '.llm_cache.db';
      (this as any)._cache = new ModelCache(dbPath, cacheMode);
    }
  }

  /**
   * Get a ModelClient for a function.
   */
  get(functionName: string): any {
    if (!(functionName in this._adapters)) {
      if (!(functionName in this._functionMap)) {
        throw new Error(`Unknown function: ${functionName}`);
      }

      const modelId = this._functionMap[functionName];
      let client: any;

      if (modelId === 'claude-code-invoke') {
        const { ClaudeCodeInvokeClient } = require('./providers/claude-code-invoke');
        client = new ClaudeCodeInvokeClient();
      } else {
        const model = getModelById(modelId);
        client = new ModelClient(
          model,
          this._cache,
          functionName,
          this.usage,
        );
      }

      this._adapters[functionName] = client;
    }

    return this._adapters[functionName];
  }

  /**
   * Get the raw Model for a function (for direct llm_lib usage).
   */
  getModel(functionName: string): Model {
    if (!(functionName in this._functionMap)) {
      throw new Error(`Unknown function: ${functionName}`);
    }

    const modelId = this._functionMap[functionName];
    if (modelId === 'claude-code-invoke') {
      throw new Error(
        'claude-code-invoke does not map to a raw llm_lib Model',
      );
    }
    return getModelById(modelId);
  }

  /**
   * Check if a function is registered.
   */
  has(functionName: string): boolean {
    return functionName in this._functionMap;
  }

  get logDir(): string | null {
    return this._logDir;
  }
}
