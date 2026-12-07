/** API client with CSRF handling and error mapping */

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

let csrfToken: string | null = null;
let csrfHeaderName = 'X-XSRF-TOKEN';

async function fetchCsrf() {
  try {
    const res = await fetch(`${API_BASE}/auth/csrf`, {
      credentials: 'include',
    });
    if (res.ok) {
      const data = await res.json();
      csrfToken = data.token;
      csrfHeaderName = data.headerName;
    }
  } catch {
    // Ignore - CSRF will be handled on next request
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  
  if (csrfToken && options.method !== 'GET' && options.method !== 'HEAD') {
    headers.set(csrfHeaderName, csrfToken);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  // Handle 403 - might need fresh CSRF
  if (res.status === 403 && options.method !== 'GET') {
    await fetchCsrf();
    if (csrfToken) {
      headers.set(csrfHeaderName, csrfToken);
      const retryRes = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
        credentials: 'include',
      });
      if (retryRes.ok || retryRes.status !== 403) {
        return handleResponse<T>(retryRes);
      }
    }
  }

  return handleResponse<T>(res);
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get('content-type');
  const isJson = contentType?.includes('application/json');

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    if (isJson) {
      try {
        const error = await res.json();
        message = error.message || error.error || message;
      } catch {
        // Use default message
      }
    }
    throw new ApiError(res.status, message);
  }

  if (isJson) {
    return res.json();
  }

  return undefined as T;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly path?: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),

  // Auth
  auth: {
    register: (data: { email: string; password: string; displayName?: string }) =>
      api.post<{ id: string; email: string; displayName: string }>('/auth/register', data),
    login: (data: { email: string; password: string }) =>
      api.post<{ id: string; email: string; displayName: string }>('/auth/login', data),
    logout: () => api.post<void>('/auth/logout', {}),
    me: () => api.get<{ id: string; email: string; displayName: string }>('/auth/me'),
    csrf: () => {
      // Fetch CSRF and return it
      return fetchCsrf().then(() => ({ token: csrfToken, headerName: csrfHeaderName }));
    },
  },

  // Workspaces
  workspaces: {
    list: () => api.get<{ id: string; name: string; slug: string; role: string; createdAt: string }[]>('/workspaces'),
    create: (data: { name: string; slug?: string }) =>
      api.post<{ id: string; name: string; slug: string; role: string; createdAt: string }>('/workspaces', data),
    get: (workspaceId: string) =>
      api.get<{ id: string; name: string; slug: string; role: string; createdAt: string }>(`/workspaces/${workspaceId}`),
    listMembers: (workspaceId: string) =>
      api.get<{ userId: string; email: string; displayName: string; role: string; joinedAt: string }[]>(`/workspaces/${workspaceId}/members`),
    addMember: (workspaceId: string, data: { email: string; role?: string }) =>
      api.post<{ userId: string; email: string; displayName: string; role: string; joinedAt: string }>(`/workspaces/${workspaceId}/members`, data),
    removeMember: (workspaceId: string, userId: string) =>
      api.delete<void>(`/workspaces/${workspaceId}/members/${userId}`),
  },

  // Providers
  providers: {
    list: (workspaceId: string) =>
      api.get<{ id: string; provider: string; displayName: string; createdAt: string }[]>(`/workspaces/${workspaceId}/providers`),
    create: (workspaceId: string, data: { provider: string; displayName: string; apiKey: string }) =>
      api.post<{ id: string; provider: string; displayName: string; createdAt: string }>(`/workspaces/${workspaceId}/providers`, data),
    delete: (workspaceId: string, credentialId: string) =>
      api.delete<void>(`/workspaces/${workspaceId}/providers/${credentialId}`),
  },

  // Agents
  agents: {
    list: (workspaceId: string) =>
      api.get<{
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
      }[]>(`/workspaces/${workspaceId}/agents`),
    create: (workspaceId: string, data: {
      name: string;
      description?: string;
      model: string;
      systemPrompt: string;
      providerCredentialId: string;
      temperature?: number;
      maxTokens?: number;
    }) => api.post<{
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
    }>(`/workspaces/${workspaceId}/agents`, data),
    get: (workspaceId: string, agentId: string) =>
      api.get<{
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
      }>(`/workspaces/${workspaceId}/agents/${agentId}`),
    update: (workspaceId: string, agentId: string, data: Partial<{
      name: string;
      description: string;
      model: string;
      systemPrompt: string;
      providerCredentialId: string;
      temperature: number;
      maxTokens: number;
    }>) => api.patch<{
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
    }>(`/workspaces/${workspaceId}/agents/${agentId}`, data),
    delete: (workspaceId: string, agentId: string) =>
      api.delete<void>(`/workspaces/${workspaceId}/agents/${agentId}`),
    test: (workspaceId: string, agentId: string, input: string) =>
      api.post<{
        output: string;
        model: string;
        inputTokens: number | null;
        outputTokens: number | null;
        latencyMs: number;
      }>(`/workspaces/${workspaceId}/agents/${agentId}/test`, { input }),
  },

  // Workflows
  workflows: {
    list: (workspaceId: string) =>
      api.get<{
        id: string;
        name: string;
        description: string | null;
        status: string;
        latestVersion: number | null;
        latestPublishedVersion: number | null;
        createdAt: string;
        updatedAt: string;
      }[]>(`/workspaces/${workspaceId}/workflows`),
    create: (workspaceId: string, data: { name: string; description?: string }) =>
      api.post<{
        id: string;
        name: string;
        description: string | null;
        status: string;
        latestVersion: number | null;
        latestPublishedVersion: number | null;
        createdAt: string;
        updatedAt: string;
      }>(`/workspaces/${workspaceId}/workflows`, data),
    get: (workspaceId: string, workflowId: string) =>
      api.get<{
        id: string;
        name: string;
        description: string | null;
        status: string;
        latestVersion: number | null;
        latestPublishedVersion: number | null;
        createdAt: string;
        updatedAt: string;
      }>(`/workspaces/${workspaceId}/workflows/${workflowId}`),
    update: (workspaceId: string, workflowId: string, data: { name?: string; description?: string }) =>
      api.patch<{
        id: string;
        name: string;
        description: string | null;
        status: string;
        latestVersion: number | null;
        latestPublishedVersion: number | null;
        createdAt: string;
        updatedAt: string;
      }>(`/workspaces/${workspaceId}/workflows/${workflowId}`, data),
    delete: (workspaceId: string, workflowId: string) =>
      api.delete<void>(`/workspaces/${workspaceId}/workflows/${workflowId}`),
    listVersions: (workspaceId: string, workflowId: string) =>
      api.get<{ id: string; versionNumber: number; publishedAt: string | null; createdAt: string }[]>(`/workspaces/${workspaceId}/workflows/${workflowId}/versions`),
    createVersion: (workspaceId: string, workflowId: string, data: {
      publish: boolean;
      nodes: { key: string; type: string; label?: string; positionX?: number; positionY?: number; config?: Record<string, unknown> }[];
      edges: { source: string; target: string; condition?: Record<string, unknown> }[];
    }) => api.post<{
      id: string;
      workflowId: string;
      versionNumber: number;
      publishedAt: string | null;
      createdAt: string;
      nodes: { key: string; type: string; label: string | null; positionX: number; positionY: number; config: Record<string, unknown> }[];
      edges: { id: string; source: string; target: string; condition: Record<string, unknown> | null }[];
    }>(`/workspaces/${workspaceId}/workflows/${workflowId}/versions`, data),
    getVersion: (workspaceId: string, workflowId: string, versionNumber: number) =>
      api.get<{
        id: string;
        workflowId: string;
        versionNumber: number;
        publishedAt: string | null;
        createdAt: string;
        nodes: { key: string; type: string; label: string | null; positionX: number; positionY: number; config: Record<string, unknown> }[];
        edges: { id: string; source: string; target: string; condition: Record<string, unknown> | null }[];
      }>(`/workspaces/${workspaceId}/workflows/${workflowId}/versions/${versionNumber}`),
  },

  // Executions
  executions: {
    start: (workspaceId: string, workflowId: string, data: {
      versionId?: string;
      input?: Record<string, unknown>;
      idempotencyKey?: string;
    }) => api.post<{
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
    }>(`/workspaces/${workspaceId}/workflows/${workflowId}/executions`, data),
    list: (workspaceId: string, params?: { workflowId?: string; page?: number; size?: number }) => {
      const search = new URLSearchParams();
      if (params?.workflowId) search.set('workflowId', params.workflowId);
      if (params?.page !== undefined) search.set('page', String(params.page));
      if (params?.size !== undefined) search.set('size', String(params.size));
      const query = search.toString() ? `?${search.toString()}` : '';
      return api.get<{
        items: {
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
        }[];
        page: number;
        size: number;
        totalElements: number;
        totalPages: number;
      }>(`/workspaces/${workspaceId}/executions${query}`);
    },
    get: (workspaceId: string, executionId: string) =>
      api.get<{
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
        nodes: {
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
        }[];
        approvals: {
          id: string;
          nodeKey: string;
          status: string;
          requestedPayload: Record<string, unknown> | null;
          decisionPayload: Record<string, unknown> | null;
          requestedAt: string;
          decidedAt: string | null;
          decidedBy: string | null;
        }[];
      }>(`/workspaces/${workspaceId}/executions/${executionId}`),
    logs: (workspaceId: string, executionId: string, params?: { page?: number; size?: number }) => {
      const search = new URLSearchParams();
      if (params?.page !== undefined) search.set('page', String(params.page));
      if (params?.size !== undefined) search.set('size', String(params.size));
      const query = search.toString() ? `?${search.toString()}` : '';
      return api.get<{
        items: {
          id: string;
          nodeExecutionId: string | null;
          level: string;
          eventType: string;
          message: string;
          metadata: Record<string, unknown>;
          createdAt: string;
        }[];
        page: number;
        size: number;
        totalElements: number;
        totalPages: number;
      }>(`/workspaces/${workspaceId}/executions/${executionId}/logs${query}`);
    },
    cancel: (workspaceId: string, executionId: string) =>
      api.post<{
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
        nodes: {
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
        }[];
        approvals: {
          id: string;
          nodeKey: string;
          status: string;
          requestedPayload: Record<string, unknown> | null;
          decisionPayload: Record<string, unknown> | null;
          requestedAt: string;
          decidedAt: string | null;
          decidedBy: string | null;
        }[];
      }>(`/workspaces/${workspaceId}/executions/${executionId}/cancel`, {}),
    decideApproval: (
      workspaceId: string,
      executionId: string,
      approvalId: string,
      data: { decision: 'APPROVE' | 'REJECT'; comment?: string }
    ) =>
      api.post<{
        id: string;
        nodeKey: string;
        status: string;
        requestedPayload: Record<string, unknown> | null;
        decisionPayload: Record<string, unknown> | null;
        requestedAt: string;
        decidedAt: string | null;
        decidedBy: string | null;
      }>(`/workspaces/${workspaceId}/executions/${executionId}/approvals/${approvalId}/decision`, data),
    retry: (workspaceId: string, executionId: string) =>
      api.post<{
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
        nodes: {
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
        }[];
        approvals: {
          id: string;
          nodeKey: string;
          status: string;
          requestedPayload: Record<string, unknown> | null;
          decisionPayload: Record<string, unknown> | null;
          requestedAt: string;
          decidedAt: string | null;
          decidedBy: string | null;
        }[];
      }>(`/workspaces/${workspaceId}/executions/${executionId}/retry`, {}),
  },
};

// Initialize CSRF on load
fetchCsrf();