/**
 * Streaming JSON parser for partial/incomplete JSON.
 * TypeScript port of llm_lib/utils/json_parse.py
 */

export function parseStreamingJson(partialJson: string | null): Record<string, unknown> {
  if (!partialJson || !partialJson.trim()) {
    return {};
  }

  // Try standard parsing first (fastest for complete JSON)
  try {
    const result = JSON.parse(partialJson);
    if (typeof result === 'object' && result !== null && !Array.isArray(result)) {
      return result as Record<string, unknown>;
    }
    return {};
  } catch {
    // Fall through to fixup
  }

  // Last resort: try to fix common incomplete JSON patterns
  try {
    let fixed = partialJson.trimEnd();
    const openBraces = (fixed.match(/{/g) || []).length - (fixed.match(/}/g) || []).length;
    const openBrackets = (fixed.match(/\[/g) || []).length - (fixed.match(/]/g) || []).length;
    fixed += ']'.repeat(Math.max(0, openBrackets));
    fixed += '}'.repeat(Math.max(0, openBraces));
    const result = JSON.parse(fixed);
    if (typeof result === 'object' && result !== null && !Array.isArray(result)) {
      return result as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}
