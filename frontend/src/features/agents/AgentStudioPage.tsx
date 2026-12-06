/** Agent creation and editing page */

import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useWorkspace } from '@/features/workspace/WorkspaceContext';
import { api } from '@/lib/api';
import { LoadingButton, LoadingScreen } from '@/components/LoadingScreen';
import { SaveIcon, ArrowLeftIcon, PlayCircleIcon, GlobeIcon } from '@/components/icons';

interface ProviderCredential {
  id: string;
  provider: string;
  displayName: string;
  createdAt: string;
}

interface AgentFormData {
  name: string;
  description: string;
  model: string;
  systemPrompt: string;
  providerCredentialId: string;
  temperature: number;
  maxTokens: number;
}

const DEFAULT_MODEL = 'meta-llama/llama-3.1-8b-instruct:free';

export function AgentStudioPage() {
  const { currentWorkspace } = useWorkspace();
  const { agentId } = useParams<{ agentId: string }>();
  const navigate = useNavigate();
  const isEditing = !!agentId;

  const [formData, setFormData] = useState<AgentFormData>({
    name: '',
    description: '',
    model: DEFAULT_MODEL,
    systemPrompt: '',
    providerCredentialId: '',
    temperature: 0.2,
    maxTokens: 1024,
  });
  const [providers, setProviders] = useState<ProviderCredential[]>([]);
  const [isLoading, setIsLoading] = useState(isEditing);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testInput, setTestInput] = useState('');
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [testError, setTestError] = useState('');
  const [error, setError] = useState('');
  const [showTestModal, setShowTestModal] = useState(false);

  const loadProviders = useCallback(async () => {
    if (!currentWorkspace) return;
    try {
      const data = await api.providers.list(currentWorkspace.id);
      setProviders(data);
      if (data.length > 0) {
        setFormData(prev => (
          prev.providerCredentialId ? prev : { ...prev, providerCredentialId: data[0].id }
        ));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load providers');
    }
  }, [currentWorkspace]);

  const loadAgent = useCallback(async () => {
    if (!currentWorkspace || !agentId) return;
    setIsLoading(true);
    try {
      const data = await api.agents.get(currentWorkspace.id, agentId);
      setFormData({
        name: data.name,
        description: data.description ?? '',
        model: data.model,
        systemPrompt: data.systemPrompt,
        providerCredentialId: data.providerCredentialId,
        temperature: data.temperature ?? 0.2,
        maxTokens: data.maxTokens ?? 1024,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load agent');
    } finally {
      setIsLoading(false);
    }
  }, [currentWorkspace, agentId]);

  useEffect(() => {
    if (!currentWorkspace) return;
    loadProviders();
    if (isEditing) {
      loadAgent();
    }
  }, [currentWorkspace, isEditing, loadProviders, loadAgent]);

  const handleChange = (field: keyof AgentFormData, value: string | number) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWorkspace) return;
    
    setError('');
    setIsSaving(true);
    try {
      if (isEditing && agentId) {
        await api.agents.update(currentWorkspace.id, agentId, formData);
      } else {
        await api.agents.create(currentWorkspace.id, formData);
      }
      navigate('/agents');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save agent');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTest = async () => {
    if (!currentWorkspace || !agentId) return;
    if (!testInput.trim()) return;

    setTestError('');
    setTestOutput(null);
    setIsTesting(true);
    try {
      const result = await api.agents.test(currentWorkspace.id, agentId, testInput);
      setTestOutput(result.output);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Test failed');
    } finally {
      setIsTesting(false);
    }
  };

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (!currentWorkspace) {
    return null;
  }

  const providerOptions = providers.map(p => (
    <option key={p.id} value={p.id}>
      {p.displayName} ({p.provider})
    </option>
  ));

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link to="/agents" className="btn-ghost p-2" aria-label="Back to agents">
          <ArrowLeftIcon className="w-5 h-5" aria-hidden="true" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{isEditing ? 'Edit agent' : 'Create agent'}</h1>
          <p className="text-gray-600">Configure your AI agent's behavior and model settings</p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="card p-6 space-y-6" noValidate>
        <div>
          <label htmlFor="name" className="label">Name <span className="text-red-500">*</span></label>
          <input
            id="name"
            type="text"
            value={formData.name}
            onChange={(e) => handleChange('name', e.target.value)}
            className="input"
            placeholder="My AI Agent"
            required
            maxLength={120}
            autoFocus={!isEditing}
          />
        </div>

        <div>
          <label htmlFor="description" className="label">Description</label>
          <textarea
            id="description"
            value={formData.description}
            onChange={(e) => handleChange('description', e.target.value)}
            className="input min-h-[80px] resize-y"
            placeholder="What does this agent do?"
            maxLength={2000}
            rows={3}
          />
        </div>

        <div>
          <label htmlFor="providerCredentialId" className="label">Provider <span className="text-red-500">*</span></label>
          <select
            id="providerCredentialId"
            value={formData.providerCredentialId}
            onChange={(e) => handleChange('providerCredentialId', e.target.value)}
            className="input"
            required
            disabled={providers.length === 0}
          >
            <option value="">Select a provider…</option>
            {providerOptions}
          </select>
          {providers.length === 0 && (
            <p className="mt-1 text-sm text-gray-500 flex items-center gap-1">
              <GlobeIcon className="w-4 h-4" aria-hidden="true" />
              No providers configured. <Link to="/settings" className="text-primary-600 hover:underline">Add one in Settings</Link>
            </p>
          )}
        </div>

        <div>
          <label htmlFor="model" className="label">Model <span className="text-red-500">*</span></label>
          <input
            id="model"
            type="text"
            value={formData.model}
            onChange={(e) => handleChange('model', e.target.value)}
            className="input"
            placeholder="e.g., meta-llama/llama-3.1-8b-instruct:free"
            required
            maxLength={120}
          />
          <p className="mt-1 text-sm text-gray-500">OpenRouter model identifier</p>
        </div>

        <div>
          <label htmlFor="systemPrompt" className="label">System prompt <span className="text-red-500">*</span></label>
          <textarea
            id="systemPrompt"
            value={formData.systemPrompt}
            onChange={(e) => handleChange('systemPrompt', e.target.value)}
            className="input min-h-[120px] resize-y font-mono text-sm"
            placeholder="You are a helpful assistant…"
            required
            maxLength={8000}
            rows={6}
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="temperature" className="label">Temperature</label>
            <input
              id="temperature"
              type="number"
              step="0.1"
              min="0"
              max="2"
              value={formData.temperature}
              onChange={(e) => handleChange('temperature', parseFloat(e.target.value) || 0)}
              className="input"
            />
            <p className="mt-1 text-sm text-gray-500">Controls randomness (0–2)</p>
          </div>
          <div>
            <label htmlFor="maxTokens" className="label">Max tokens</label>
            <input
              id="maxTokens"
              type="number"
              step="1"
              min="1"
              max="8192"
              value={formData.maxTokens}
              onChange={(e) => handleChange('maxTokens', parseInt(e.target.value) || 1024)}
              className="input"
            />
            <p className="mt-1 text-sm text-gray-500">Maximum output tokens (1–8192)</p>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
          <Link to="/agents" className="btn-secondary">
            <ArrowLeftIcon className="w-4 h-4 mr-2" aria-hidden="true" />
            Cancel
          </Link>
          <LoadingButton loading={isSaving} type="submit">
            <SaveIcon className="w-4 h-4 mr-2" aria-hidden="true" />
            {isEditing ? 'Save changes' : 'Create agent'}
          </LoadingButton>
        </div>
      </form>

      {isEditing && agentId && (
        <div className="card p-6">
          <h2 className="text-lg font-medium text-gray-900 mb-4 flex items-center gap-2">
            <PlayCircleIcon className="w-5 h-5 text-primary-600" aria-hidden="true" />
            Test agent
          </h2>
          <button
            onClick={() => setShowTestModal(true)}
            className="btn-primary"
            disabled={isTesting}
          >
            <PlayCircleIcon className="w-4 h-4 mr-2" aria-hidden="true" />
            Open test console
          </button>
        </div>
      )}

      {showTestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowTestModal(false)}>
          <div className="bg-white rounded-xl w-full max-w-2xl max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Test agent</h2>
              <button onClick={() => { setShowTestModal(false); setTestOutput(null); setTestError(''); }} className="btn-ghost p-2" aria-label="Close">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1">
              <div className="space-y-4">
                <div>
                  <label htmlFor="test-input" className="label">Input</label>
                  <textarea
                    id="test-input"
                    value={testInput}
                    onChange={(e) => setTestInput(e.target.value)}
                    className="input min-h-[100px] resize-y font-mono text-sm"
                    placeholder="Enter your test prompt…"
                    rows={5}
                    disabled={isTesting}
                  />
                </div>
                
                {testError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700" role="alert">
                    {testError}
                  </div>
                )}
                
                {testOutput !== null && (
                  <div>
                    <label className="label">Output</label>
                    <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg min-h-[80px] max-h-[400px] overflow-y-auto font-mono text-sm whitespace-pre-wrap text-gray-900">
                      {testOutput}
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="p-4 border-t border-gray-200 flex justify-end gap-3">
              <button onClick={() => { setShowTestModal(false); setTestOutput(null); setTestError(''); }} className="btn-secondary" disabled={isTesting}>
                Close
              </button>
              <LoadingButton onClick={handleTest} loading={isTesting} disabled={!testInput.trim()} type="button">
                <PlayCircleIcon className="w-4 h-4 mr-2" aria-hidden="true" />
                Run test
              </LoadingButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}