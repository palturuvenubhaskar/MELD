/** Workspace context for current workspace selection */

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/features/auth/AuthContext';

interface Workspace {
  id: string;
  name: string;
  slug: string;
  role: 'OWNER' | 'MEMBER';
  createdAt: string;
}

interface WorkspaceContextValue {
  currentWorkspace: Workspace | null;
  workspaces: Workspace[];
  isLoading: boolean;
  setCurrentWorkspace: (workspace: Workspace | null) => void;
  createWorkspace: (name: string, slug?: string) => Promise<Workspace>;
  refreshWorkspaces: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [currentWorkspace, setCurrentWorkspace] = useState<Workspace | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshWorkspaces = useCallback(async () => {
    if (!isAuthenticated) {
      setWorkspaces([]);
      setCurrentWorkspace(null);
      setIsLoading(false);
      return;
    }
    try {
      const data = await api.workspaces.list();
      const workspacesWithRole = data.map(w => ({
        ...w,
        role: (w.role === 'OWNER' ? 'OWNER' : 'MEMBER') as 'OWNER' | 'MEMBER',
      }));
      setWorkspaces(workspacesWithRole);
      // Keep the current workspace when it still exists, otherwise pick the
      // first one. Use the functional form so this callback does not depend on
      // currentWorkspace and re-run forever (it is an effect dependency).
      setCurrentWorkspace(prev => {
        const found = prev ? workspacesWithRole.find(w => w.id === prev.id) : undefined;
        return found ?? workspacesWithRole[0] ?? null;
      });
    } catch {
      setWorkspaces([]);
      setCurrentWorkspace(null);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!authLoading) {
      refreshWorkspaces();
    }
    // user.id changes when the session switches accounts, so refetch the
    // workspace list even though isAuthenticated stays true.
  }, [authLoading, user?.id, refreshWorkspaces]);

  const createWorkspace = async (name: string, slug?: string) => {
    const data = await api.workspaces.create({ name, slug });
    const workspaceWithRole = {
      ...data,
      role: (data.role === 'OWNER' ? 'OWNER' : 'MEMBER') as 'OWNER' | 'MEMBER',
    };
    await refreshWorkspaces();
    setCurrentWorkspace(workspaceWithRole);
    return workspaceWithRole;
  };

  return (
    <WorkspaceContext.Provider value={{
      currentWorkspace,
      workspaces,
      isLoading,
      setCurrentWorkspace,
      createWorkspace,
      refreshWorkspaces,
    }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return context;
}