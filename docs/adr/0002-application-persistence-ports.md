# ADR 0002 — Application persistence ports and PostgreSQL transaction adapter

- Status: accepted for implementation
- Date: 2026-12-26

## Context

The application already receives a read/write unit of work, but its interface was implicit and the unit-of-work constructor lived beside the SQL repository. PGlite serializes writes per local store, which protects version checks and revision ordinals. A multi-connection PostgreSQL deployment needs an equivalent invariant enforced by database row locks.

## Decision

`src/application/persistence.mjs` owns the runtime contract for a persistence port and its repository operations. `src/infra/repository.mjs` implements that repository for the existing PostgreSQL-compatible schema. `src/infra/postgres.mjs` adapts a node-postgres-compatible pool to the same unit of work. The domain remains unaware of all adapters.

PostgreSQL readers use repeatable-read, read-only transactions. Writers use read-committed transactions and set `synchronous_commit` to `on` before application work. Errors roll back and propagate; a connection whose rollback fails is released as damaged. The caller owns pool creation and shutdown lifecycle.

Application workflows lock an organization before organization-scoped project creation or rename, and lock a project before project rename, membership mutation, or engineering append. The project lock precedes authorization and head reads, so competing updates cannot both accept the same revision version and project ordinal. Existing optimistic version checks remain in place as a user-visible stale-edit response.

## Consequences

Local PGlite, its snapshot format, backup and recovery workflow remain the default. The new adapter is injectable but is not selected by startup configuration. This change does not provision a server, run schema migrations against one, or certify storage, failover, pool settings, or multi-host operation. Native PostgreSQL integration must be qualified against a real server before an operational deployment.

The application contract check runs at the HTTP composition boundary and before each repository callback. Adapter tests exercise transaction mode, commit, rollback, release, health and row-lock SQL without claiming real-server compatibility.
