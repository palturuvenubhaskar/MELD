# MELD

**Orchestrate intelligence. Automate everything.**

MELD is a developer-first platform for building, running and debugging AI
workflows. Configure reusable **agents**, compose them into **workflows** on a
visual canvas, execute them durably, and inspect every step in the
**Execution Center**.

The contract lives in `docs/` — start with `docs/PRD.md` and
`docs/ARCHITECTURE.md`. `docs/SETUP.md` is the first-run guide.

## Status

| Area | State |
|---|---|
| Backend | M6 complete (auth, workspaces, providers, agents, immutable workflow versions, durable execution, tool egress) plus the M8 safe-retry endpoint |
| Frontend | M7–M8 complete: auth, agents, visual builder, Execution Center (history, detail, logs, cancel, retry) |
| Next | M9 (condition/approval nodes, retry policies), M10 (scheduling, MCP), M11 (CI, deployment, hardening) |

Known limitations are listed in `docs/ARCHITECTURE.md` and the open items in
`docs/ROADMAP.md`; the private-beta checklist is `docs/TEST.md` §10.

## Stack

- **Backend:** Java 21, Spring Boot 3, Maven, PostgreSQL 16 + Flyway
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Flow (`@xyflow/react`)
- **Shape:** modular monolith; PostgreSQL is the queue and the source of truth

## Repository layout

```text
backend/            Spring Boot API, engine, migrations, tests
frontend/           React application (Vite)
docs/               product, architecture, database, plan, rules and test contracts
.env.example        required environment keys (copy to .env; .env is gitignored)
```

## Quick start

Prerequisites: Java 21 (`JAVA_HOME`), Maven (or the wrapper), Node 24,
PostgreSQL 16 with the `meld` and `meld_test` databases. Details and verification
steps: `docs/SETUP.md`.

1. Create `.env` from `.env.example` and fill in the database password and a
   base64 32-byte `MELD_CREDENTIAL_ENCRYPTION_KEY`. Do not commit it.

2. Start the backend (Spring does **not** read `.env`):

   ```powershell
   Get-Content .env | Where-Object { $_ -match '^[A-Za-z_][A-Za-z0-9_]*=' } |
       ForEach-Object { $k,$v = $_ -split '=',2; Set-Item -Path "env:$k" -Value $v }
   cd backend
   ./mvnw spring-boot:run
   ```

3. Start the frontend:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

Open http://localhost:5173 (Vite proxies `/api` to http://localhost:8080).
Health: http://localhost:8080/actuator/health.

## Tests and checks

```powershell
# backend - uses meld_test only; export .env first (see docs/SETUP.md)
cd backend; ./mvnw test

# frontend
cd frontend; npm test; npm run lint; npm run build
```

## Ground rules (short version)

- Tenant isolation is a database contract: every workspace-owned row carries
  `workspace_id` and cross-workspace references are rejected by composite FKs.
- Provider secrets are encrypted at rest and never returned to the browser or
  written to logs.
- Published workflow versions are immutable; edits create a new version.
- Execution is at-least-once, cancellation is cooperative at node boundaries,
  and an uncertain external outcome becomes `OUTCOME_UNKNOWN` — never
  auto-retried.
- Migrations are Flyway-only; Hibernate never emits DDL.

Full rules: `docs/RULES.md`. Contribution protocol for agents: `AGENTS.md`.
