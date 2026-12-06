/** Workflows list page */

import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useWorkspace } from '@/features/workspace/WorkspaceContext';
import { api } from '@/lib/api';
import { PlusIcon, PencilIcon, TrashIcon, PlayCircleIcon, SparklesIcon, XIcon } from '@/components/icons';
import { LoadingScreen, LoadingInline } from '@/components/LoadingScreen';

interface Workflow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  latestVersion: number | null;
  latestPublishedVersion: number | null;
  createdAt: string;
  updatedAt: string;
}

export function WorkflowsPage() {
  const { currentWorkspace } = useWorkspace();
  const navigate = useNavigate();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [runTarget, setRunTarget] = useState<Workflow | null>(null);
  const [runInput, setRunInput] = useState('{}');
  const [runError, setRunError] = useState('');
  const [isRunning, setIsRunning] = useState(false);

  const loadWorkflows = useCallback(async () => {
    if (!currentWorkspace) return;
    setIsLoading(true);
    setError('');
    try {
      const data = await api.workflows.list(currentWorkspace.id);
      setWorkflows(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workflows');
    } finally {
      setIsLoading(false);
    }
  }, [currentWorkspace]);

  useEffect(() => {
    loadWorkflows();
  }, [loadWorkflows]);

  const handleDelete = async (workflowId: string) => {
    if (!currentWorkspace) return;
    if (!confirm('Are you sure you want to delete this workflow? This action cannot be undone.')) return;
    
    setDeletingId(workflowId);
    try {
      await api.workflows.delete(currentWorkspace.id, workflowId);
      setWorkflows(workflows.filter(w => w.id !== workflowId));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete workflow');
    } finally {
      setDeletingId(null);
    }
  };

  const handleOpen = (workflowId: string) => {
    navigate(`/workflows/${workflowId}`);
  };

  const openRun = (workflow: Workflow) => {
    setRunTarget(workflow);
    setRunInput('{}');
    setRunError('');
  };

  const handleRun = async () => {
    if (!currentWorkspace || !runTarget) return;
    let input: Record<string, unknown>;
    try {
      input = runInput.trim() ? JSON.parse(runInput) : {};
    } catch {
      setRunError('Input must be valid JSON');
      return;
    }
    if (input === null || typeof input !== 'object' || Array.isArray(input)) {
      setRunError('Input must be a JSON object');
      return;
    }
    setIsRunning(true);
    setRunError('');
    try {
      const execution = await api.executions.start(currentWorkspace.id, runTarget.id, { input });
      navigate(`/executions/${execution.id}`);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Failed to start the workflow');
    } finally {
      setIsRunning(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PUBLISHED': return 'badge-success';
      case 'DRAFT': return 'badge-gray';
      default: return 'badge-info';
    }
  };

  if (isLoading) {
    return <LoadingScreen />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Workflows</h1>
          <p className="mt-1 text-gray-600">Build and manage your visual workflows</p>
        </div>
        <Link to="/workflows/new" className="btn-primary">
          <PlusIcon className="w-4 h-4 mr-2" aria-hidden="true" />
          New workflow
        </Link>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
          {error}
          <button onClick={loadWorkflows} className="ml-4 text-sm font-medium underline">Retry</button>
        </div>
      )}

      {workflows.length === 0 ? (
        <div className="card p-12 text-center">
          <div className="mx-auto w-16 h-16 rounded-full bg-purple-100 flex items-center justify-center mb-4">
            <SparklesIcon className="w-8 h-8 text-purple-600" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-medium text-gray-900">No workflows yet</h2>
          <p className="mt-2 text-gray-600">Create your first workflow to start orchestrating AI agents</p>
          <Link to="/workflows/new" className="mt-4 inline-flex btn-primary">
            <PlusIcon className="w-4 h-4 mr-2" aria-hidden="true" />
            Create workflow
          </Link>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full" role="table">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Latest Version</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Updated</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {workflows.map((workflow) => (
                <tr key={workflow.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <div className="font-medium text-gray-900">{workflow.name}</div>
                    {workflow.description && <div className="text-sm text-gray-500 truncate max-w-xs">{workflow.description}</div>}
                  </td>
                  <td className="px-6 py-4">
                    <span className={getStatusBadge(workflow.status)}>{workflow.status}</span>
                  </td>
                  <td className="px-6 py-4">
                    {workflow.latestVersion !== null ? (
                      <>
                        <span className="font-mono text-sm">v{workflow.latestVersion}</span>
                        {workflow.latestPublishedVersion !== null && workflow.latestPublishedVersion !== workflow.latestVersion && (
                          <span className="ml-2 text-xs text-gray-500">(published v{workflow.latestPublishedVersion})</span>
                        )}
                      </>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {new Date(workflow.updatedAt).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleOpen(workflow.id)}
                        className="btn-ghost p-2"
                        aria-label={`Edit ${workflow.name}`}
                      >
                        <PencilIcon className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        onClick={() => openRun(workflow)}
                        className="btn-ghost p-2"
                        aria-label={`Run ${workflow.name}`}
                        title={workflow.latestPublishedVersion === null ? 'Publish a version before running' : 'Run workflow'}
                        disabled={workflow.latestPublishedVersion === null}
                      >
                        <PlayCircleIcon className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        onClick={() => handleDelete(workflow.id)}
                        disabled={deletingId === workflow.id}
                        className="btn-ghost p-2 text-red-600 hover:bg-red-50"
                        aria-label={`Delete ${workflow.name}`}
                      >
                        {deletingId === workflow.id ? <LoadingInline size="sm" /> : <TrashIcon className="w-4 h-4" aria-hidden="true" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {runTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="run-title">
          <div className="absolute inset-0 bg-black/50" onClick={() => !isRunning && setRunTarget(null)} />
          <div className="relative w-full max-w-lg bg-white rounded-xl shadow-xl overflow-hidden">
            <div className="p-4 border-b border-gray-200 flex items-center justify-between">
              <h2 id="run-title" className="text-lg font-semibold text-gray-900 truncate">
                Run {runTarget.name}
              </h2>
              <button onClick={() => setRunTarget(null)} disabled={isRunning} className="btn-ghost p-2" aria-label="Close">
                <XIcon className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <div>
                <label htmlFor="run-input" className="label">Input (JSON)</label>
                <textarea
                  id="run-input"
                  value={runInput}
                  onChange={(e) => setRunInput(e.target.value)}
                  className="input min-h-[160px] font-mono text-sm"
                  placeholder="{}"
                  aria-describedby="run-input-hint"
                />
                <p id="run-input-hint" className="mt-1 text-xs text-gray-500">
                  The latest published version is used. Input must be a JSON object.
                </p>
              </div>
              {runError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
                  {runError}
                </div>
              )}
            </div>
            <div className="p-4 border-t border-gray-200 flex justify-end gap-3">
              <button onClick={() => setRunTarget(null)} disabled={isRunning} className="btn-secondary">Cancel</button>
              <button onClick={handleRun} disabled={isRunning} className="btn-primary">
                {isRunning ? <LoadingInline size="sm" /> : <PlayCircleIcon className="w-4 h-4 mr-2" />}
                Run
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}