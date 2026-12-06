/** Hook for fetching agents */

import { useState, useEffect } from 'react';
import { api } from '@/lib/api';

interface Agent {
  id: string;
  name: string;
  model: string;
  systemPrompt: string;
  providerCredentialId: string;
  temperature: number | null;
  maxTokens: number | null;
  createdAt: string;
  updatedAt: string;
}

export function useAgents(workspaceId: string | undefined) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!workspaceId) {
      setAgents([]);
      setIsLoading(false);
      return;
    }

    let mounted = true;
    setIsLoading(true);
    setError('');

    api.agents.list(workspaceId)
      .then(data => {
        if (mounted) setAgents(data);
      })
      .catch(err => {
        if (mounted) setError(err instanceof Error ? err.message : 'Failed to load agents');
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => { mounted = false; };
  }, [workspaceId]);

  return { agents, isLoading, error };
}