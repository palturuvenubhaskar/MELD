/** Dashboard page */

import { Link } from 'react-router-dom';
import { useWorkspace } from '@/features/workspace/WorkspaceContext';
import { PlusIcon, BotIcon, DiagramIcon, PlayIcon, SparklesIcon, ArrowRightIcon } from '@/components/icons';

export function DashboardPage() {
  const { currentWorkspace, workspaces, createWorkspace } = useWorkspace();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [error, setError] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWorkspaceName.trim()) return;
    setError('');
    setIsCreating(true);
    try {
      await createWorkspace(newWorkspaceName.trim());
      setNewWorkspaceName('');
      setShowCreateModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create workspace');
    } finally {
      setIsCreating(false);
    }
  };

  if (!currentWorkspace) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Welcome to MELD</h1>
            <p className="mt-1 text-gray-600">Create a workspace to get started</p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="btn-primary"
          >
            <PlusIcon className="w-4 h-4 mr-2" aria-hidden="true" />
            Create workspace
          </button>
        </div>

        {workspaces.length === 0 && (
          <div className="card p-8 text-center">
            <div className="mx-auto w-16 h-16 rounded-full bg-primary-100 flex items-center justify-center mb-4">
              <SparklesIcon className="w-8 h-8 text-primary-600" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-medium text-gray-900">No workspaces yet</h2>
            <p className="mt-2 text-gray-600">Create your first workspace to start building AI workflows</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="mt-4 btn-primary"
            >
              <PlusIcon className="w-4 h-4 mr-2" aria-hidden="true" />
              Create workspace
            </button>
          </div>
        )}

        {workspaces.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {workspaces.map((ws) => (
              <Link
                key={ws.id}
                to="/dashboard"
                className="card p-6 hover:border-primary-300 transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-medium text-gray-900">{ws.name}</h3>
                    <p className="mt-1 text-sm text-gray-500">{ws.role}</p>
                  </div>
                  <span className="badge-info">Open</span>
                </div>
              </Link>
            ))}
          </div>
        )}

        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowCreateModal(false)}>
            <div className="bg-white rounded-xl p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Create workspace</h2>
              <form onSubmit={handleCreateWorkspace} className="space-y-4">
                {error && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
                    {error}
                  </div>
                )}
                <div>
                  <label htmlFor="workspace-name" className="label">Workspace name</label>
                  <input
                    id="workspace-name"
                    type="text"
                    value={newWorkspaceName}
                    onChange={(e) => setNewWorkspaceName(e.target.value)}
                    className="input"
                    placeholder="My workspace"
                    autoFocus
                    disabled={isCreating}
                  />
                </div>
                <div className="flex justify-end gap-3">
                  <button type="button" onClick={() => { setShowCreateModal(false); setNewWorkspaceName(''); }} className="btn-secondary" disabled={isCreating}>
                    Cancel
                  </button>
                  <LoadingButton loading={isCreating} disabled={!newWorkspaceName.trim()}>
                    Create
                  </LoadingButton>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{currentWorkspace.name}</h1>
          <p className="mt-1 text-gray-600">Manage your AI agents and workflows</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Link to="/agents" className="card p-6 hover:border-primary-300 hover:shadow-md transition-all group">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-primary-100 flex items-center justify-center group-hover:bg-primary-200 transition-colors">
              <BotIcon className="w-6 h-6 text-primary-600" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-medium text-gray-900">Agents</h3>
              <p className="text-sm text-gray-500">Create and manage AI agents</p>
            </div>
          </div>
          <ArrowRightIcon className="mt-4 w-5 h-5 text-gray-400 group-hover:text-primary-500 transition-colors" aria-hidden="true" />
        </Link>

        <Link to="/workflows" className="card p-6 hover:border-primary-300 hover:shadow-md transition-all group">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-purple-100 flex items-center justify-center group-hover:bg-purple-200 transition-colors">
              <DiagramIcon className="w-6 h-6 text-purple-600" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-medium text-gray-900">Workflows</h3>
              <p className="text-sm text-gray-500">Build visual workflows</p>
            </div>
          </div>
          <ArrowRightIcon className="mt-4 w-5 h-5 text-gray-400 group-hover:text-primary-500 transition-colors" aria-hidden="true" />
        </Link>

        <Link to="/executions" className="card p-6 hover:border-primary-300 hover:shadow-md transition-all group">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-green-100 flex items-center justify-center group-hover:bg-green-200 transition-colors">
              <PlayIcon className="w-6 h-6 text-green-600" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-medium text-gray-900">Executions</h3>
              <p className="text-sm text-gray-500">Monitor workflow runs</p>
            </div>
          </div>
          <ArrowRightIcon className="mt-4 w-5 h-5 text-gray-400 group-hover:text-primary-500 transition-colors" aria-hidden="true" />
        </Link>

        <Link to="/settings" className="card p-6 hover:border-primary-300 hover:shadow-md transition-all group">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center group-hover:bg-gray-200 transition-colors">
              <SettingsSlidersIcon className="w-6 h-6 text-gray-600" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-medium text-gray-900">Settings</h3>
              <p className="text-sm text-gray-500">Providers and integrations</p>
            </div>
          </div>
          <ArrowRightIcon className="mt-4 w-5 h-5 text-gray-400 group-hover:text-primary-500 transition-colors" aria-hidden="true" />
        </Link>
      </div>

      <div className="card">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Quick actions</h2>
        </div>
        <div className="p-6 grid gap-4 md:grid-cols-3">
          <Link to="/agents/new" className="btn-secondary w-full justify-center gap-2 hover:bg-primary-50 hover:border-primary-300 h-14">
            <PlusIcon className="w-5 h-5" aria-hidden="true" />
            Create agent
          </Link>
          <Link to="/workflows/new" className="btn-secondary w-full justify-center gap-2 hover:bg-purple-50 hover:border-purple-300 h-14">
            <DiagramIcon className="w-5 h-5" aria-hidden="true" />
            Build workflow
          </Link>
          <Link to="/settings" className="btn-secondary w-full justify-center gap-2 hover:bg-gray-50 hover:border-gray-300 h-14">
            <KeyIcon className="w-5 h-5" aria-hidden="true" />
            Configure provider
          </Link>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { SettingsSlidersIcon, KeyIcon } from '@/components/icons';
import { LoadingButton } from '@/components/LoadingScreen';