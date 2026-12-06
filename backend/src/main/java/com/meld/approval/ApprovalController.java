package com.meld.approval;

import com.meld.auth.MeldUserPrincipal;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Human approval endpoints per ARCHITECTURE.md §7 / ROADMAP.md M9.
 * Workspace scoping is part of the path so an approval cannot be decided from
 * outside the execution's workspace.
 */
@RestController
@RequestMapping("/api/v1/workspaces/{workspaceId}")
public class ApprovalController {

    private final ApprovalService approvals;

    public ApprovalController(ApprovalService approvals) {
        this.approvals = approvals;
    }

    @GetMapping("/executions/{executionId}/approvals")
    public List<ApprovalDtos.ApprovalResponse> list(
            @PathVariable UUID workspaceId,
            @PathVariable UUID executionId,
            Authentication authentication) {
        return approvals.list(currentUserId(authentication), workspaceId, executionId);
    }

    @PostMapping("/executions/{executionId}/approvals/{approvalId}/decision")
    public ApprovalDtos.ApprovalResponse decide(
            @PathVariable UUID workspaceId,
            @PathVariable UUID executionId,
            @PathVariable UUID approvalId,
            @Valid @RequestBody ApprovalDtos.DecisionRequest request,
            Authentication authentication) {
        return approvals.decide(currentUserId(authentication), workspaceId, executionId,
                approvalId, request);
    }

    private static UUID currentUserId(Authentication authentication) {
        return MeldUserPrincipal.current(authentication).getId();
    }
}
