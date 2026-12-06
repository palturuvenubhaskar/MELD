/** Settings page for provider credentials */

import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useWorkspace } from '@/features/workspace/WorkspaceContext';
import { api } from '@/lib/api';
import { KeyIcon, PlusIcon, TrashIcon, CheckCircleIcon, GlobeIcon } from '@/components/icons';
import { LoadingButton, LoadingScreen, LoadingInline } from '@/components/LoadingScreen';

interface Credential {
  id: string;
  provider: string;
  displayName: string;
  createdAt: string;
}

export function SettingsPage() {
  const { currentWorkspace } = useWorkspace();
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formData, setFormData] = useState({ provider: '', displayName: '', apiKey: '' });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadCredentials = useCallback(async () => {
    if (!currentWorkspace) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const data = await api.providers.list(currentWorkspace.id);
      setCredentials(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load credentials');
    } finally {
      setIsLoading(false);
    }
  }, [currentWorkspace]);

  useEffect(() => {
    loadCredentials();
  }, [loadCredentials]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWorkspace) return;
    if (!formData.provider || !formData.displayName || !formData.apiKey) return;

    setCreating(true);
    setCreateError('');
    try {
      await api.providers.create(currentWorkspace.id, formData);
      setFormData({ provider: '', displayName: '', apiKey: '' });
      setShowCreateModal(false);
      loadCredentials();
    } catch (err) {
      // Render the error inside the dialog: the page-level banner sits behind
      // the modal overlay and is invisible while the dialog is open.
      setCreateError(err instanceof Error ? err.message : 'Failed to create credential');
    } finally {
      setCreating(false);
    }
  };

  const openCreateModal = () => {
    setCreateError('');
    setFormData({ provider: '', displayName: '', apiKey: '' });
    setShowCreateModal(true);
  };

  const handleDelete = async (credentialId: string) => {
    if (!currentWorkspace) return;
    if (!confirm('Delete this provider credential? This action cannot be undone.')) return;
    
    setDeletingId(credentialId);
    try {
      await api.providers.delete(currentWorkspace.id, credentialId);
      setCredentials(credentials.filter(c => c.id !== credentialId));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete credential');
    } finally {
      setDeletingId(null);
    }
  };

  const providers = [
    { value: 'OPENROUTER', label: 'OpenRouter' },
    { value: 'OPENAI', label: 'OpenAI' },
    { value: 'GROQ', label: 'Groq' },
    { value: 'OLLAMA', label: 'Ollama (local)' },
  ];

  if (!currentWorkspace) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
          <p className="text-gray-600">Manage provider credentials and integrations</p>
        </div>
        <div className="card p-12 text-center">
          <div className="mx-auto w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
            <GlobeIcon className="w-8 h-8 text-gray-400" />
          </div>
          <h2 className="text-lg font-medium text-gray-900">No workspace selected</h2>
          <p className="mt-2 text-gray-600">
            Provider credentials belong to a workspace. Create or select one before adding a key.
          </p>
          <Link to="/dashboard" className="mt-4 inline-flex btn-primary">
            <PlusIcon className="w-4 h-4 mr-2" aria-hidden="true" />
            Go to dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (isLoading) return <LoadingScreen />;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-600">Manage provider credentials and integrations</p>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
          {error}
        </div>
      )}

      {/* Provider Credentials */}
      <div className="card">
        <div className="p-6 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-purple-100 flex items-center justify-center">
              <KeyIcon className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Provider Credentials</h2>
              <p className="text-sm text-gray-500">API keys for AI model providers (encrypted at rest)</p>
            </div>
          </div>
          <button onClick={openCreateModal} className="btn-primary">
            <PlusIcon className="w-4 h-4 mr-2" />
            Add credential
          </button>
        </div>

        {credentials.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
              <GlobeIcon className="w-8 h-8 text-gray-400" />
            </div>
            <h3 className="text-lg font-medium text-gray-900">No credentials configured</h3>
            <p className="mt-2 text-gray-600">Add a provider credential to start creating agents</p>
            <button onClick={openCreateModal} className="mt-4 btn-primary">
              <PlusIcon className="w-4 h-4 mr-2" />
              Add credential
            </button>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {credentials.map((cred) => (
              <div key={cred.id} className="p-4 flex items-center justify-between hover:bg-gray-50">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-lg bg-purple-100 flex items-center justify-center">
                    <CheckCircleIcon className="w-5 h-5 text-purple-600" />
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">{cred.displayName}</p>
                    <p className="text-sm text-gray-500 flex items-center gap-1">
                      <GlobeIcon className="w-3.5 h-3.5" />
                      {cred.provider}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="badge-gray">{new Date(cred.createdAt).toLocaleDateString()}</span>
                  <button
                    onClick={() => handleDelete(cred.id)}
                    disabled={deletingId === cred.id}
                    className="btn-ghost p-2 text-red-600 hover:bg-red-50"
                    aria-label={`Delete ${cred.displayName}`}
                  >
                    {deletingId === cred.id ? <LoadingInline size="sm" /> : <TrashIcon className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Security note */}
      <div className="card p-6 bg-blue-50 border-blue-200">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0 mt-0.5">
            <KeyIcon className="w-4 h-4 text-blue-600" />
          </div>
          <div>
            <h3 className="font-medium text-blue-900">Security</h3>
            <p className="mt-1 text-sm text-blue-800">
              Provider API keys are encrypted at rest using AES-256-GCM. Keys are never returned to the frontend or logged.
              The encryption key is stored in the server environment, not in the database.
            </p>
          </div>
        </div>
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => !creating && setShowCreateModal(false)}>
          <div
            className="bg-white rounded-xl p-6 w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-credential-title"
          >
            <h2 id="add-credential-title" className="text-lg font-semibold text-gray-900 mb-4">Add provider credential</h2>
            <form onSubmit={handleCreate} className="space-y-4">
              {createError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
                  {createError}
                </div>
              )}
              <div>
                <label htmlFor="provider" className="label">Provider <span className="text-red-500">*</span></label>
                <select
                  id="provider"
                  value={formData.provider}
                  onChange={(e) => setFormData(prev => ({ ...prev, provider: e.target.value }))}
                  className="input"
                  required
                >
                  <option value="">Select a provider…</option>
                  {providers.map(p => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="displayName" className="label">Display name <span className="text-red-500">*</span></label>
                <input
                  id="displayName"
                  type="text"
                  value={formData.displayName}
                  onChange={(e) => setFormData(prev => ({ ...prev, displayName: e.target.value }))}
                  className="input"
                  placeholder="My OpenRouter key"
                  required
                  maxLength={120}
                />
              </div>
              <div>
                <label htmlFor="apiKey" className="label">API Key <span className="text-red-500">*</span></label>
                <input
                  id="apiKey"
                  type="password"
                  value={formData.apiKey}
                  onChange={(e) => setFormData(prev => ({ ...prev, apiKey: e.target.value }))}
                  className="input"
                  placeholder="sk-… or similar"
                  required
                  autoComplete="off"
                />
                <p className="mt-1 text-xs text-gray-500">This key will be encrypted and never shown again</p>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => { setShowCreateModal(false); setFormData({ provider: '', displayName: '', apiKey: '' }); setCreateError(''); }} className="btn-secondary" disabled={creating}>
                  Cancel
                </button>
                <LoadingButton loading={creating}>
                  Add credential
                </LoadingButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}