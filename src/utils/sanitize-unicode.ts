/**
 * Remove unpaired Unicode surrogate characters.
 * TypeScript port of llm_lib/utils/sanitize_unicode.py
 *
 * In JavaScript, strings are UTF-16 code units, so lone surrogates can appear.
 * This regex finds high surrogates not followed by low surrogates and
 * low surrogates not preceded by high surrogates.
 */

// Matches lone surrogates:
// - High surrogate (U+D800-U+DBFF) not followed by a low surrogate
// - Low surrogate (U+DC00-U+DFFF) not preceded by a high surrogate
const LONE_SURROGATE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export function sanitizeSurrogates(text: string): string {
  return text.replace(LONE_SURROGATE, '');
}
