/** Visual workflow builder using React Flow */

import { useState, useEffect, useCallback, useMemo, memo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ReactFlow,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  Node,
  Edge,
  NodeTypes,
  EdgeTypes,
  Handle,
  Position,
  MarkerType,
  MiniMap,
  Controls,
  Background,
  NodeProps,
  EdgeProps,
  getBezierPath,
  EdgeLabelRenderer,
} from '@xyflow/react';
import { useWorkspace } from '@/features/workspace/WorkspaceContext';
import { api } from '@/lib/api';
import { useAgents } from '@/hooks/useAgents';
import { LoadingButton, LoadingScreen } from '@/components/LoadingScreen';
import {
  CONDITION_OPERATORS,
  RETRY_DEFAULTS,
  isPlainObject,
  parseJsonObject,
  toBackendConfig,
  validateNodeConfig,
} from './nodeConfig';
import { 
  SaveIcon, 
  PlayCircleIcon, 
  XIcon, 
  AlertCircleIcon, 
  CheckCircleIcon, 
  SparklesIcon, 
  DocumentIcon, 
  DatabaseIcon, 
  ServerIcon, 
  CpuIcon, 
  GitBranchIcon,
  ArrowRightIcon,
  ArrowLeftIcon
} from '@/components/icons';

// Node types
type WorkflowNodeType = 'agent' | 'tool' | 'condition' | 'approval' | 'output';

interface WorkflowNodeData {
  label: string;
  type: WorkflowNodeType;
  config: Record<string, unknown>;
  validationErrors?: string[];
  [key: string]: unknown;
}

type WorkflowNode = Node<WorkflowNodeData, WorkflowNodeType>;
type WorkflowEdge = Edge<Record<string, unknown>>;

