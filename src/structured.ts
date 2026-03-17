/**
 * Structured output utilities for LLM responses.
 * TypeScript port of llm_lib/structured.py
 *
 * Provides JSON extraction, schema prompt generation, and response parsing
 * using Zod schemas instead of Pydantic.
 */
import { z } from 'zod';

/**
 * Extract JSON from LLM response.
 *
 * Handles:
 * - Markdown code blocks (```json ... ```)
 * - Raw JSON objects with surrounding text
 * - Nested braces via stack-based matching
 */
export function extractJson(response: string): string {
  // Try markdown code block first
  if (response.includes('```json')) {
    const parts = response.split('```json');
    if (parts.length > 1) {
      const inner = parts[1].split('```');
      if (inner.length > 0) {
        return inner[0].trim();
      }
    }
  }

  // Also try generic code block
  if (response.includes('```') && response.includes('{')) {
    const parts = response.split('```');
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 1 && parts[i].includes('{')) {
        // Odd indices are inside code blocks
        let part = parts[i].trim();
        const lines = part.split('\n');
        if (lines.length > 0 && !lines[0].trim().startsWith('{')) {
          part = lines.slice(1).join('\n');
        }
        if (part.includes('{')) {
          return part.trim();
        }
      }
    }
  }

  // Find the first opening brace
  let startIdx = response.indexOf('{');
  if (startIdx === -1) {
    // No JSON object found, try array
    startIdx = response.indexOf('[');
    if (startIdx === -1) {
      return response;
    }

    // Handle JSON arrays
    const stack: string[] = [];
    for (let i = startIdx; i < response.length; i++) {
      const char = response[i];
      if (char === '[') {
        stack.push(char);
      } else if (char === ']') {
        if (stack.length > 0) {
          stack.pop();
          if (stack.length === 0) {
            return response.slice(startIdx, i + 1);
          }
        }
      }
    }
    return response.slice(startIdx);
  }

  // Use stack-based parsing to find matching closing brace
  const stack: string[] = [];
  let inString = false;
  let escapeNext = false;

  for (let i = startIdx; i < response.length; i++) {
    const char = response[i];

    if (escapeNext) {
      escapeNext = false;
      continue;
    }

    if (char === '\\') {
      escapeNext = true;
      continue;
    }

    if (char === '"' && !escapeNext) {
      inString = !inString;
      continue;
    }

    if (inString) {
      continue;
    }

    if (char === '{') {
      stack.push(char);
    } else if (char === '}') {
      if (stack.length > 0) {
        stack.pop();
        if (stack.length === 0) {
          return response.slice(startIdx, i + 1);
        }
      }
    }
  }

  // If we get here, unmatched braces - return from start to end
  return response.slice(startIdx);
}

/**
 * Generate a prompt suffix instructing the LLM to output JSON matching the schema.
 *
 * Uses Zod's internal JSON schema generation when available, otherwise
 * provides the schema description.
 */
export function getJsonSchemaPrompt(schema: z.ZodType): string {
  let schemaStr: string;

  // Try to get JSON schema representation
  if ('_def' in schema) {
    // Walk the Zod schema to produce a basic JSON schema
    const jsonSchema = zodToBasicJsonSchema(schema);
    schemaStr = JSON.stringify(jsonSchema, null, 2);
  } else {
    schemaStr = String(schema);
  }

  return `

Respond with a JSON object matching this schema:

\`\`\`json
${schemaStr}
\`\`\`

Important:
- Return ONLY the JSON object, no additional text before or after
- Ensure all required fields are present
- Use the exact field names as shown in the schema`;
}

/**
 * Extract and validate JSON response against a Zod schema.
 */
export function parseResponse<T>(response: string, schema: z.ZodType<T>): T {
  const jsonStr = extractJson(response);
  const parsed = JSON.parse(jsonStr);
  return schema.parse(parsed);
}

/** Backward compatibility alias */
export const getInstructorPrompt = getJsonSchemaPrompt;

// ---------------------------------------------------------------------------
// Internal: basic Zod-to-JSON-Schema conversion
// ---------------------------------------------------------------------------

function zodToBasicJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const def = (schema as unknown as { _def: Record<string, unknown> })._def;
  if (!def) return {};

  const typeName = def['typeName'] as string | undefined;

  switch (typeName) {
    case 'ZodObject': {
      const shape = (def['shape'] as (() => Record<string, z.ZodType>) | undefined);
      if (!shape) return { type: 'object' };
      const shapeObj = typeof shape === 'function' ? shape() : shape;
      const properties: Record<string, unknown> = {};
      const required: string[] = [];
      for (const [key, value] of Object.entries(shapeObj)) {
        properties[key] = zodToBasicJsonSchema(value);
        // Check if optional
        const innerDef = (value as unknown as { _def: Record<string, unknown> })._def;
        if (innerDef?.['typeName'] !== 'ZodOptional') {
          required.push(key);
        }
      }
      const result: Record<string, unknown> = { type: 'object', properties };
      if (required.length > 0) result['required'] = required;
      return result;
    }
    case 'ZodString':
      return { type: 'string' };
    case 'ZodNumber':
      return { type: 'number' };
    case 'ZodBoolean':
      return { type: 'boolean' };
    case 'ZodArray': {
      const itemType = def['type'] as z.ZodType | undefined;
      return { type: 'array', items: itemType ? zodToBasicJsonSchema(itemType) : {} };
    }
    case 'ZodOptional': {
      const innerType = def['innerType'] as z.ZodType | undefined;
      return innerType ? zodToBasicJsonSchema(innerType) : {};
    }
    case 'ZodLiteral':
      return { const: def['value'] };
    case 'ZodEnum':
      return { enum: def['values'] };
    case 'ZodUnion': {
      const options = def['options'] as z.ZodType[] | undefined;
      if (options) {
        return { oneOf: options.map(zodToBasicJsonSchema) };
      }
      return {};
    }
    default:
      return {};
  }
}
