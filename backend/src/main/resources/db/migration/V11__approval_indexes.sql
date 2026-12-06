-- V11: Approval query indexes (ROADMAP.md M9)
-- Source of truth: docs/DATABASE.md section 6

CREATE INDEX idx_approvals_execution_status
    ON approvals(execution_id, status);

CREATE INDEX idx_approvals_pending
    ON approvals(status, requested_at)
    WHERE status = 'PENDING';
