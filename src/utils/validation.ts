/**
 * Tool call argument validation against JSON Schema.
 * TypeScript port of llm_lib/utils/validation.py
 *
 * Uses basic structural validation (required fields, type checks) without
 * a full JSON Schema validator dependency. For production use, consider
 * adding Ajv.
 */
import type { Tool, ToolCall } from '../types.js';

export function validateToolCall(tools: Tool[], toolCall: ToolCall): Record<string, unknown> {
  const tool = tools.find((t) => t.name === toolCall.name);
  if (!tool) {
    throw new Error(`Tool "${toolCall.name}" not found`);
  }
  return validateToolArguments(tool, toolCall);
}

export function validateToolArguments(tool: Tool, toolCall: ToolCall): Record<string, unknown> {
  const schema = tool.parameters;
  if (!schema) {
    return toolCall.arguments as Record<string, unknown>;
  }

  const args = { ...toolCall.arguments } as Record<string, unknown>;

  // Basic validation: check required fields
  const required = schema['required'] as string[] | undefined;
  if (required && Array.isArray(required)) {
    const missing = required.filter((field) => !(field in args));
    if (missing.length > 0) {
      throw new Error(
        `Validation failed for tool "${toolCall.name}":\n` +
          missing.map((f) => `  - ${f}: required field missing`).join('\n') +
          `\n\nReceived arguments:\n${JSON.stringify(toolCall.arguments, null, 2)}`
      );
    }
  }

  // Basic validation: check property types if "properties" is defined
  const properties = schema['properties'] as Record<string, Record<string, unknown>> | undefined;
  if (properties) {
    const errors: string[] = [];
    for (const [key, value] of Object.entries(args)) {
      const propSchema = properties[key];
      if (!propSchema) continue;

      const expectedType = propSchema['type'] as string | undefined;
      if (!expectedType) continue;

      const actualType = Array.isArray(value) ? 'array' : typeof value;
      const typeMap: Record<string, string> = {
        string: 'string',
        number: 'number',
        integer: 'number',
        boolean: 'boolean',
        array: 'array',
        object: 'object',
      };

      if (typeMap[expectedType] && typeMap[expectedType] !== actualType) {
        errors.push(`  - ${key}: expected ${expectedType}, got ${actualType}`);
      }
    }

    if (errors.length > 0) {
      throw new Error(
        `Validation failed for tool "${toolCall.name}":\n` +
          errors.join('\n') +
          `\n\nReceived arguments:\n${JSON.stringify(toolCall.arguments, null, 2)}`
      );
    }
  }

  return args;
}
