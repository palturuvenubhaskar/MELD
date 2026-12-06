/** Main application with routing */

import { Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { useWorkspace } from '@/features/workspace/WorkspaceContext';
import { Layout } from '@/components/Layout';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { AgentsPage } from '@/features/agents/AgentsPage';
import { AgentStudioPage } from '@/features/agents/AgentStudioPage';
import { WorkflowsPage } from '@/features/workflows/WorkflowsPage';
import { WorkflowStudioPage } from '@/features/workflows/WorkflowStudioPage';
import { ExecutionCenterPage } from '@/features/executions/ExecutionCenterPage';
import { ExecutionDetailPage } from '@/features/executions/ExecutionDetailPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { LoadingScreen } from '@/components/LoadingScreen';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function WorkspaceRoute({ children }: { children: React.ReactNode }) {
  const { currentWorkspace, isLoading: workspaceLoading } = useWorkspace();
  const { isLoading: authLoading } = useAuth();

  if (authLoading || workspaceLoading) {
    return <LoadingScreen />;
  }

  if (!currentWorkspace) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      
      <Route element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        
        <Route element={<WorkspaceRoute><Outlet /></WorkspaceRoute>}>
          <Route path="/agents" element={<AgentsPage />} />
          <Route path="/agents/new" element={<AgentStudioPage />} />
          <Route path="/agents/:agentId" element={<AgentStudioPage />} />
          <Route path="/workflows" element={<WorkflowsPage />} />
          <Route path="/workflows/new" element={<WorkflowStudioPage />} />
          <Route path="/workflows/:workflowId" element={<WorkflowStudioPage />} />
          <Route path="/executions" element={<ExecutionCenterPage />} />
          <Route path="/executions/:executionId" element={<ExecutionDetailPage />} />
        </Route>
      </Route>
      
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}