-- V12: Configurable retry backoff (ROADMAP.md M9)
-- A retryable node failure re-queues the execution after this instant.
-- Source of truth: docs/DATABASE.md section 5.

ALTER TABLE executions
    ADD COLUMN next_attempt_at TIMESTAMPTZ;

CREATE INDEX idx_executions_retry_due
    ON executions(status, next_attempt_at, created_at);