// Custom node components
const AgentNode = memo(function AgentNode({ data, isConnectable }: NodeProps<WorkflowNode>) {
  const errors = data.validationErrors ?? [];
  const config = data.config as Record<string, unknown>;
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} id="input" />
      <div className={`workflow-node agent-node ${errors.length > 0 ? 'has-errors' : ''}`}>
        <div className="node-header">
          <div className="node-icon">
            <SparklesIcon className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="node-title-area">
            <span className="node-type-badge">Agent</span>
            <span className="node-label">{data.label || 'Agent'}</span>
          </div>
        </div>
        <div className="node-config-preview">
          {Boolean(config.agentId) && (
            <span className="config-item">
              <DocumentIcon className="w-3 h-3" aria-hidden="true" />
              Agent configured
            </span>
          )}
          {Boolean(config.inputTemplate) && (
            <span className="config-item">
              <ArrowRightIcon className="w-3 h-3" aria-hidden="true" />
              Input template set
            </span>
          )}
        </div>
        {errors.length > 0 && (
          <div className="node-errors" role="alert">
            {errors.map((err, i) => (
              <div key={i} className="error-item">
                <AlertCircleIcon className="w-3 h-3" aria-hidden="true" />
                <span>{err}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} id="output" />
    </>
  );
});

const ToolNode = memo(function ToolNode({ data, isConnectable }: NodeProps<WorkflowNode>) {
  const errors = data.validationErrors ?? [];
  const config = data.config as Record<string, unknown>;
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} id="input" />
      <div className={`workflow-node tool-node ${errors.length > 0 ? 'has-errors' : ''}`}>
        <div className="node-header">
          <div className="node-icon tool">
            <CpuIcon className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="node-title-area">
            <span className="node-type-badge tool">Tool</span>
            <span className="node-label">{data.label || 'Tool'}</span>
          </div>
        </div>
        <div className="node-config-preview">
          {Boolean(config.toolType) && (
            <span className="config-item">
              <ServerIcon className="w-3 h-3" aria-hidden="true" />
              {String(config.toolType)}
            </span>
          )}
        </div>
        {errors.length > 0 && (
          <div className="node-errors" role="alert">
            {errors.map((err, i) => (
              <div key={i} className="error-item">
                <AlertCircleIcon className="w-3 h-3" aria-hidden="true" />
                <span>{err}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} id="output" />
    </>
  );
});

const OutputNode = memo(function OutputNode({ data, isConnectable }: NodeProps<WorkflowNode>) {
  const errors = data.validationErrors ?? [];
  const config = data.config as Record<string, unknown>;
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} id="input" />
      <div className={`workflow-node output-node ${errors.length > 0 ? 'has-errors' : ''}`}>
        <div className="node-header">
          <div className="node-icon output">
            <DatabaseIcon className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="node-title-area">
            <span className="node-type-badge output">Output</span>
            <span className="node-label">{data.label || 'Output'}</span>
          </div>
        </div>
        <div className="node-config-preview">
          {Boolean(config.outputTemplate) && (
            <span className="config-item">
              <DocumentIcon className="w-3 h-3" aria-hidden="true" />
              Template configured
            </span>
          )}
        </div>
        {errors.length > 0 && (
          <div className="node-errors" role="alert">
            {errors.map((err, i) => (
              <div key={i} className="error-item">
                <AlertCircleIcon className="w-3 h-3" aria-hidden="true" />
                <span>{err}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
});

const ConditionNode = memo(function ConditionNode({ data, isConnectable }: NodeProps<WorkflowNode>) {
  const errors = data.validationErrors ?? [];
  const config = data.config as Record<string, unknown>;
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} id="input" />
      <div className={`workflow-node condition-node ${errors.length > 0 ? 'has-errors' : ''}`}>
        <div className="node-header">
          <div className="node-icon condition">
            <GitBranchIcon className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="node-title-area">
            <span className="node-type-badge condition">Condition</span>
            <span className="node-label">{data.label || 'Condition'}</span>
          </div>
        </div>
        <div className="node-config-preview">
          {Boolean(config.path) && (
            <span className="config-item">
              <GitBranchIcon className="w-3 h-3" aria-hidden="true" />
              {String(config.path)}
            </span>
          )}
          {Boolean(config.operator) && (
            <span className="config-item">{String(config.operator)}</span>
          )}
        </div>
        {errors.length > 0 && (
          <div className="node-errors" role="alert">
            {errors.map((err, i) => (
              <div key={i} className="error-item">
                <AlertCircleIcon className="w-3 h-3" aria-hidden="true" />
                <span>{err}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} id="output" />
    </>
  );
});

// Custom edge with animation and a condition branch label
const ApprovalNode = memo(function ApprovalNode({ data, isConnectable }: NodeProps<WorkflowNode>) {
  const errors = data.validationErrors ?? [];
  const config = data.config as Record<string, unknown>;
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} id="input" />
      <div className={`workflow-node approval-node ${errors.length > 0 ? 'has-errors' : ''}`}>
        <div className="node-header">
          <div className="node-icon approval">
            <CheckCircleIcon className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="node-title-area">
            <span className="node-type-badge approval">Approval</span>
            <span className="node-label">{data.label || 'Approval'}</span>
          </div>
        </div>
        <div className="node-config-preview">
          {Boolean(config.instructions) && (
            <span className="config-item">
              <CheckCircleIcon className="w-3 h-3" aria-hidden="true" />
              {String(config.instructions).slice(0, 48)}
            </span>
          )}
        </div>
        {errors.length > 0 && (
          <div className="node-errors" role="alert">
            {errors.map((err, i) => (
              <div key={i} className="error-item">
                <AlertCircleIcon className="w-3 h-3" aria-hidden="true" />
                <span>{err}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} id="output" />
    </>
  );
});

// Custom edge with animation and a condition branch label
const AnimatedEdge = memo(function AnimatedEdge({ 
  id, 
  sourceX, 
  sourceY, 
  targetX, 
  targetY, 
  sourcePosition, 
  targetPosition, 
  markerEnd,
  data,
}: EdgeProps) {
  const [path, labelX, labelY] = getBezierPath({
    sourceX, sourceY, sourcePosition,
    targetX, targetY, targetPosition,
  });
  const branch = (data as { condition?: { branch?: string } } | undefined)?.condition?.branch;

  return (
    <>
      <path
        id={id}
        d={path}
        stroke="currentColor"
        strokeWidth={2}
        fill="none"
        markerEnd={markerEnd}
        className="edge-path"
        style={{ stroke: '#94a3b8', strokeDasharray: '8 4', animation: 'dash 1s linear infinite' }}
      />
      {branch && (
        <EdgeLabelRenderer>
          <div
            className="edge-branch-label nodrag nopan"
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            {branch}
          </div>
        </EdgeLabelRenderer>
      )}
      <defs>
        <marker id="arrowhead" markerWidth={10} markerHeight={7} refX={9} refY={3.5} orient="auto">
          <path d="M0,0 L0,7 L9,3.5 Z" fill="#94a3b8" />
        </marker>
      </defs>
    </>
  );
});

// Side panel for node configuration
function NodeConfigPanel({ node, agents, onUpdate, onClose }: {
  node: WorkflowNode | null;
  agents: { id: string; name: string; model: string }[];
  onUpdate: (config: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  const [config, setConfig] = useState<Record<string, unknown>>(
    node ? { ...node.data.config } : {}
  );
  const [errors, setErrors] = useState<string[]>([]);
  const [outputText, setOutputText] = useState('');
  const [mappingText, setMappingText] = useState('');
  const [conditionValueText, setConditionValueText] = useState('');
  const [approvalContextText, setApprovalContextText] = useState('');

  useEffect(() => {
    if (!node) return;
    setConfig({ ...node.data.config });
    setErrors([]);
    if (node.data.type === 'output') {
      setOutputText(JSON.stringify(node.data.config.outputTemplate ?? {}, null, 2));
    }
    if (node.data.type === 'tool') {
      const mapping = node.data.config.mapping;
      setMappingText(mapping && typeof mapping === 'object' ? JSON.stringify(mapping, null, 2) : '');
    }
    if (node.data.type === 'condition') {
      const value = node.data.config.value;
      setConditionValueText(
        value === undefined || value === null
          ? ''
          : typeof value === 'string'
            ? value
            : JSON.stringify(value)
      );
    }
    if (node.data.type === 'approval') {
      const template = node.data.config.payloadTemplate;
      setApprovalContextText(
        template && typeof template === 'object' ? JSON.stringify(template, null, 2) : ''
      );
    }
  }, [node]);

  if (!node) return null;

  const handleSave = () => {
    let nextConfig: Record<string, unknown> = { ...config };
    const label = typeof config.label === 'string' && config.label.trim() ? config.label.trim() : undefined;

    if (node.data.type === 'tool') {
      // Only send the keys the backend understands for the selected tool type.
      nextConfig = { toolType: config.toolType };
      if (label) nextConfig.label = label;
      if (config.toolType === 'http_get') {
        nextConfig.url = config.url;
      } else if (config.toolType === 'json_transform') {
        const parsed = parseJsonObject(mappingText, 'Mapping');
        if (!parsed.ok) {
          setErrors([parsed.error]);
          return;
        }
        nextConfig.mapping = parsed.value;
      }
    }

    if (node.data.type === 'output') {
      const parsed = parseJsonObject(outputText, 'Output template');
      if (!parsed.ok) {
        setErrors([parsed.error]);
        return;
      }
      nextConfig = { ...nextConfig, outputTemplate: parsed.value };
    }

    if (node.data.type === 'condition') {
      const operator = typeof config.operator === 'string' ? config.operator : '';
      nextConfig = {
        path: typeof config.path === 'string' ? config.path.trim() : '',
        operator,
      };
      if (operator !== 'exists') {
        const raw = conditionValueText.trim();
        if (!raw) {
          setErrors(['Condition value is required']);
          return;
        }
        try {
          nextConfig.value = JSON.parse(raw);
        } catch {
          nextConfig.value = conditionValueText;
        }
      }
    }

    if (node.data.type === 'approval') {
      nextConfig = {
        instructions: typeof config.instructions === 'string' ? config.instructions.trim() : '',
      };
      if (label) nextConfig.label = label;
      const rawContext = approvalContextText.trim();
      if (rawContext) {
        const parsed = parseJsonObject(rawContext, 'Context template');
        if (!parsed.ok) {
          setErrors([parsed.error]);
          return;
        }
        nextConfig.payloadTemplate = parsed.value;
      }
    }

    if (node.data.type === 'agent' || node.data.type === 'tool') {
      if (isPlainObject(config.retry)) {
        nextConfig.retry = {
          maxAttempts: Number(config.retry.maxAttempts ?? 1),
          initialDelaySeconds: Number(config.retry.initialDelaySeconds ?? 1),
          backoffMultiplier: Number(config.retry.backoffMultiplier ?? 2),
          maxDelaySeconds: Number(config.retry.maxDelaySeconds ?? 60),
        };
      } else {
        delete nextConfig.retry;
      }
    }

    const errs = validateNodeConfig(node.data.type, nextConfig);
    if (errs.length > 0) {
      setErrors(errs);
      return;
    }
    onUpdate(nextConfig);
    onClose();
  };

  const retryConfig = isPlainObject(config.retry) ? config.retry : null;
  const setRetryField = (field: string, value: number) => {
    if (!retryConfig) return;
    setConfig({ ...config, retry: { ...retryConfig, [field]: value } });
  };

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-labelledby="config-title">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-gray-200 flex items-center justify-between">
          <h2 id="config-title" className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            {node.data.type === 'agent' && <SparklesIcon className="w-5 h-5 text-primary-600" />}
            {node.data.type === 'tool' && <CpuIcon className="w-5 h-5 text-purple-600" />}
            {node.data.type === 'condition' && <GitBranchIcon className="w-5 h-5 text-amber-600" />}
            {node.data.type === 'approval' && <CheckCircleIcon className="w-5 h-5 text-rose-600" />}
            {node.data.type === 'output' && <DatabaseIcon className="w-5 h-5 text-green-600" />}
            Configure {node.data.label || node.data.type}
          </h2>
          <button onClick={onClose} className="btn-ghost p-2" aria-label="Close">
            <XIcon className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 overflow-y-auto flex-1">
          {errors.length > 0 && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
              <ul className="list-disc list-inside space-y-1">
                {errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            </div>
          )}
          
          <div className="space-y-4">
            <div>
              <label htmlFor="node-label" className="label">Label</label>
              <input
                id="node-label"
                type="text"
                value={(config.label as string) ?? node.data.label}
                onChange={(e) => setConfig({ ...config, label: e.target.value })}
                className="input"
                maxLength={160}
              />
            </div>

            {node.data.type === 'agent' && (
              <>
                <div>
                  <label htmlFor="agent-select" className="label">Agent <span className="text-red-500">*</span></label>
                  <select
                    id="agent-select"
                    value={(config.agentId as string) || ''}
                    onChange={(e) => setConfig({ ...config, agentId: e.target.value || undefined })}
                    className="input"
                    required
                  >
                    <option value="">Select an agent…</option>
                    {agents.map(a => (
                      <option key={a.id} value={a.id}>{a.name} ({a.model})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="input-template" className="label">Input template</label>
                  <textarea
                    id="input-template"
                    value={(config.inputTemplate as string) || ''}
                    onChange={(e) => setConfig({ ...config, inputTemplate: e.target.value })}
                    className="input min-h-[80px] font-mono text-sm"
                    placeholder={'e.g., {{input.topic}} or {{previous.output}}'}
                    rows={3}
                  />
                  <p className="mt-1 text-xs text-gray-500">{'Use {{input.field}}, {{previous.output}}, or {{nodeKey.output}'}</p>
                </div>
              </>
            )}

            {node.data.type === 'tool' && (
              <>
                <div>
                  <label htmlFor="tool-type" className="label">Tool type <span className="text-red-500">*</span></label>
                  <select
                    id="tool-type"
                    value={(config.toolType as string) || ''}
                    onChange={(e) => setConfig({ ...config, toolType: e.target.value || undefined })}
                    className="input"
                    required
                  >
                    <option value="">Select a tool…</option>
                    <option value="http_get">HTTP GET</option>
                    <option value="json_transform">JSON Transform</option>
                  </select>
                </div>
                {config.toolType === 'http_get' && (
                  <div>
                    <label htmlFor="http-url" className="label">URL <span className="text-red-500">*</span></label>
                    <input
                      id="http-url"
                      type="url"
                      value={(config.url as string) || ''}
                      onChange={(e) => setConfig({ ...config, url: e.target.value })}
                      className="input"
                      placeholder="https://api.example.com/data"
                      required
                    />
                    <p className="mt-1 text-xs text-gray-500">HTTPS only. Loopback/private/metadata addresses blocked.</p>
                  </div>
                )}
                {config.toolType === 'json_transform' && (
                  <div>
                    <label htmlFor="json-mapping" className="label">Mapping (JSON object) <span className="text-red-500">*</span></label>
                    <textarea
                      id="json-mapping"
                      value={mappingText}
                      onChange={(e) => setMappingText(e.target.value)}
                      className="input min-h-[80px] font-mono text-sm"
                      placeholder='{"summary": "data.summary"}'
                      rows={4}
                    />
                    <p className="mt-1 text-xs text-gray-500">
                      {'Maps each output field to a dot path in the node input, e.g. {"summary": "data.summary"}.'}
                    </p>
                  </div>
                )}
              </>
            )}

            {(node.data.type === 'agent' || node.data.type === 'tool') && (
              <div className="border-t border-gray-200 pt-4">
                <label className="flex items-center gap-2 text-sm font-medium text-gray-900">
                  <input
                    type="checkbox"
                    checked={retryConfig !== null}
                    onChange={(e) => setConfig({
                      ...config,
                      retry: e.target.checked ? { ...RETRY_DEFAULTS } : undefined,
                    })}
                    className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                  Retry transient failures automatically
                </label>
                {retryConfig && (
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="retry-attempts" className="label">Max attempts</label>
                      <input
                        id="retry-attempts"
                        type="number"
                        min={1}
                        max={10}
                        value={Number(retryConfig.maxAttempts ?? RETRY_DEFAULTS.maxAttempts)}
                        onChange={(e) => setRetryField('maxAttempts', Number(e.target.value))}
                        className="input"
                      />
                    </div>
                    <div>
                      <label htmlFor="retry-initial" className="label">Initial delay (s)</label>
                      <input
                        id="retry-initial"
                        type="number"
                        min={0}
                        max={3600}
                        value={Number(retryConfig.initialDelaySeconds ?? RETRY_DEFAULTS.initialDelaySeconds)}
                        onChange={(e) => setRetryField('initialDelaySeconds', Number(e.target.value))}
                        className="input"
                      />
                    </div>
                    <div>
                      <label htmlFor="retry-multiplier" className="label">Backoff multiplier</label>
                      <input
                        id="retry-multiplier"
                        type="number"
                        min={1}
                        max={10}
                        step={0.1}
                        value={Number(retryConfig.backoffMultiplier ?? RETRY_DEFAULTS.backoffMultiplier)}
                        onChange={(e) => setRetryField('backoffMultiplier', Number(e.target.value))}
                        className="input"
                      />
                    </div>
                    <div>
                      <label htmlFor="retry-max" className="label">Max delay (s)</label>
                      <input
                        id="retry-max"
                        type="number"
                        min={0}
                        max={86400}
                        value={Number(retryConfig.maxDelaySeconds ?? RETRY_DEFAULTS.maxDelaySeconds)}
                        onChange={(e) => setRetryField('maxDelaySeconds', Number(e.target.value))}
                        className="input"
                      />
                    </div>
                  </div>
                )}
                <p className="mt-2 text-xs text-gray-500">
                  Only timeouts, rate limits and temporary provider outages are retried. Unknown
                  external outcomes always require an operator.
                </p>
              </div>
            )}

            {node.data.type === 'condition' && (
              <>
                <div>
                  <label htmlFor="condition-path" className="label">Path <span className="text-red-500">*</span></label>
                  <input
                    id="condition-path"
                    type="text"
                    value={(config.path as string) || ''}
                    onChange={(e) => setConfig({ ...config, path: e.target.value })}
                    className="input font-mono text-sm"
                    placeholder="previous.output"
                    required
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    Dot path into the node input: <code>previous.output</code>, <code>input.topic</code>,{' '}
                    <code>nodes.agent.output</code>.
                  </p>
                </div>
                <div>
                  <label htmlFor="condition-operator" className="label">Operator <span className="text-red-500">*</span></label>
                  <select
                    id="condition-operator"
                    value={(config.operator as string) || 'equals'}
                    onChange={(e) => setConfig({ ...config, operator: e.target.value })}
                    className="input"
                    required
                  >
                    {CONDITION_OPERATORS.map((operator) => (
                      <option key={operator} value={operator}>{operator}</option>
                    ))}
                  </select>
                </div>
                {config.operator !== 'exists' && (
                  <div>
                    <label htmlFor="condition-value" className="label">Value <span className="text-red-500">*</span></label>
                    <input
                      id="condition-value"
                      type="text"
                      value={conditionValueText}
                      onChange={(e) => setConditionValueText(e.target.value)}
                      className="input font-mono text-sm"
                      placeholder={'"approved" or 3 or true'}
                      required
                    />
                    <p className="mt-1 text-xs text-gray-500">
                      JSON scalar. Text without quotes is treated as a string.
                    </p>
                  </div>
                )}
                <p className="text-xs text-gray-500">
                  Connect the source handle twice: the first edge is the <strong>true</strong> branch,
                  the second is <strong>false</strong>. Only the matching branch runs.
                </p>
              </>
            )}

            {node.data.type === 'approval' && (
              <>
                <div>
                  <label htmlFor="approval-instructions" className="label">
                    Instructions <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="approval-instructions"
                    value={(config.instructions as string) || ''}
                    onChange={(e) => setConfig({ ...config, instructions: e.target.value })}
                    className="input min-h-[80px]"
                    maxLength={2000}
                    placeholder="Review the generated summary and approve the release."
                    required
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    Shown to the approver. The execution pauses here until a workspace member decides.
                  </p>
                </div>
                <div>
                  <label htmlFor="approval-context" className="label">Context template (optional)</label>
                  <textarea
                    id="approval-context"
                    value={approvalContextText}
                    onChange={(e) => setApprovalContextText(e.target.value)}
                    className="input min-h-[100px] font-mono text-sm"
                    placeholder={'{"summary": "{{agent.output}}", "topic": "{{input.topic}}"}'}
                    rows={5}
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    JSON rendered from the node input and shown with the approval request.
                  </p>
                </div>
              </>
            )}

            {node.data.type === 'output' && (
              <div>
                <label htmlFor="output-template" className="label">Output template <span className="text-red-500">*</span></label>
                <textarea
                  id="output-template"
                  value={outputText}
                  onChange={(e) => {
                    setOutputText(e.target.value);
                    try {
                      setConfig({ ...config, outputTemplate: JSON.parse(e.target.value) });
                    } catch {
                      // Keep typing; the template is validated when saved.
                    }
                  }}
                  className="input min-h-[120px] font-mono text-sm"
                  placeholder={'{"answer": "{{agent.output}}", "timestamp": "{{input.timestamp}}"}'}
                  rows={6}
                />
                <p className="mt-1 text-xs text-gray-500">{'JSON template. Use {{input.field}}, {{nodeKey.output}}, or {{nodeKey.output.field}'}</p>
              </div>
            )}
          </div>
        </div>
        <div className="p-4 border-t border-gray-200 flex justify-end gap-3">
          <button onClick={onClose} className="btn-secondary">Cancel</button>
          <LoadingButton onClick={handleSave}>
            <SaveIcon className="w-4 h-4 mr-2" />
            Save
          </LoadingButton>
        </div>
      </div>
    </div>
  );
}

// Style injection — runs once when this module loads.
function injectStudioStyles() {
  if (typeof document === 'undefined' || document.getElementById('workflow-studio-styles')) {
    return;
  }
  const style = document.createElement('style');
  style.id = 'workflow-studio-styles';
  style.textContent = `
      @keyframes dash {
        to { stroke-dashoffset: -12; }
      }
      @keyframes slide-up {
        from { opacity: 0; transform: translateY(10px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .animate-slide-up { animation: slide-up 0.3s ease-out; }
      .workflow-node {
        min-width: 200px;
        max-width: 280px;
        background: white;
        border-radius: 12px;
        box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1);
        border: 2px solid #e2e8f0;
        overflow: hidden;
        transition: all 0.2s ease;
      }
      .workflow-node:hover { border-color: #94a3b8; box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1); }
      .workflow-node.selected { border-color: #0ea5e9; box-shadow: 0 0 0 3px #bae6fd; }
      .workflow-node.has-errors { border-color: #fca5a5; }
      .workflow-node.agent-node { border-top: 4px solid #0ea5e9; }
      .workflow-node.tool-node { border-top: 4px solid #a855f7; }
      .workflow-node.condition-node { border-top: 4px solid #f59e0b; }
      .workflow-node.approval-node { border-top: 4px solid #e11d48; }
      .workflow-node.output-node { border-top: 4px solid #22c55e; }
      .node-header { display: flex; align-items: center; gap: 10px; padding: 12px 14px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; }
      .node-icon { width: 32px; height: 32px; border-radius: 8px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .agent-node .node-icon { background: #eff6ff; color: #0ea5e9; }
      .tool-node .node-icon { background: #f5f3ff; color: #a855f7; }
      .condition-node .node-icon { background: #fffbeb; color: #d97706; }
      .approval-node .node-icon { background: #fff1f2; color: #e11d48; }
      .output-node .node-icon { background: #f0fdf4; color: #22c55e; }
      .node-title-area { display: flex; flex-direction: column; min-width: 0; }
      .node-type-badge { font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; padding: 2px 6px; border-radius: 4px; width: fit-content; }
      .agent-node .node-type-badge { background: #dbeafe; color: #1e40af; }
      .tool-node .node-type-badge { background: #ede9fe; color: #6b21a8; }
      .condition-node .node-type-badge { background: #fef3c7; color: #92400e; }
      .approval-node .node-type-badge { background: #ffe4e6; color: #9f1239; }
      .output-node .node-type-badge { background: #dcfce7; color: #166534; }
      .edge-branch-label {
        font-size: 11px;
        font-weight: 600;
        color: #92400e;
        background: #fef3c7;
        border: 1px solid #fcd34d;
        border-radius: 9999px;
        padding: 1px 8px;
        pointer-events: none;
      }
      .node-label { font-weight: 500; color: #1e293b; truncate; font-size: 14px; }
      .node-config-preview { padding: 10px 14px; display: flex; flex-wrap: wrap; gap: 8px; }
      .config-item { font-size: 11px; color: #64748b; display: flex; align-items: center; gap: 4px; background: #f1f5f9; padding: 4px 8px; border-radius: 4px; }
      .node-errors { padding: 8px 14px; background: #fef2f2; border-top: 1px solid #fecaca; }
      .error-item { display: flex; align-items: center; gap: 6px; font-size: 11px; color: #991b1b; margin-bottom: 4px; }
      .error-item:last-child { margin-bottom: 0; }
      .react-flow__handle { width: 12px !important; height: 12px !important; background: #0ea5e9 !important; border: 2px solid white !important; }
      .react-flow__handle.connecting { background: #f59e0b !important; }
      .react-flow__handle.valid { background: #22c55e !important; }
      .react-flow__edge-path { stroke-width: 2 !important; }
      .react-flow__edge.selected .react-flow__edge-path { stroke: #0ea5e9 !important; }
    `;
  document.head.appendChild(style);
}

injectStudioStyles();

export function WorkflowStudioPage() {
  const { currentWorkspace } = useWorkspace();
  const { workflowId } = useParams<{ workflowId: string }>();
  const navigate = useNavigate();
  const isEditing = !!workflowId;
  const { agents } = useAgents(currentWorkspace?.id);

  const [nodes, setNodes, onNodesChange] = useNodesState<WorkflowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<WorkflowEdge>([]);
  const [selectedNode, setSelectedNode] = useState<WorkflowNode | null>(null);
  const [_providers, setProviders] = useState<{ id: string; displayName: string; provider: string }[]>([]);
  const [isLoading, setIsLoading] = useState(isEditing);
  const [isSaving, setIsSaving] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string[]>>({});
  const [showConfigPanel, setShowConfigPanel] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Load providers
  useEffect(() => {
    if (currentWorkspace) {
      api.providers.list(currentWorkspace.id).then(setProviders).catch(console.error);
    }
  }, [currentWorkspace]);

  // Load workflow for editing
  const loadWorkflow = useCallback(async () => {
    if (!currentWorkspace || !workflowId) return;
    try {
      const workflow = await api.workflows.get(currentWorkspace.id, workflowId);
      if (!workflow.latestVersion) {
        setNodes([]);
        setEdges([]);
        return;
      }
      const version = await api.workflows.getVersion(
        currentWorkspace.id,
        workflowId,
        workflow.latestVersion
      );
      const loadedNodes: WorkflowNode[] = version.nodes.map((n) => ({
        id: n.key,
        type: n.type as WorkflowNodeType,
        position: { x: n.positionX, y: n.positionY },
        data: {
          label: n.label || n.key,
          type: n.type as WorkflowNodeType,
          config: n.config || {},
        },
      }));
      const loadedEdges: WorkflowEdge[] = version.edges.map(e => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'animated' as const,
        markerEnd: { type: MarkerType.ArrowClosed },
        data: e.condition ? { condition: e.condition } : {},
      }));
      setNodes(loadedNodes);
      setEdges(loadedEdges);
    } catch (err) {
      console.error('Failed to load workflow:', err);
      setToast({ message: 'Failed to load workflow', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  }, [currentWorkspace, workflowId, setNodes, setEdges]);

  useEffect(() => {
    if (isEditing && currentWorkspace && workflowId) {
      loadWorkflow();
    } else if (!isEditing) {
      // Add a starter agent node for new workflows
      const starterNode: WorkflowNode = {
        id: 'agent-1',
        type: 'agent',
        position: { x: 100, y: 100 },
        data: {
          label: 'Agent',
          type: 'agent',
          config: {},
        },
      };
      setNodes([starterNode]);
      setIsLoading(false);
    }
  }, [isEditing, currentWorkspace, workflowId, setNodes, loadWorkflow]);

  const onConnect = useCallback((connection: Connection) => {
    // Prevent self-connections
    if (connection.source === connection.target) return;
    const sourceNode = nodes.find(n => n.id === connection.source);
    if (!sourceNode) return;
    const existingOutgoing = edges.filter(e => e.source === connection.source);

    if (sourceNode.data.type === 'condition') {
      // A condition has at most one true and one false branch.
      if (existingOutgoing.length >= 2) return;
      const used = new Set(
        existingOutgoing
          .map(e => (e.data?.condition as { branch?: string } | undefined)?.branch)
          .filter(Boolean)
      );
      const branch = used.has('true') ? 'false' : 'true';
      setEdges(eds => addEdge({
        ...connection,
        type: 'animated',
        markerEnd: { type: MarkerType.ArrowClosed },
        data: { condition: { branch } },
      }, eds));
      return;
    }

    // Every other node has at most one outgoing edge.
    if (existingOutgoing.length > 0) return;
    setEdges(eds => addEdge({
      ...connection,
      type: 'animated',
      markerEnd: { type: MarkerType.ArrowClosed },
      data: {},
    }, eds));
  }, [edges, nodes, setEdges]);

  const isValidConnection = useCallback((connection: Connection | WorkflowEdge) => {
    if (connection.source === connection.target) return false;
    const sourceNode = nodes.find(n => n.id === connection.source);
    const targetNode = nodes.find(n => n.id === connection.target);
    // Any two distinct nodes can be chained; the sequential fan-in/fan-out
    // rules are enforced in onConnect and by the backend graph validator.
    return Boolean(sourceNode && targetNode);
  }, [nodes]);

  const addNode = (type: WorkflowNodeType) => {
    const newNode: WorkflowNode = {
      id: `${type}-${Date.now()}`,
      type,
      position: { x: 100 + nodes.length * 250, y: 100 },
      data: {
        label: type.charAt(0).toUpperCase() + type.slice(1),
        type,
        config: {},
      },
    };
    setNodes(nds => [...nds, newNode]);
  };

  const openConfig = (node: WorkflowNode) => {
    setSelectedNode(node);
    setShowConfigPanel(true);
  };

  const closeConfig = () => {
    setShowConfigPanel(false);
    setSelectedNode(null);
  };

  const handleConfigSave = (config: Record<string, unknown>) => {
    if (!selectedNode) return;
    const label = typeof config.label === 'string' && config.label.trim()
      ? config.label.trim()
      : selectedNode.data.label;
    const persistedConfig = toBackendConfig(config);
    setNodes(nds => nds.map(n => 
      n.id === selectedNode.id ? { ...n, data: { ...n.data, label, config: persistedConfig } } : n
    ));
    closeConfig();
  };

  const validateWorkflow = (): boolean => {
    const errs: Record<string, string[]> = {};
    
    // Check for at least one node
    if (nodes.length === 0) {
      setToast({ message: 'Workflow must have at least one node', type: 'error' });
      return false;
    }

    // Find start nodes (no incoming edges)
    const startNodes = nodes.filter(n => !edges.some(e => e.target === n.id));
    if (startNodes.length !== 1) {
      errs['graph'] = ['Workflow must have exactly one start node'];
    }

    // Validate each node
    nodes.forEach(node => {
      const nodeErrs = validateNodeConfig(node.data.type, node.data.config);
      if (nodeErrs.length > 0) errs[node.id] = nodeErrs;
    });

    // Condition nodes must have labelled, unique branches.
    nodes.filter(node => node.data.type === 'condition').forEach(node => {
      const outgoing = edges.filter(e => e.source === node.id);
      const branches = outgoing
        .map(e => (e.data?.condition as { branch?: string } | undefined)?.branch)
        .filter(Boolean);
      const problems = errs[node.id] ? [...errs[node.id]] : [];
      if (outgoing.length === 0) {
        problems.push('Connect at least one condition branch');
      }
      if (outgoing.length > 2) {
        problems.push('A condition allows at most two branches');
      }
      if (new Set(branches).size !== branches.length) {
        problems.push('Each branch label must be used once');
      }
      if (problems.length > 0) errs[node.id] = problems;
    });

    // Check for cycles and connectivity (simple check)
    const visited = new Set<string>();
    const visiting = new Set<string>();
    const hasCycle = (nodeId: string): boolean => {
      if (visiting.has(nodeId)) return true;
      if (visited.has(nodeId)) return false;
      visiting.add(nodeId);
      const outgoing = edges.filter(e => e.source === nodeId);
      for (const edge of outgoing) {
        if (hasCycle(edge.target)) return true;
      }
      visiting.delete(nodeId);
      visited.add(nodeId);
      return false;
    };

    for (const node of nodes) {
      if (hasCycle(node.id)) {
        errs['graph'] = [...(errs['graph'] || []), 'Workflow contains a cycle'];
        break;
      }
    }

    // Update node validation errors
    setNodes(nds => nds.map(n => ({
      ...n,
      data: {
        ...n.data,
        validationErrors: errs[n.id] || [],
      },
    })));

    setValidationErrors(errs);
    
    if (Object.keys(errs).length > 0) {
      setToast({ message: 'Please fix validation errors before saving', type: 'error' });
      return false;
    }
    return true;
  };

  const saveWorkflow = async (publish = false) => {
    if (!currentWorkspace) return;
    if (!validateWorkflow()) return;

    setIsSaving(true);
    try {
      const nodeInputs = nodes.map(n => ({
        key: n.id,
        type: n.data.type,
        label: n.data.label,
        positionX: n.position.x,
        positionY: n.position.y,
        config: toBackendConfig(n.data.config),
      }));
      const edgeInputs = edges.map(e => ({
        source: e.source,
        target: e.target,
        condition: (e.data?.condition as Record<string, unknown> | undefined),
      }));

      if (isEditing && workflowId) {
        await api.workflows.createVersion(currentWorkspace.id, workflowId, {
          publish,
          nodes: nodeInputs,
          edges: edgeInputs,
        });
      } else {
        const workflow = await api.workflows.create(currentWorkspace.id, {
          name: 'Untitled Workflow',
          description: '',
        });
        await api.workflows.createVersion(currentWorkspace.id, workflow.id, {
          publish,
          nodes: nodeInputs,
          edges: edgeInputs,
        });
        navigate(`/workflows/${workflow.id}`);
        return;
      }
      setToast({ message: publish ? 'Workflow published!' : 'Workflow saved!', type: 'success' });
    } catch (err) {
      setToast({ message: err instanceof Error ? err.message : 'Failed to save workflow', type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  const nodeTypes = useMemo<NodeTypes>(() => ({
    agent: AgentNode,
    tool: ToolNode,
    condition: ConditionNode,
    approval: ApprovalNode,
    output: OutputNode,
  }), []);

  const edgeTypes = useMemo<EdgeTypes>(() => ({
    animated: AnimatedEdge,
  }), []);

  if (isLoading) return <LoadingScreen />;

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col">
      {/* Toolbar */}
      <div className="flex items-center justify-between p-4 bg-white border-b border-gray-200 sticky top-16 z-10">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/workflows')} className="btn-ghost p-2" aria-label="Back to workflows">
            <ArrowLeftIcon className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-semibold text-gray-900">{isEditing ? 'Edit Workflow' : 'New Workflow'}</h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-gray-50 rounded-lg p-1 border border-gray-200">
            <button onClick={() => addNode('agent')} className="btn-ghost p-2 rounded-md hover:bg-primary-50 hover:text-primary-700" aria-label="Add Agent node" title="Add Agent">
              <SparklesIcon className="w-4 h-4" />
            </button>
            <button onClick={() => addNode('tool')} className="btn-ghost p-2 rounded-md hover:bg-purple-50 hover:text-purple-700" aria-label="Add Tool node" title="Add Tool">
              <CpuIcon className="w-4 h-4" />
            </button>
            <button onClick={() => addNode('condition')} className="btn-ghost p-2 rounded-md hover:bg-amber-50 hover:text-amber-700" aria-label="Add Condition node" title="Add Condition">
              <GitBranchIcon className="w-4 h-4" />
            </button>
            <button onClick={() => addNode('approval')} className="btn-ghost p-2 rounded-md hover:bg-rose-50 hover:text-rose-700" aria-label="Add Approval node" title="Add Approval">
              <CheckCircleIcon className="w-4 h-4" />
            </button>
            <button onClick={() => addNode('output')} className="btn-ghost p-2 rounded-md hover:bg-green-50 hover:text-green-700" aria-label="Add Output node" title="Add Output">
              <DatabaseIcon className="w-4 h-4" />
            </button>
          </div>
          <LoadingButton onClick={() => saveWorkflow(false)} loading={isSaving} className="btn-secondary" type="button">
            <SaveIcon className="w-4 h-4 mr-2" />
            Save
          </LoadingButton>
          <LoadingButton onClick={() => saveWorkflow(true)} loading={isSaving} className="btn-primary" type="button">
            <PlayCircleIcon className="w-4 h-4 mr-2" />
            {isEditing ? 'Publish' : 'Save & Publish'}
          </LoadingButton>
        </div>
      </div>

      {/* Canvas */}
      <div className="flex-1 relative overflow-hidden">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={(_event, node) => {
            if (node) {
              openConfig(node);
            } else {
              closeConfig();
            }
          }}
          onPaneClick={closeConfig}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          isValidConnection={isValidConnection}
          fitView
          defaultViewport={{ x: 0, y: 0, zoom: 1 }}
          minZoom={0.1}
          maxZoom={2}
          nodesDraggable={true}
          nodesConnectable={true}
          elementsSelectable={true}
          panOnDrag={true}
          zoomOnScroll={true}
          attributionPosition="bottom-left"
        >
          <Background gap={16} size={1} color="#e2e8f0" />
          <MiniMap
            nodeColor={(node) => {
              switch (node.data?.type) {
                case 'agent': return '#0ea5e9';
                case 'tool': return '#a855f7';
                case 'condition': return '#f59e0b';
                case 'approval': return '#e11d48';
                case 'output': return '#22c55e';
                default: return '#64748b';
              }
            }}
            maskColor="rgba(255,255,255,0.8)"
          />
          <Controls />
        </ReactFlow>

        {/* Validation error banner */}
        {Object.keys(validationErrors).length > 0 && (
          <div className="absolute bottom-4 left-4 right-4 max-w-md mx-auto z-20">
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 shadow-lg">
              <div className="flex items-center gap-2 text-red-800">
                <AlertCircleIcon className="w-5 h-5 flex-shrink-0" />
                <span className="text-sm font-medium">Validation errors</span>
              </div>
              <ul className="mt-2 text-xs text-red-700 space-y-1">
                {Object.entries(validationErrors).flatMap(([key, errs]) =>
                  errs.map((err, i) => (
                    <li key={`${key}-${i}`} className="flex items-center gap-1">
                      {key !== 'graph' && <span className="font-mono text-gray-500">{key.slice(0,8)}…:</span>}
                      {err}
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>
        )}

        {/* Empty state hint */}
        {nodes.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="text-center text-gray-400 p-8">
              <SparklesIcon className="w-16 h-16 mx-auto mb-4 opacity-50" />
              <p className="text-lg">Add nodes from the toolbar to start building</p>
            </div>
          </div>
        )}
      </div>

      {/* Config Panel */}
      {showConfigPanel && (
        <NodeConfigPanel
          node={selectedNode}
          agents={agents}
          onUpdate={handleConfigSave}
          onClose={closeConfig}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50" role="alert" aria-live="polite">
          <div className={`px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 min-w-[280px] animate-slide-up ${
            toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
          }`}>
            {toast.type === 'success' ? <CheckCircleIcon className="w-5 h-5" /> : <AlertCircleIcon className="w-5 h-5" />}
            <span className="text-sm">{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}