/**
 * Workflow node configuration contract.
 *
 * The backend (ARCHITECTURE.md §8, `WorkflowService`/`ToolRuntime`) accepts a
 * JSON object per node and only understands these keys:
 *   agent          -> agentId, inputTemplate, optional retry
 *   tool(http_get) -> toolType, url, optional retry
 *   tool(json_transform) -> toolType, mapping (output key -> dot path, e.g. {"summary": "data.summary"}), optional retry
 *   condition      -> path, operator, optional value
 *   approval       -> instructions, optional payloadTemplate
 *   output         -> outputTemplate
 *
 * Editor-only values such as the node label must never be sent as config.
 */

export type WorkflowNodeKind = 'agent' | 'tool' | 'condition' | 'approval' | 'output';

export const CONDITION_OPERATORS = [
  'equals',
  'not_equals',
  'contains',
  'exists',
  'is_empty',
  'gt',
  'lt',
] as const;

export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

export const RETRY_DEFAULTS = {
  maxAttempts: 3,
  initialDelaySeconds: 5,
  backoffMultiplier: 2,
  maxDelaySeconds: 60,
} as const;

export function validateRetryPolicy(retry: unknown): string[] {
  if (retry === undefined || retry === null) return [];
  if (!isPlainObject(retry)) return ['Retry policy must be a JSON object'];
  const errors: string[] = [];
  const maxAttempts = Number(retry.maxAttempts ?? 1);
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) {
    errors.push('Retry attempts must be a whole number between 1 and 10');
  }
  const initialDelay = Number(retry.initialDelaySeconds ?? 1);
  if (!Number.isFinite(initialDelay) || initialDelay < 0 || initialDelay > 3600) {
    errors.push('Retry initial delay must be between 0 and 3600 seconds');
  }
  const multiplier = Number(retry.backoffMultiplier ?? 2);
  if (!Number.isFinite(multiplier) || multiplier < 1 || multiplier > 10) {
    errors.push('Retry backoff multiplier must be between 1 and 10');
  }
  const maxDelay = Number(retry.maxDelaySeconds ?? 60);
  if (!Number.isFinite(maxDelay) || maxDelay < 0 || maxDelay > 86400) {
    errors.push('Retry max delay must be between 0 and 86400 seconds');
  }
  return errors;
}

export type NodeConfig = Record<string, unknown>;

export type ParseObjectResult =
  | { ok: true; value: NodeConfig }
  | { ok: false; error: string };

export function isPlainObject(value: unknown): value is NodeConfig {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseJsonObject(text: string, label: string): ParseObjectResult {
  if (!text.trim()) {
    return { ok: false, error: `${label} is required` };
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: `${label} must be valid JSON` };
  }
  if (!isPlainObject(value)) {
    return { ok: false, error: `${label} must be a JSON object` };
  }
  return { ok: true, value };
}

/** Drops editor-only fields (the label is stored on the node itself). */
export function toBackendConfig(config: NodeConfig): NodeConfig {
  const { label: _label, ...rest } = config;
  return rest;
}

export function validateNodeConfig(kind: WorkflowNodeKind, config: NodeConfig): string[] {
  switch (kind) {
    case 'agent':
      return config.agentId ? validateRetryPolicy(config.retry) : ['Agent is required'];

    case 'tool': {
      const toolType = config.toolType;
      let errors: string[];
      if (!toolType) {
        errors = ['Tool type is required'];
      } else if (toolType === 'http_get') {
        errors = config.url ? [] : ['URL is required for HTTP GET'];
      } else if (toolType === 'json_transform') {
        errors = isPlainObject(config.mapping) && Object.keys(config.mapping).length > 0
          ? []
          : ['JSON Transform needs a mapping object'];
      } else {
        errors = [`Unsupported tool type: ${String(toolType)}`];
      }
      return [...errors, ...validateRetryPolicy(config.retry)];
    }

    case 'condition': {
      const errors: string[] = [];
      if (typeof config.path !== 'string' || !config.path.trim()) {
        errors.push('Condition path is required');
      }
      const operator = config.operator;
      if (typeof operator !== 'string' || !CONDITION_OPERATORS.includes(operator as ConditionOperator)) {
        errors.push('Condition operator is required');
      } else if (operator !== 'exists' && (config.value === undefined || config.value === null)) {
        errors.push('Condition value is required');
      }
      return errors;
    }

    case 'approval': {
      if (typeof config.instructions !== 'string' || !config.instructions.trim()) {
        return ['Approval instructions are required'];
      }
      if (config.instructions.length > 2000) {
        return ['Approval instructions must be at most 2000 characters'];
      }
      if (config.payloadTemplate !== undefined
        && config.payloadTemplate !== null
        && !isPlainObject(config.payloadTemplate)) {
        return ['Approval context template must be a JSON object'];
      }
      return [];
    }

    case 'output':
      return config.outputTemplate === undefined || config.outputTemplate === null
        ? ['Output template is required']
        : [];
  }
}
