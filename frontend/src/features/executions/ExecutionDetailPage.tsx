/** Execution detail page with node status and logs */

import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useWorkspace } from '@/features/workspace/WorkspaceContext';
import { api } from '@/lib/api';
import { ClockIcon, CheckCircleIcon, AlertCircleIcon, PlayCircleIcon, RefreshIcon, ArrowLeftIcon, ChevronDownIcon, DocumentIcon, XIcon } from '@/components/icons';
import { LoadingScreen, LoadingInline } from '@/components/LoadingScreen';

interface NodeExecution {
  id: string;
  nodeKey: string;
  status: string;
  attemptNumber: number;
  input: Record<string, unknown> | null;
  output: Record<string, unknown> | null;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

interface Approval {
  id: string;
  nodeKey: string;
  status: string;
  requestedPayload: Record<string, unknown> | null;
  decisionPayload: Record<string, unknown> | null;
  requestedAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

interface ExecutionLog {
  id: string;
  nodeExecutionId: string | null;
  level: string;
  eventType: string;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

interface ExecutionDetail {
  id: string;
  workflowId: string;
  workflowVersionId: string;
  versionNumber: number;
  status: string;
  input: Record<string, unknown> | null;
  output: Record<string, unknown> | null;
  errorCode: string | null;
  errorMessage: string | null;
  requestedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  cancelRequestedAt: string | null;
  nextAttemptAt: string | null;
  nodes: NodeExecution[];
  approvals: Approval[];
}

export function ExecutionDetailPage() {
  const { currentWorkspace } = useWorkspace();
  const { executionId } = useParams<{ executionId: string }>();
  const [execution, setExecution] = useState<ExecutionDetail | null>(null);
  const [logs, setLogs] = useState<ExecutionLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [logsLoading, setLogsLoading] = useState(false);
  const [error, setError] = useState('');
  const [retryError, setRetryError] = useState('');
  const [activeTab, setActiveTab] = useState<'overview' | 'nodes' | 'logs'>('overview');
  const [logPage, setLogPage] = useState(0);
  const [logTotalPages, setLogTotalPages] = useState(0);
  const [cancelling, setCancelling] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [decidingApprovalId, setDecidingApprovalId] = useState<string | null>(null);
  const [approvalComment, setApprovalComment] = useState('');
  const [approvalError, setApprovalError] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);

  const loadExecution = useCallback(async () => {
    if (!currentWorkspace || !executionId) return;
    try {
      const data = await api.executions.get(currentWorkspace.id, executionId);
      setExecution(data);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load execution');
    } finally {
      setIsLoading(false);
    }
  }, [currentWorkspace, executionId]);

  const loadLogs = useCallback(async () => {
    if (!currentWorkspace || !executionId) return;
    setLogsLoading(true);
    try {
      const data = await api.executions.logs(currentWorkspace.id, executionId, { page: logPage, size: 100 });
      setLogs(data.items);
      setLogTotalPages(data.totalPages);
    } catch (err) {
      console.error('Failed to load logs:', err);
    } finally {
      setLogsLoading(false);
    }
  }, [currentWorkspace, executionId, logPage]);

