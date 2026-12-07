package com.meld.approval;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.meld.common.exception.ApiException;
import com.meld.execution.Execution;
import com.meld.execution.ExecutionLog;
import com.meld.execution.ExecutionLogRepository;
import com.meld.execution.ExecutionRepository;
import com.meld.execution.ExecutionStatus;
import com.meld.execution.NodeExecution;
import com.meld.execution.NodeExecutionRepository;
import com.meld.execution.NodeStatus;
import com.meld.user.UserRepository;
import com.meld.workspace.WorkspaceAccessService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Human approval decisions per ROADMAP.md M9.
 *
 * <p>A paused execution is resumed by moving it back to {@code PENDING}; the
 * worker then skips the completed approval node like any other completed node.
 * Rejection fails the execution and the approval node without replaying it.
 */
@Service
public class ApprovalService {

    private static final Set<String> APPROVE = Set.of("APPROVE", "APPROVED");
    private static final Set<String> REJECT = Set.of("REJECT", "REJECTED");

    private final ExecutionRepository executions;
    private final NodeExecutionRepository nodeExecutions;
    private final ApprovalRepository approvals;
    private final ExecutionLogRepository logs;
    private final WorkspaceAccessService access;
    private final UserRepository users;
    private final ObjectMapper mapper;

    public ApprovalService(ExecutionRepository executions,
                           NodeExecutionRepository nodeExecutions,
                           ApprovalRepository approvals,
                           ExecutionLogRepository logs,
                           WorkspaceAccessService access,
                           UserRepository users,
                           ObjectMapper mapper) {
        this.executions = executions;
        this.nodeExecutions = nodeExecutions;
        this.approvals = approvals;
        this.logs = logs;
        this.access = access;
        this.users = users;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public List<ApprovalDtos.ApprovalResponse> list(UUID actorId, UUID workspaceId, UUID executionId) {
        access.requireMembership(workspaceId, actorId);
        Execution execution = requireExecution(workspaceId, executionId);
        return approvals.findByExecutionOrdered(execution).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public ApprovalDtos.ApprovalResponse decide(UUID actorId, UUID workspaceId, UUID executionId,
                                                UUID approvalId, ApprovalDtos.DecisionRequest request) {
        access.requireMembership(workspaceId, actorId);
        Execution execution = requireExecution(workspaceId, executionId);
        Approval approval = approvals.findForDecision(approvalId, executionId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,
                        "APPROVAL_NOT_FOUND", "Approval not found"));
        if (!"PENDING".equals(approval.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "APPROVAL_ALREADY_DECIDED",
                    "This approval has already been decided");
        }
        if (!ExecutionStatus.WAITING_FOR_APPROVAL.name().equals(execution.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "APPROVAL_NOT_PENDING",
                    "The execution is not waiting for an approval");
        }

        NodeExecution node = waitingNode(execution, approval.getNodeKey())
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "APPROVAL_NOT_PENDING",
                        "The approval node is not waiting for a decision"));

        String decision = request.decision().trim().toUpperCase(Locale.ROOT);
        boolean approved = APPROVE.contains(decision);
        if (!approved && !REJECT.contains(decision)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_APPROVAL_DECISION",
                    "Decision must be APPROVE or REJECT");
        }

        Instant now = Instant.now();
        String comment = request.comment() == null || request.comment().isBlank()
                ? null : request.comment().trim();

        approval.setStatus(approved ? "APPROVED" : "REJECTED");
        approval.setDecidedAt(now);
        approval.setDecidedBy(users.getReferenceById(actorId));
        approval.setDecisionPayload(decisionPayload(comment));

        ObjectNode nodeOutput = mapper.createObjectNode();
        nodeOutput.put("decision", approved ? "APPROVED" : "REJECTED");
        if (comment != null) {
            nodeOutput.put("comment", comment);
        }
        node.setOutput(nodeOutput.toString());
        node.setCompletedAt(now);
        if (approved) {
            node.setStatus(NodeStatus.COMPLETED.name());
            resume(execution, now);
            writeLog(execution, node.getId(), "INFO", "APPROVAL_APPROVED",
                    "Approval node '" + approval.getNodeKey() + "' approved");
            writeLog(execution, null, "INFO", "EXECUTION_RESUMED",
                    "The execution returned to the queue after approval");
        } else {
            node.setStatus(NodeStatus.FAILED.name());
            node.setErrorCode("EXECUTION_REJECTED");
            node.setErrorMessage("The approver rejected this request");
            reject(execution, now);
            writeLog(execution, node.getId(), "WARN", "APPROVAL_REJECTED",
                    "Approval node '" + approval.getNodeKey() + "' rejected");
            writeLog(execution, null, "WARN", "EXECUTION_FAILED",
                    "The execution stopped because an approval was rejected");
        }
        nodeExecutions.saveAndFlush(node);
        approvals.saveAndFlush(approval);
        executions.saveAndFlush(execution);
        return toResponse(approval);
    }

    private void resume(Execution execution, Instant now) {
        execution.setStatus(ExecutionStatus.PENDING.name());
        execution.setOutput(null);
        execution.setErrorCode(null);
        execution.setErrorMessage(null);
        execution.setCompletedAt(null);
        execution.setCancelRequestedAt(null);
        execution.setLeaseOwner(null);
        execution.setLeaseExpiresAt(null);
        execution.setHeartbeatAt(null);
        execution.setNextAttemptAt(null);
    }

    private void reject(Execution execution, Instant now) {
        execution.setStatus(ExecutionStatus.FAILED.name());
        execution.setErrorCode("EXECUTION_REJECTED");
        execution.setErrorMessage("The approving user rejected this request");
        execution.setCompletedAt(now);
        execution.setLeaseOwner(null);
        execution.setLeaseExpiresAt(null);
        execution.setHeartbeatAt(null);
        execution.setNextAttemptAt(null);
    }

    private java.util.Optional<NodeExecution> waitingNode(Execution execution, String nodeKey) {
        return nodeExecutions.findByExecutionAndNodeKey(execution, nodeKey).stream()
                .filter(node -> NodeStatus.WAITING_FOR_APPROVAL.name().equals(node.getStatus()))
                .reduce((first, second) -> second);
    }

    private String decisionPayload(String comment) {
        ObjectNode payload = mapper.createObjectNode();
        if (comment != null) {
            payload.put("comment", comment);
        }
        return payload.toString();
    }

    private Execution requireExecution(UUID workspaceId, UUID executionId) {
        return executions.findByIdAndWorkspaceId(executionId, workspaceId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,
                        "EXECUTION_NOT_FOUND", "Execution not found"));
    }

    private ApprovalDtos.ApprovalResponse toResponse(Approval approval) {
        return new ApprovalDtos.ApprovalResponse(
                approval.getId(),
                approval.getNodeKey(),
                approval.getStatus(),
                readJson(approval.getRequestedPayload()),
                readJson(approval.getDecisionPayload()),
                approval.getRequestedAt(),
                approval.getDecidedAt(),
                approval.getDecidedBy() == null ? null : approval.getDecidedBy().getId());
    }

    private JsonNode readJson(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return mapper.readTree(value);
        } catch (Exception ex) {
            return mapper.getNodeFactory().textNode(value);
        }
    }

    private void writeLog(Execution execution, UUID nodeExecutionId, String level,
                          String eventType, String message) {
        ExecutionLog entry = new ExecutionLog(UUID.randomUUID(), execution, level, eventType, message);
        entry.setNodeExecutionId(nodeExecutionId);
        logs.save(entry);
    }
}
