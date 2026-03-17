import { describe, it, expect } from 'vitest';
import { EventStream } from '../../src/event-stream';

interface TestEvent {
  type: string;
  data?: string;
}

function createTestStream() {
  return new EventStream<TestEvent, string>(
    (e) => e.type === 'done',
    (e) => e.data ?? 'complete',
  );
}

describe('EventStream', () => {
  it('push/iterate pattern works', async () => {
    const stream = createTestStream();
    const collected: TestEvent[] = [];

    // Push events before iterating
    stream.push({ type: 'text', data: 'hello' });
    stream.push({ type: 'text', data: 'world' });
    stream.push({ type: 'done', data: 'final' });

    for await (const event of stream) {
      collected.push(event);
    }

    expect(collected).toHaveLength(3);
    expect(collected[0].data).toBe('hello');
    expect(collected[1].data).toBe('world');
    expect(collected[2].type).toBe('done');
  });

  it('detects completion on done event', async () => {
    const stream = createTestStream();
    stream.push({ type: 'text', data: 'a' });
    stream.push({ type: 'done', data: 'result' });

    const result = await stream.result();
    expect(result).toBe('result');
  });

  it('result() returns when done event arrives', async () => {
    const stream = createTestStream();

    // Push done asynchronously
    setTimeout(() => {
      stream.push({ type: 'text', data: 'a' });
      stream.push({ type: 'done', data: 'async-result' });
    }, 10);

    const result = await stream.result();
    expect(result).toBe('async-result');
  });

  it('producer pattern works', async () => {
    const stream = createTestStream();
    const collected: TestEvent[] = [];

    stream.setProducer(async () => {
      stream.push({ type: 'text', data: 'from-producer' });
      stream.push({ type: 'done', data: 'producer-done' });
    });

    for await (const event of stream) {
      collected.push(event);
    }

    expect(collected).toHaveLength(2);
    expect(collected[0].data).toBe('from-producer');
    expect(collected[1].data).toBe('producer-done');
  });

  it('end() with result resolves result promise', async () => {
    const stream = createTestStream();
    stream.end('explicit-result');
    const result = await stream.result();
    expect(result).toBe('explicit-result');
  });
});
