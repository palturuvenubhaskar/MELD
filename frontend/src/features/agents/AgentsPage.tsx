/** Agents list page */

import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useWorkspace } from '@/features/workspace/WorkspaceContext';
import { api } from '@/lib/api';
import { PlusIcon, PencilIcon, TrashIcon, PlayCircleIcon, SparklesIcon } from '@/components/icons';
import { LoadingScreen, LoadingInline } from '@/components/LoadingScreen';

interface Agent {
  id: string;
  name: string;
  description: string | null;
  model: string;
  systemPrompt: string;
  providerCredentialId: string;
  temperature: number | null;
  maxTokens: number | null;
  createdAt: string;
  updatedAt: string;
}

export function AgentsPage() {
  const { currentWorkspace } = useWorkspace();
  const navigate = useNavigate();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadAgents = useCallback(async () => {
    if (!currentWorkspace) return;
    setIsLoading(true);
    setError('');
    try {
      const data = await api.agents.list(currentWorkspace.id);
      setAgents(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load agents');
    } finally {
      setIsLoading(false);
    }
  }, [currentWorkspace]);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  const handleDelete = async (agentId: string) => {
    if (!currentWorkspace) return;
    if (!confirm('Are you sure you want to delete this agent? This action cannot be undone.')) return;
    
    setDeletingId(agentId);
    try {
      await api.agents.delete(currentWorkspace.id, agentId);
      setAgents(agents.filter(a => a.id !== agentId));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete agent');
    } finally {
      setDeletingId(null);
    }
  };

  const handleTest = async (agent: Agent) => {
    navigate(`/agents/${agent.id}`);
  };

  if (isLoading) {
    return <LoadingScreen />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Agents</h1>
          <p className="mt-1 text-gray-600">Create and manage your AI agents</p>
        </div>
        <Link to="/agents/new" className="btn-primary">
          <PlusIcon className="w-4 h-4 mr-2" aria-hidden="true" />
          New agent
        </Link>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
          {error}
          <button onClick={loadAgents} className="ml-4 text-sm font-medium underline">Retry</button>
        </div>
      )}

      {agents.length === 0 ? (
        <div className="card p-12 text-center">
          <div className="mx-auto w-16 h-16 rounded-full bg-primary-100 flex items-center justify-center mb-4">
            <SparklesIcon className="w-8 h-8 text-primary-600" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-medium text-gray-900">No agents yet</h2>
          <p className="mt-2 text-gray-600">Create your first AI agent to start building workflows</p>
          <Link to="/agents/new" className="mt-4 inline-flex btn-primary">
            <PlusIcon className="w-4 h-4 mr-2" aria-hidden="true" />
            Create agent
          </Link>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full" role="table">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Model</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Provider</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Updated</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {agents.map((agent) => (
                <tr key={agent.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <div className="font-medium text-gray-900">{agent.name}</div>
                    {agent.description && <div className="text-sm text-gray-500 truncate max-w-xs">{agent.description}</div>}
                  </td>
                  <td className="px-6 py-4">
                    <span className="badge-gray">{agent.model}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm text-gray-500">{agent.providerCredentialId.slice(0, 8)}…</span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {new Date(agent.updatedAt).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-2">
                      <Link to={`/agents/${agent.id}`} className="btn-ghost p-2" aria-label={`Edit ${agent.name}`}>
                        <PencilIcon className="w-4 h-4" aria-hidden="true" />
                      </Link>
                      <button
                        onClick={() => handleTest(agent)}
                        className="btn-ghost p-2"
                        aria-label={`Test ${agent.name}`}
                      >
                        <PlayCircleIcon className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        onClick={() => handleDelete(agent.id)}
                        disabled={deletingId === agent.id}
                        className="btn-ghost p-2 text-red-600 hover:bg-red-50"
                        aria-label={`Delete ${agent.name}`}
                      >
                        {deletingId === agent.id ? <LoadingInline size="sm" /> : <TrashIcon className="w-4 h-4" aria-hidden="true" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}