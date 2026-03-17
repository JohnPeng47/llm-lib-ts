/**
 * Fast deterministic hash to shorten long strings.
 * TypeScript port of llm_lib/utils/hash.py
 */

function toBase36(n: number): string {
  // Ensure unsigned 32-bit
  n = n >>> 0;
  if (n === 0) return '0';
  const digits = '0123456789abcdefghijklmnopqrstuvwxyz';
  const result: string[] = [];
  while (n > 0) {
    result.push(digits[n % 36]);
    n = Math.floor(n / 36);
  }
  return result.reverse().join('');
}

export function shortHash(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;

  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }

  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);

  return toBase36(h2) + toBase36(h1);
}
