/**
 * Event stream implementation for async iteration over LLM responses.
 * TypeScript port of llm_lib/event_stream.py
 */

import type {
  AssistantMessage,
  AssistantMessageEvent,
  DoneEvent,
  ErrorEvent,
} from './types';

/**
 * Generic event stream class for async iteration.
 *
 * Supports:
 * - Async iteration over events
 * - Awaiting the final result
 * - Push-based event delivery
 *
 * Uses a queue + resolve/reject pattern instead of asyncio.Event.
 */
export class EventStream<T, R> {
  private _buffer: T[] = [];
  private _done = false;
  private readonly _isComplete: (event: T) => boolean;
  private readonly _extractResult: (event: T) => R;
  private _finalResult: R | undefined = undefined;
  private _error: Error | undefined = undefined;
  private _producer: (() => Promise<void>) | undefined = undefined;
  private _producerStarted = false;

  // Waiting resolver for the async iterator
  private _waitResolve: (() => void) | undefined = undefined;

  // Result promise + resolver
  private _resultPromise: Promise<R>;
  private _resultResolve!: (value: R) => void;
  private _resultReject!: (error: Error) => void;

  constructor(
    isComplete: (event: T) => boolean,
    extractResult: (event: T) => R,
  ) {
    this._isComplete = isComplete;
    this._extractResult = extractResult;
    this._resultPromise = new Promise<R>((resolve, reject) => {
      this._resultResolve = resolve;
      this._resultReject = reject;
    });
  }

  /**
   * Set the producer function that will generate events.
   */
  setProducer(producer: () => Promise<void>): void {
    this._producer = producer;
  }

  /**
   * Start the producer if it hasn't been started yet.
   */
  private _startProducer(): void {
    if (this._producer && !this._producerStarted) {
      this._producerStarted = true;
      this._producer().catch((err) => {
        this._error = err instanceof Error ? err : new Error(String(err));
        this._done = true;
        this._resultReject(this._error);
        this._wake();
      });
    }
  }

  /**
   * Wake up any waiting async iterator.
   */
  private _wake(): void {
    if (this._waitResolve) {
      const resolve = this._waitResolve;
      this._waitResolve = undefined;
      resolve();
    }
  }

  /**
   * Push an event to the stream.
   */
  push(event: T): void {
    if (this._done) {
      return;
    }

    if (this._isComplete(event)) {
      this._done = true;
      try {
        this._finalResult = this._extractResult(event);
        this._resultResolve(this._finalResult);
      } catch (e) {
        this._error = e instanceof Error ? e : new Error(String(e));
        this._resultReject(this._error);
      }
    }

    this._buffer.push(event);
    this._wake();
  }

  /**
   * End the stream, optionally with a result.
   */
  end(result?: R): void {
    this._done = true;
    if (result !== undefined) {
      this._finalResult = result;
      this._resultResolve(result);
    }
    this._wake();
  }

  /**
   * Async iterator implementation.
   */
  async *[Symbol.asyncIterator](): AsyncIterator<T> {
    this._startProducer();

    while (true) {
      // Yield any buffered events
      while (this._buffer.length > 0) {
        yield this._buffer.shift()!;
      }

      // Check if we're done
      if (this._done) {
        return;
      }

      // Wait for new events
      await new Promise<void>((resolve) => {
        this._waitResolve = resolve;
      });
    }
  }

  /**
   * Await the final result.
   */
  async result(): Promise<R> {
    this._startProducer();
    return this._resultPromise;
  }
}

/**
 * Event stream specialized for assistant message events.
 */
export class AssistantMessageEventStream extends EventStream<
  AssistantMessageEvent,
  AssistantMessage
> {
  constructor() {
    super(
      (event) => event.type === 'done' || event.type === 'error',
      AssistantMessageEventStream._extractMessage,
    );
  }

  private static _extractMessage(
    event: AssistantMessageEvent,
  ): AssistantMessage {
    if (event.type === 'done') {
      return (event as DoneEvent).message;
    }
    if (event.type === 'error') {
      return (event as ErrorEvent).error;
    }
    throw new Error(
      `Unexpected event type for final result: ${event.type}`,
    );
  }
}
