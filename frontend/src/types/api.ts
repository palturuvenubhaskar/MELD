/** API types matching backend DTOs exactly */

export interface UUID {
  value: string;
}

export interface PageResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Auth */
export interface RegisterRequest {
  email: string;
  password: string;
  displayName?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface UserResponse {
  id: string;
  email: string;
  displayName: string;
}

export interface CsrfResponse {
  headerName: string;
  parameterName: string;
  token: string;
}

/** Workspaces */
export interface CreateWorkspaceRequest {
  name: string;
  slug?: string;
}

export interface WorkspaceResponse {
  id: string;
  name: string;
  slug: string;
  role: 'OWNER' | 'MEMBER';
  createdAt: string;
}

export interface AddMemberRequest {
  email: string;
  role?: string;
}

export interface MemberResponse {
  userId: string;
  email: string;
  displayName: string;
  role: string;
  joinedAt: string;
}

/** Providers */
export interface CreateCredentialRequest {
  provider: string;
  displayName: string;
  apiKey: string;
}

export interface CredentialResponse {
  id: string;
  provider: string;
  displayName: string;
  createdAt: string;
}

/** Agents */
export interface CreateAgentRequest {
  name: string;
  description?: string;
  model: string;
  systemPrompt: string;
  providerCredentialId: string;
  temperature?: number;
  maxTokens?: number;
}

export interface UpdateAgentRequest {
  name?: string;
  description?: string;
  model?: string;
  systemPrompt?: string;
  providerCredentialId?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface AgentResponse {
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

export interface AgentTestRequest {
  input: string;
}

export interface AgentTestResponse {
  output: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
}

/** Workflows */
export interface CreateWorkflowRequest {
  name: string;
  description?: string;
}

export interface UpdateWorkflowRequest {
  name?: string;
  description?: string;
}

export interface WorkflowResponse {
  id: string;
  name: string;
  description: string | null;
  status: string;
  latestVersion: number | null;
  latestPublishedVersion: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface NodeInput {
  key: string;
  type: string;
  label?: string;
  positionX?: number;
  positionY?: number;
  config?: Record<string, unknown>;
}

export interface EdgeInput {
  source: string;
  target: string;
  condition?: Record<string, unknown>;
}

export interface CreateVersionRequest {
  publish: boolean;
  nodes: NodeInput[];
  edges: EdgeInput[];
}

export interface VersionSummary {
  id: string;
  versionNumber: number;
  publishedAt: string | null;
  createdAt: string;
}

export interface NodeResponse {
  key: string;
  type: string;
  label: string | null;
  positionX: number;
  positionY: number;
  config: Record<string, unknown>;
}

export interface EdgeResponse {
  id: string;
  source: string;
  target: string;
  condition: Record<string, unknown> | null;
}

export interface VersionResponse {
  id: string;
  workflowId: string;
  versionNumber: number;
  publishedAt: string | null;
  createdAt: string;
  nodes: NodeResponse[];
  edges: EdgeResponse[];
}

/** Executions */
export interface StartExecutionRequest {
  versionId?: string;
  input?: Record<string, unknown>;
  idempotencyKey?: string;
}

export interface ExecutionSummary {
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

export interface NodeExecutionResponse {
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
}

export interface ExecutionResponse {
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
  nodes: NodeExecutionResponse[];
  approvals: ApprovalResponse[];
}

export interface ApprovalResponse {
  id: string;
  nodeKey: string;
  status: string;
  requestedPayload: Record<string, unknown> | null;
  decisionPayload: Record<string, unknown> | null;
  requestedAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

export interface ExecutionLogResponse {
  id: string;
  nodeExecutionId: string | null;
  level: string;
  eventType: string;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

/** Error */
export interface ApiError {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
}