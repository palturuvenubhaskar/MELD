/** Execution history page */

import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useWorkspace } from '@/features/workspace/WorkspaceContext';
import { api } from '@/lib/api';
import { ClockIcon, PlayCircleIcon, RefreshIcon, ChevronDownIcon, ArrowRightIcon } from '@/components/icons';
import { LoadingScreen, LoadingInline } from '@/components/LoadingScreen';

interface Execution {
  id: string;
  workflowId: string;
  workflowVersionId: string;
  versionNumber: number;
  status: string;
  errorCode: string | null;
  errorMessage: string | null;
  requestedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  cancelRequestedAt: string | null;
}

export function ExecutionCenterPage() {
  const { currentWorkspace } = useWorkspace();
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [workflowNames, setWorkflowNames] = useState<Record<string, string>>({});

  const loadExecutions = useCallback(async () => {
    if (!currentWorkspace) return;
    setIsLoading(true);
    setError('');
    try {
      const data = await api.executions.list(currentWorkspace.id, { page, size: 20 });
      setExecutions(data.items);
      setTotalPages(data.totalPages);
      setTotalElements(data.totalElements);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load executions');
    } finally {
      setIsLoading(false);
    }
  }, [currentWorkspace, page]);

  useEffect(() => {
    loadExecutions();
  }, [loadExecutions]);

  // Resolve workflow display names once per workspace.
  useEffect(() => {
    if (!currentWorkspace) return;
    api.workflows.list(currentWorkspace.id)
      .then((list) => setWorkflowNames(Object.fromEntries(list.map((w) => [w.id, w.name]))))
      .catch(() => {});
  }, [currentWorkspace]);

  const handleCancel = async (executionId: string) => {
    if (!currentWorkspace) return;
    if (!confirm('Cancel this execution? It will stop at the next safe node boundary.')) return;
    
    setCancellingId(executionId);
    try {
      await api.executions.cancel(currentWorkspace.id, executionId);
      loadExecutions();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to cancel execution');
    } finally {
      setCancellingId(null);
    }
  };

  const handleRetry = async (executionId: string) => {
    if (!currentWorkspace) return;
    setRetryingId(executionId);
    try {
      await api.executions.retry(currentWorkspace.id, executionId);
      loadExecutions();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to retry execution');
    } finally {
      setRetryingId(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'COMPLETED': return 'badge-success';
      case 'FAILED': return 'badge-error';
      case 'RUNNING': return 'badge-info animate-pulse';
      case 'PENDING': return 'badge-warning';
      case 'CANCELLED': return 'badge-gray';
      default: return 'badge-gray';
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleString();
  };

  const formatDuration = (started: string | null, completed: string | null) => {
    if (!started) return '—';
    const start = new Date(started).getTime();
    const end = completed ? new Date(completed).getTime() : Date.now();
    const diff = end - start;
    if (diff < 1000) return `${diff}ms`;
    if (diff < 60000) return `${(diff / 1000).toFixed(1)}s`;
    return `${Math.floor(diff / 60000)}m ${Math.floor((diff % 60000) / 1000)}s`;
  };

  if (isLoading) return <LoadingScreen />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Execution Center</h1>
          <p className="mt-1 text-gray-600">Monitor and debug your workflow executions</p>
        </div>
        <button onClick={loadExecutions} disabled={isLoading} className="btn-ghost p-2" aria-label="Refresh">
          {isLoading ? <LoadingInline size="sm" /> : <RefreshIcon className="w-5 h-5" />}
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
          {error}
          <button onClick={loadExecutions} className="ml-4 text-sm font-medium underline">Retry</button>
        </div>
      )}

      {executions.length === 0 ? (
        <div className="card p-12 text-center">
          <div className="mx-auto w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
            <PlayCircleIcon className="w-8 h-8 text-gray-400" />
          </div>
          <h2 className="text-lg font-medium text-gray-900">No executions yet</h2>
          <p className="mt-2 text-gray-600">Run a workflow to see execution history here</p>
          <Link to="/workflows" className="mt-4 inline-flex btn-primary">
            <ArrowRightIcon className="w-4 h-4 mr-2" />
            Browse workflows
          </Link>
        </div>
      ) : (
        <>
          <div className="card overflow-hidden">
            <table className="w-full" role="table">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Workflow</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Version</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Requested</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Duration</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {executions.map((execution) => (
                  <tr key={execution.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <div className="font-medium text-sm text-gray-900">
                        {workflowNames[execution.workflowId] ?? `${execution.workflowId.slice(0, 8)}…`}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="badge-gray">v{execution.versionNumber}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={getStatusBadge(execution.status)}>{execution.status}</span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {formatDate(execution.requestedAt)}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 font-mono">
                      {formatDuration(execution.startedAt, execution.completedAt)}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <Link to={`/executions/${execution.id}`} className="btn-ghost p-2" aria-label="View details">
                          <PlayCircleIcon className="w-4 h-4" />
                        </Link>
                        {['PENDING', 'RUNNING'].includes(execution.status) && (
                          <button
                            onClick={() => handleCancel(execution.id)}
                            disabled={cancellingId === execution.id}
                            className="btn-ghost p-2 text-red-600 hover:bg-red-50"
                            aria-label="Cancel execution"
                          >
                            {cancellingId === execution.id ? <LoadingInline size="sm" /> : <ClockIcon className="w-4 h-4" />}
                          </button>
                        )}
                        {execution.status === 'FAILED' && execution.errorCode !== 'OUTCOME_UNKNOWN' && (
                          <button
                            onClick={() => handleRetry(execution.id)}
                            disabled={retryingId === execution.id}
                            className="btn-ghost p-2"
                            aria-label="Retry execution"
                          >
                            {retryingId === execution.id ? <LoadingInline size="sm" /> : <RefreshIcon className="w-4 h-4" />}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => setPage(p => Math.max(0, p - 1))}
                disabled={page === 0 || isLoading}
                className="btn-secondary"
              >
                <ChevronDownIcon className="w-4 h-4 rotate-180" />
              </button>
              <span className="text-sm text-gray-600 px-3">
                Page {page + 1} of {totalPages} ({totalElements} total)
              </span>
              <button
                onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1 || isLoading}
                className="btn-secondary"
              >
                <ChevronDownIcon className="w-4 h-4" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}