  useEffect(() => {
    loadExecution();
  }, [loadExecution]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  // Poll only while the execution can still change, then stop automatically.
  useEffect(() => {
    if (!autoRefresh) return;
    if (!['PENDING', 'RUNNING', 'WAITING_FOR_APPROVAL'].includes(execution?.status ?? '')) return;
    const interval = setInterval(() => {
      loadExecution();
      loadLogs();
    }, 2000);
    return () => clearInterval(interval);
  }, [autoRefresh, execution?.status, loadExecution, loadLogs]);

  const executionStatus = execution?.status;
  useEffect(() => {
    if (executionStatus && ['COMPLETED', 'FAILED', 'CANCELLED', 'OUTCOME_UNKNOWN'].includes(executionStatus)) {
      setAutoRefresh(false);
    }
  }, [executionStatus]);

  const handleCancel = async () => {
    if (!currentWorkspace || !executionId || !execution) return;
    if (!confirm('Cancel this execution? It will stop at the next safe node boundary.')) return;
    
    setCancelling(true);
    try {
      await api.executions.cancel(currentWorkspace.id, executionId);
      loadExecution();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to cancel execution');
    } finally {
      setCancelling(false);
    }
  };

  const handleRetry = async () => {
    if (!currentWorkspace || !executionId) return;
    setRetrying(true);
    setRetryError('');
    try {
      const data = await api.executions.retry(currentWorkspace.id, executionId);
      setExecution(data);
      setAutoRefresh(true);
      loadLogs();
    } catch (err) {
      setRetryError(err instanceof Error ? err.message : 'Failed to retry execution');
    } finally {
      setRetrying(false);
    }
  };

  const handleApprovalDecision = async (approvalId: string, decision: 'APPROVE' | 'REJECT') => {
    if (!currentWorkspace || !executionId) return;
    if (decision === 'REJECT' && !confirm('Reject this approval? The execution will fail.')) return;
    setDecidingApprovalId(approvalId);
    setApprovalError('');
    try {
      await api.executions.decideApproval(currentWorkspace.id, executionId, approvalId, {
        decision,
        comment: approvalComment.trim() || undefined,
      });
      setApprovalComment('');
      await loadExecution();
      setAutoRefresh(true);
      loadLogs();
    } catch (err) {
      setApprovalError(err instanceof Error ? err.message : 'Failed to record the decision');
    } finally {
      setDecidingApprovalId(null);
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleString();
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'COMPLETED': return <CheckCircleIcon className="w-5 h-5 text-green-600" />;
      case 'FAILED': return <AlertCircleIcon className="w-5 h-5 text-red-600" />;
      case 'RUNNING': return <PlayCircleIcon className="w-5 h-5 text-blue-600 animate-pulse" />;
      case 'PENDING': return <ClockIcon className="w-5 h-5 text-yellow-600" />;
      case 'WAITING_FOR_APPROVAL': return <ClockIcon className="w-5 h-5 text-amber-600 animate-pulse" />;
      case 'CANCELLED': return <ClockIcon className="w-5 h-5 text-gray-500" />;
      default: return <ClockIcon className="w-5 h-5 text-gray-500" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'COMPLETED': return 'badge-success';
      case 'FAILED': return 'badge-error';
      case 'RUNNING': return 'badge-info animate-pulse';
      case 'PENDING': return 'badge-warning';
      case 'WAITING_FOR_APPROVAL': return 'badge-warning animate-pulse';
      case 'CANCELLED': return 'badge-gray';
      case 'APPROVED': return 'badge-success';
      case 'REJECTED': return 'badge-error';
      default: return 'badge-gray';
    }
  };

  if (isLoading) return <LoadingScreen />;

  if (!execution) return null;

  const hasUnknownOutcome = execution.errorCode === 'OUTCOME_UNKNOWN'
    || execution.nodes.some((node) => node.status === 'OUTCOME_UNKNOWN');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link to="/executions" className="btn-ghost p-2" aria-label="Back to executions">
            <ArrowLeftIcon className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Execution Details</h1>
            <p className="text-gray-600">Workflow v{execution.versionNumber} • {formatDate(execution.requestedAt)}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
            />
            Auto-refresh
          </label>
          <button onClick={() => { loadExecution(); loadLogs(); }} disabled={isLoading} className="btn-ghost p-2" aria-label="Refresh">
            {isLoading ? <LoadingInline size="sm" /> : <RefreshIcon className="w-5 h-5" />}
          </button>
          {['PENDING', 'RUNNING', 'WAITING_FOR_APPROVAL'].includes(execution.status) && (
            <button onClick={handleCancel} disabled={cancelling} className="btn-secondary">
              <ClockIcon className="w-4 h-4 mr-2" />
              Cancel
            </button>
          )}
          {execution.status === 'FAILED' && !hasUnknownOutcome && (
            <button onClick={handleRetry} disabled={retrying} className="btn-primary">
              {retrying ? <LoadingInline size="sm" /> : <RefreshIcon className="w-4 h-4 mr-2" />}
              Retry
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
          {error}
        </div>
      )}
      {retryError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
          {retryError}
        </div>
      )}
      {execution.status === 'FAILED' && hasUnknownOutcome && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800" role="alert">
          A node's external outcome is unknown, so automatic retry is blocked. Verify the external call
          before retrying this execution.
        </div>
      )}
      {approvalError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
          {approvalError}
        </div>
      )}

