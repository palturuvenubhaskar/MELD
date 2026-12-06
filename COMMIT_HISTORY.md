# MELD — Commit History & Sequential Push Log

This document records the commit history of the **MELD** repository and details the sequential push order executed to synchronize the local history to the remote GitHub repository at [`https://github.com/palturuvenubhaskar/MELD.git`](https://github.com/palturuvenubhaskar/MELD.git).

---

## Repository Overview

- **Remote URL**: `https://github.com/palturuvenubhaskar/MELD.git`
- **Primary Branch**: `main`
- **Current Milestone**: Milestone 8 (M8) Completed — Execution Center & Debugging
- **Next Milestone**: Milestone 9 (M9) — Advanced Nodes (condition, approval, retry policies)

---

## Chronological Commit Log & Push Sequence

The first 8 commits were pushed sequentially one-by-one from oldest to newest to
ensure a clean linear commit graph on `origin/main`. Commits 9–11 are local and
not yet pushed.

| Step | Commit Hash | Date | Author | Commit Message | Push Type |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | `66de4ad025` | 2026-11-17 | PALTURU VENUBHASKAR | `chore: initialize repository with specification docs and agent setup` | `forced update` (initial baseline) |
| **2** | `9425df200e` | 2026-11-17 | PALTURU VENUBHASKAR | `docs: adopt native PostgreSQL 16 for local development` | Fast-forward (`66de4ad..9425df2`) |
| **3** | `3fad08f512` | 2026-11-17 | PALTURU VENUBHASKAR | `docs: add setup and first-run guide` | Fast-forward (`9425df2..3fad08f`) |
| **4** | `6597be2351` | 2026-11-19 | PALTURU VENUBHASKAR | `feat(backend): add engine prototype, API foundation, and persistence` | Fast-forward (`3fad08f..6597be2`) |
| **5** | `2de0738019` | 2026-11-19 | PALTURU VENUBHASKAR | `feat(auth): add session auth and workspace tenancy (M4)` | Fast-forward (`6597be2..2de0738`) |
| **6** | `29290352e8` | 2026-11-19 | PALTURU VENUBHASKAR | `feat(provider): add credential encryption and agent management (M5)` | Fast-forward (`2de0738..2929035`) |
| **7** | `3aa9808389` | 2026-11-23 | PALTURU VENUBHASKAR | `feat(workflow): add immutable versions, durable execution and tool egress (M6)` | Fast-forward (`2929035..3aa9808`) |
| **8** | `9f2c5d31be` | 2026-11-23 | PALTURU VENUBHASKAR | `docs: update AGENTS.md phase + skills, SETUP.md checklist` | Fast-forward & Upstream Set (`3aa9808..9f2c5d3`) |
| **9** | `6e39bf9` | 2026-12-06 | PALTURU VENUBHASKAR | `feat(execution): add safe retry and execution center API (M8)` | local (not pushed) |
| **10** | `aaa69f5` | 2026-12-06 | PALTURU VENUBHASKAR | `feat(frontend): add React app, workflow builder and execution center (M7-M8)` | local (not pushed) |
| **11** | *(this commit)* | 2026-12-06 | PALTURU VENUBHASKAR | `docs: add README and refresh commit history` | local (not pushed) |

---

## Detailed Commit Breakdown

### 1. `66de4ad` — Specification Docs & Agent Setup
- **Scope**: Repository initialization & core contract definition (Milestone 0).
- **Key Changes**:
  - Established contract documentation in `docs/`: `PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `PLAN.md`, `ROADMAP.md`, `RULES.md`, and `TEST.md`.
  - Configured git attributes (`.gitattributes`) and repository ignore rules (`.gitignore`).
  - Added project documentation skill `.opencode/skills/meld-docs/SKILL.md`.
  - Defined developer instructions and rules in `AGENTS.md`.

### 2. `9425df2` — Native PostgreSQL 16 Support
- **Scope**: Local developer environment & tooling.
- **Key Changes**:
  - Adopted native Windows PostgreSQL 16 service configuration (`postgresql-x64-16`) on `localhost:5432` for `meld` and `meld_test` databases.
  - Updated environment template and documentation to remove Docker dependency for local development.

### 3. `3fad08f` — Setup and First-Run Guide
- **Scope**: Developer onboarding documentation.
- **Key Changes**:
  - Added comprehensive `docs/SETUP.md` with environment prerequisites, Java 21/Maven setup, database migrations, configuration profiles, and verification steps.

### 4. `6597be2` — Engine Prototype, API Foundation & Persistence
- **Scope**: Milestone 1 through Milestone 3.
- **Key Changes**:
  - Initialized Spring Boot 3 + Java 21 backend (`backend/pom.xml`, Maven wrapper).
  - Configured Flyway database migration pipeline (`V1__baseline.sql`).
  - Implemented initial REST API controllers, health endpoints, and database connection pooling.
  - Implemented unit and integration test framework pointing to `meld_test`.

### 5. `2de0738` — Session Auth and Workspace Tenancy (M4)
- **Scope**: Milestone 4 (Auth & Multi-Tenancy).
- **Key Changes**:
  - Implemented secure session-based cookie authentication with Spring Security.
  - Established workspace tenancy isolation rules in SQL and service layer (`workspace_id` contract).
  - Added workspace membership roles (`OWNER`, `MEMBER`).
  - Implemented cross-workspace denial test suite (`SEC-001` through `SEC-004`).

### 6. `2929035` — Credential Encryption and Agent Management (M5)
- **Scope**: Milestone 5 (AI Providers & Agents).
- **Key Changes**:
  - Implemented AES-256-GCM encryption for provider credentials using `MELD_CREDENTIAL_ENCRYPTION_KEY`.
  - Added support for multiple AI model providers (OpenRouter, OpenAI, Groq, Ollama).
  - Built agent configuration management and prompt templating.
  - Ensured credentials are never leaked via API responses or logs.

### 7. `3aa9808` — Immutable Versions, Durable Execution & Tool Egress (M6)
- **Scope**: Milestone 6 (Durable Workflows & Safe Egress).
- **Key Changes**:
  - Implemented immutable published workflow versions with configuration snapshotting.
  - Implemented durable execution engine using PostgreSQL queueing with `FOR UPDATE SKIP LOCKED` and lease heartbeats.
  - Built safe SSRF-protected tool egress client with strict IP blocking (loopback, RFC 1918, link-local, multicast, cloud metadata).
  - Added idempotency-key handling with request hashing, and `OUTCOME_UNKNOWN` semantics for uncertain non-idempotent tool calls.

### 8. `9f2c5d3` — Documentation Updates & Verification Checklist
- **Scope**: Milestone 6 closeout & Milestone 7 readiness.
- **Key Changes**:
  - Updated `AGENTS.md` with current backend status (M6 complete) and next frontend focus (M7).
  - Updated `docs/SETUP.md` checklist and developer guidance.
  - Configured upstream git branch tracking to `origin/main`.

### 9. `6e39bf9` — Safe Retry and Execution Center API (M8)
- **Scope**: Milestone 8 (debugging contract).
- **Key Changes**:
  - Added `POST /workspaces/{workspaceId}/executions/{executionId}/retry`.
  - Retry re-queues only `FAILED` executions (`EXECUTION_NOT_RETRYABLE`, `409`) and refuses runs with an `OUTCOME_UNKNOWN` node (`OUTCOME_UNKNOWN_NOT_RETRYABLE`, `409`); the worker resumes from the first node without a saved output, so completed nodes are not replayed.
  - Rejects a `json_transform` tool node without a non-empty mapping object at version-save time.
  - Updated `AGENTS.md`, `ARCHITECTURE.md`, `DATABASE.md`, `ROADMAP.md`, `SETUP.md` and `TEST.md`; added retry coverage to `ExecutionApiTest`, `ExecutionWorkerTest` and `WorkflowApiTest`.

### 10. `aaa69f5` — React Application, Workflow Builder and Execution Center (M7–M8)
- **Scope**: Milestone 7 and the M8 frontend.
- **Key Changes**:
  - Added the Vite + React 19 + TypeScript + Tailwind application (39 files).
  - Session auth and registration, workspace switcher, dashboard.
  - Agent list and Agent Studio with a live test console; provider credential management in Settings.
  - React Flow workflow canvas with agent/tool/output nodes, validation and publish.
  - Execution Center: paged history, detail with per-node state, attempts, logs, polling, cooperative cancel and retry.
  - Added `nodeConfig` contract tests, `SettingsPage`, `LoadingScreen` tests, and ignored the `vite.config.js`/`.d.ts` copies emitted by `tsc -b`.

### 11. *(this commit)* — README and History Refresh
- **Scope**: Repository hygiene.
- **Key Changes**:
  - Added the root `README.md` (purpose, status, stack, layout, quick start, checks, ground rules).
  - Updated this history with commits 9–11 and corrected earlier entries (roles `OWNER`/`MEMBER`, provider list, `V1__baseline.sql`, retry vs. idempotency in M6).

---

## Verification & Status

The first eleven commits are recorded above; later cleanup commits are visible
with `git log --oneline`. Everything after `9f2c5d3` is local until `main` is
pushed to `origin`.

To verify the synchronization status locally at any time, run:

```bash
# Check remote configuration
git remote -v

# Verify branch status and tracking
git status

# Inspect full commit log
git log --graph --pretty=format:"%h - %an, %ad (%cr)%d : %s" --date=short
```
