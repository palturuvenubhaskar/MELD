package com.meld.approval;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

/**
 * Approval API DTOs per ARCHITECTURE.md §7 (P1/M9).
 */
public final class ApprovalDtos {

    private ApprovalDtos() {}

    public record DecisionRequest(
            @NotBlank @Size(max = 30) String decision,
            @Size(max = 2000) String comment
    ) {}

    public record ApprovalResponse(
            UUID id,
            String nodeKey,
            String status,
            JsonNode requestedPayload,
            JsonNode decisionPayload,
            Instant requestedAt,
            Instant decidedAt,
            UUID decidedBy
    ) {}
}