      {execution.approvals.filter((approval) => approval.status === 'PENDING').map((approval) => (
        <div key={approval.id} className="card p-6 border-l-4 border-amber-400" role="region" aria-label="Pending approval">
          <div className="flex items-start gap-3">
            <ClockIcon className="w-5 h-5 text-amber-600 mt-0.5" />
            <div className="flex-1 space-y-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Approval required</h2>
                <p className="text-sm text-gray-600">
                  Node <span className="font-mono font-medium">{approval.nodeKey}</span> is waiting for a decision.
                </p>
              </div>
              {(() => {
                const payload = approval.requestedPayload ?? {};
                const instructions = typeof payload.instructions === 'string' ? payload.instructions : '';
                const context = payload.context;
                return (
                  <>
                    {instructions && (
                      <p className="text-sm text-gray-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
                        {instructions}
                      </p>
                    )}
                    {context !== undefined && (
                      <div>
                        <h3 className="text-sm font-medium text-gray-500 mb-1">Context</h3>
                        <pre className="bg-gray-50 border border-gray-200 rounded-lg p-3 max-h-48 overflow-auto text-xs font-mono text-gray-900">
                          {JSON.stringify(context, null, 2)}
                        </pre>
                      </div>
                    )}
                  </>
                );
              })()}
              <div>
                <label htmlFor="approval-comment" className="label">Comment (optional)</label>
                <textarea
                  id="approval-comment"
                  value={approvalComment}
                  onChange={(e) => setApprovalComment(e.target.value)}
                  className="input"
                  rows={2}
                  maxLength={2000}
                  placeholder="Why are you approving or rejecting this step?"
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => handleApprovalDecision(approval.id, 'APPROVE')}
                  disabled={decidingApprovalId !== null}
                  className="btn-primary"
                >
                  {decidingApprovalId === approval.id ? <LoadingInline size="sm" /> : <CheckCircleIcon className="w-4 h-4 mr-2" />}
                  Approve
                </button>
                <button
                  onClick={() => handleApprovalDecision(approval.id, 'REJECT')}
                  disabled={decidingApprovalId !== null}
                  className="btn-secondary text-red-700 border-red-200 hover:bg-red-50"
                >
                  <XIcon className="w-4 h-4 mr-2" />
                  Reject
                </button>
              </div>
            </div>
          </div>
        </div>
      ))}

      {/* Status banner */}
      <div className="card p-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              {getStatusIcon(execution.status)}
              <div>
                <span className={getStatusBadge(execution.status)}>{execution.status}</span>
                {execution.errorCode && (
                  <span className="ml-2 text-sm text-gray-500">({execution.errorCode})</span>
                )}
              </div>
            </div>
            {execution.errorMessage && (
              <div className="ml-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 max-w-md">
                {execution.errorMessage}
              </div>
            )}
          </div>
          <div className="flex items-center gap-4 text-sm text-gray-500">
            <div className="flex items-center gap-1">
              <ClockIcon className="w-4 h-4" />
              <span>Requested: {formatDate(execution.requestedAt)}</span>
            </div>
            {execution.startedAt && (
              <div className="flex items-center gap-1">
                <PlayCircleIcon className="w-4 h-4" />
                <span>Started: {formatDate(execution.startedAt)}</span>
              </div>
            )}
            {execution.completedAt && (
              <div className="flex items-center gap-1">
                <CheckCircleIcon className="w-4 h-4" />
                <span>Completed: {formatDate(execution.completedAt)}</span>
              </div>
            )}
            {execution.status === 'PENDING' && execution.nextAttemptAt && (
              <div className="flex items-center gap-1 text-amber-700">
                <RefreshIcon className="w-4 h-4" />
                <span>Retry scheduled: {formatDate(execution.nextAttemptAt)}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="card overflow-hidden">
        <div className="border-b border-gray-200">
          <nav className="flex gap-4 p-4" aria-label="Execution detail tabs">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-3 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-colors ${
                activeTab === 'overview'
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('nodes')}
              className={`px-3 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-colors ${
                activeTab === 'nodes'
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              Nodes ({execution.nodes.length})
            </button>
            <button
              onClick={() => setActiveTab('logs')}
              className={`px-3 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-colors ${
                activeTab === 'logs'
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              Logs ({logs.length})
            </button>
          </nav>
        </div>

        <div className="p-4">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <h3 className="text-sm font-medium text-gray-500 mb-2">Input</h3>
                  <pre className="bg-gray-50 border border-gray-200 rounded-lg p-4 max-h-64 overflow-auto text-sm font-mono text-gray-900">
                    {JSON.stringify(execution.input, null, 2) || '{}'}
                  </pre>
                </div>
                <div>
                  <h3 className="text-sm font-medium text-gray-500 mb-2">Output</h3>
                  <pre className="bg-gray-50 border border-gray-200 rounded-lg p-4 max-h-64 overflow-auto text-sm font-mono text-gray-900">
                    {JSON.stringify(execution.output, null, 2) || '—'}
                  </pre>
                </div>
              </div>

              {execution.approvals.length > 0 && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500 mb-2">Approvals</h3>
                  <div className="space-y-2">
                    {execution.approvals.map((approval) => (
                      <div key={approval.id} className="border border-gray-200 rounded-lg p-3 text-sm">
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className={getStatusBadge(approval.status)}>{approval.status}</span>
                          <span className="font-mono text-gray-900">{approval.nodeKey}</span>
                          <span className="text-gray-500">Requested {formatDate(approval.requestedAt)}</span>
                          {approval.decidedAt && (
                            <span className="text-gray-500">Decided {formatDate(approval.decidedAt)}</span>
                          )}
                        </div>
                        {approval.decisionPayload && typeof approval.decisionPayload.comment === 'string' && (
                          <p className="mt-2 text-gray-700">{approval.decisionPayload.comment}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'nodes' && (
            <div className="space-y-4">
              {execution.nodes.map((node) => (
                <div key={node.id} className="border border-gray-200 rounded-lg overflow-hidden">
                  <div className="bg-gray-50 px-4 py-3 border-b border-gray-200 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className={getStatusBadge(node.status)}>{node.status}</span>
                      <span className="font-medium text-gray-900">{node.nodeKey}</span>
                      <span className="badge-gray">Attempt {node.attemptNumber}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      {node.startedAt && (
                        <span>Started: {formatDate(node.startedAt)}</span>
                      )}
                      {node.completedAt && (
                        <span>Completed: {formatDate(node.completedAt)}</span>
                      )}
                    </div>
                  </div>
                  <div className="p-4 grid gap-4 md:grid-cols-2">
                    <div>
                      <h4 className="text-sm font-medium text-gray-500 mb-2">Input</h4>
                      <pre className="bg-white border border-gray-200 rounded-lg p-3 max-h-48 overflow-auto text-xs font-mono text-gray-900">
                        {JSON.stringify(node.input, null, 2) || '—'}
                      </pre>
                    </div>
                    <div>
                      <h4 className="text-sm font-medium text-gray-500 mb-2">Output</h4>
                      <pre className="bg-white border border-gray-200 rounded-lg p-3 max-h-48 overflow-auto text-xs font-mono text-gray-900">
                        {JSON.stringify(node.output, null, 2) || '—'}
                      </pre>
                    </div>
                    {node.errorMessage && (
                      <div className="md:col-span-2">
                        <h4 className="text-sm font-medium text-red-600 mb-2">Error</h4>
                        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
                          <p className="font-mono">{node.errorCode}: {node.errorMessage}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-3">
              {logs.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <DocumentIcon className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                  <p>No logs available</p>
                </div>
              ) : (
                <>
                  <div className="space-y-2 max-h-[500px] overflow-y-auto">
                    {logs.map((log) => (
                      <div key={log.id} className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                        <div className="flex items-center gap-3 mb-2">
                          <span className={`badge ${log.level === 'ERROR' ? 'badge-error' : log.level === 'WARN' ? 'badge-warning' : 'badge-info'}`}>
                            {log.level}
                          </span>
                          <span className="text-sm font-medium text-gray-700">{log.eventType}</span>
                          <span className="text-xs text-gray-500 ml-auto">{new Date(log.createdAt).toLocaleTimeString()}</span>
                        </div>
                        <p className="text-sm text-gray-900">{log.message}</p>
                        {Object.keys(log.metadata).length > 0 && (
                          <details className="mt-2">
                            <summary className="text-xs text-gray-500 cursor-pointer">Metadata</summary>
                            <pre className="mt-1 text-xs font-mono text-gray-600 bg-white p-2 rounded border">{JSON.stringify(log.metadata, null, 2)}</pre>
                          </details>
                        )}
                      </div>
                    ))}
                  </div>
                  {logTotalPages > 1 && (
                    <div className="flex items-center justify-center gap-2 pt-2 border-t border-gray-200">
                      <button
                        onClick={() => setLogPage(p => Math.max(0, p - 1))}
                        disabled={logPage === 0 || logsLoading}
                        className="btn-secondary text-sm"
                      >
                        <ChevronDownIcon className="w-4 h-4 rotate-180" />
                      </button>
                      <span className="text-sm text-gray-600">Page {logPage + 1} of {logTotalPages}</span>
                      <button
                        onClick={() => setLogPage(p => Math.min(logTotalPages - 1, p + 1))}
                        disabled={logPage >= logTotalPages - 1 || logsLoading}
                        className="btn-secondary text-sm"
                      >
                        <ChevronDownIcon className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}