import { describe, expect, it } from 'vitest';
import {
  parseJsonObject,
  toBackendConfig,
  validateNodeConfig,
} from './nodeConfig';

/**
 * TC-013 / docs/ARCHITECTURE.md §8: a JSON Transform node is configured with a
 * `mapping` object, not a jq expression. The builder previously sent
 * `jqTemplate`, which the backend ignores, so the node silently passed its
 * input through unchanged.
 */
describe('validateNodeConfig', () => {
  it('accepts a json_transform mapping object', () => {
    expect(
      validateNodeConfig('tool', { toolType: 'json_transform', mapping: { summary: 'data.summary' } })
    ).toEqual([]);
  });

  it('rejects a json_transform node that only has a jqTemplate', () => {
    expect(
      validateNodeConfig('tool', { toolType: 'json_transform', jqTemplate: '{result: .data}' })
    ).toEqual(['JSON Transform needs a mapping object']);
  });

  it('rejects an empty or non-object mapping', () => {
    expect(validateNodeConfig('tool', { toolType: 'json_transform', mapping: {} })).toHaveLength(1);
    expect(validateNodeConfig('tool', { toolType: 'json_transform', mapping: [] })).toHaveLength(1);
  });

  it('requires a URL for http_get and an agent for agent nodes', () => {
    expect(validateNodeConfig('tool', { toolType: 'http_get' })).toEqual([
      'URL is required for HTTP GET',
    ]);
    expect(validateNodeConfig('agent', {})).toEqual(['Agent is required']);
    expect(validateNodeConfig('agent', { agentId: 'a1' })).toEqual([]);
  });

  it('requires approval instructions and an object context template', () => {
    expect(validateNodeConfig('approval', {})).toEqual(['Approval instructions are required']);
    expect(validateNodeConfig('approval', { instructions: '   ' })).toEqual([
      'Approval instructions are required',
    ]);
    expect(validateNodeConfig('approval', { instructions: 'Approve the release' })).toEqual([]);
    expect(
      validateNodeConfig('approval', {
        instructions: 'Approve the release',
        payloadTemplate: { summary: '{{agent.output}}' },
      })
    ).toEqual([]);
    expect(
      validateNodeConfig('approval', { instructions: 'Approve', payloadTemplate: 'nope' })
    ).toEqual(['Approval context template must be a JSON object']);
    expect(
      validateNodeConfig('approval', { instructions: 'x'.repeat(2001) })
    ).toEqual(['Approval instructions must be at most 2000 characters']);
  });

  it('validates an optional retry policy on agent and tool nodes', () => {
    expect(validateNodeConfig('agent', { agentId: 'a', retry: { maxAttempts: 3 } })).toEqual([]);
    expect(
      validateNodeConfig('agent', { agentId: 'a', retry: { maxAttempts: 0 } })
    ).toEqual(['Retry attempts must be a whole number between 1 and 10']);
    expect(
      validateNodeConfig('agent', { agentId: 'a', retry: { maxAttempts: 11 } })
    ).toEqual(['Retry attempts must be a whole number between 1 and 10']);
    expect(
      validateNodeConfig('tool', {
        toolType: 'http_get',
        url: 'https://example.com',
        retry: { initialDelaySeconds: -1 },
      })
    ).toEqual(['Retry initial delay must be between 0 and 3600 seconds']);
    expect(
      validateNodeConfig('tool', {
        toolType: 'http_get',
        url: 'https://example.com',
        retry: { backoffMultiplier: 0.5, maxDelaySeconds: 90000 },
      })
    ).toEqual([
      'Retry backoff multiplier must be between 1 and 10',
      'Retry max delay must be between 0 and 86400 seconds',
    ]);
    expect(
      validateNodeConfig('tool', { toolType: 'http_get', url: 'https://example.com', retry: 'fast' })
    ).toEqual(['Retry policy must be a JSON object']);
  });

  it('requires an output template', () => {
    expect(validateNodeConfig('output', {})).toEqual(['Output template is required']);
    expect(validateNodeConfig('output', { outputTemplate: { answer: '{{agent.output}}' } })).toEqual([]);
  });

  it('requires a condition path and a known operator', () => {
    expect(validateNodeConfig('condition', {})).toEqual([
      'Condition path is required',
      'Condition operator is required',
    ]);
    expect(
      validateNodeConfig('condition', { path: 'previous.output', operator: 'equals' })
    ).toEqual(['Condition value is required']);
    expect(
      validateNodeConfig('condition', { path: 'previous.output', operator: 'exists' })
    ).toEqual([]);
    expect(
      validateNodeConfig('condition', { path: 'previous.output', operator: 'matches', value: 'x' })
    ).toEqual(['Condition operator is required']);
    expect(
      validateNodeConfig('condition', { path: 'input.topic', operator: 'equals', value: 'yes' })
    ).toEqual([]);
  });
});

describe('parseJsonObject', () => {
  it('parses a JSON object', () => {
    expect(parseJsonObject('{"answer": "{{agent.output}}"}', 'Template')).toEqual({
      ok: true,
      value: { answer: '{{agent.output}}' },
    });
  });

  it('rejects invalid JSON and non-objects with an actionable message', () => {
    expect(parseJsonObject('{oops', 'Mapping')).toEqual({
      ok: false,
      error: 'Mapping must be valid JSON',
    });
    expect(parseJsonObject('[1,2]', 'Mapping')).toEqual({
      ok: false,
      error: 'Mapping must be a JSON object',
    });
    expect(parseJsonObject('   ', 'Mapping')).toEqual({
      ok: false,
      error: 'Mapping is required',
    });
  });
});

describe('toBackendConfig', () => {
  it('keeps the label out of the persisted node config', () => {
    expect(
      toBackendConfig({ label: 'Summarise', toolType: 'http_get', url: 'https://example.com' })
    ).toEqual({ toolType: 'http_get', url: 'https://example.com' });
  });
});
