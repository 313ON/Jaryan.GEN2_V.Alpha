# Jaryan.Gen2 engineering maturity acceptance

Date: 2026-12-26

Scope: local evaluation maturity work P0–P7. This report distinguishes verified local behavior from work that would require an operational deployment.

## P0 — Baseline and preservation

- Inspected the delivered source, running application, tests, backup flow and existing release archive before changes.
- Created the local baseline commit `7ac92299095f2584da78525d1d8650cfa2081f4b` on `master`. No remote was configured.
- Kept a SHA-256 verified recovery copy of 43 application source files and retained the original `0.1.0` release ZIP without replacing it.
- Confirmed the local service starts and the original test suite passed before implementation.

## P1 — Architecture and persistence

- Made the persistence unit-of-work and repository contract explicit at the application boundary.
- Added a node-postgres-compatible adapter with repeatable-read read-only transactions, read-committed writes, synchronous commit, rollback and damaged-connection release behavior.
- Added organization and project row locks before the corresponding authorization, version and append operations.
- Kept PGlite as the selected local store and retained snapshot, backup and recovery behavior. Tests exercise adapter transaction semantics and row-lock SQL.
- No native PostgreSQL service was available. The adapter, server provisioning, schema migration path, failover, storage durability and multi-host behavior are not qualified for deployment.

## P2 — Identity and lifecycle

- Kept one artifact registry, permanent UUID identity, project-unique codes, append-only revisions and project-scoped version-pinned graph edges.
- Asset lifecycle remains monotonic (`planned` → `active` → `retired`); there is no destructive artifact deletion workflow.
- Added an optional physical registry reference. An exact duplicate within the same project is rejected while the project transaction is locked. Missing or different references remain unknown and do not prove physical distinctness.
- Domain and API tests cover duplicate codes, identity changes, lifecycle regression, stale links, cross-project isolation and competing updates.

## P3 — Evidence and provenance

- Added versioned source artifacts with origin, purpose, exact text, optional locator and SHA-256 content hash. A matching hash checks text integrity; it does not establish authenticity or truth.
- New evidence can pin a source revision. Validating new evidence requires that pin and confidence above zero. Evidence remains unknown until an authorized review.
- Historical evidence without a source pin retains its original replay format and cannot be used as newly validated evidence.
- API and domain tests cover exact text preservation, hash mismatch, missing provenance, review authority and historical replay.

## P4 — Calculation execution

- Retained `cylinder-volume@1`, `annulus-volume@1` and `dome-courses@1` serialization and replay. Added `@2` versions exposed in the existing Persian RTL form.
- V2 inputs require explicit metre and percent quantities. Results record schema and input fingerprints, implementation identity, Node/V8 environment identity, execution fingerprint and output ID.
- Unknown uncertainty stays unknown; entered uncertainty is reported but not propagated. Every calculation remains preliminary and uncertified. The dome method keeps its documented geometric assumptions and 500-course limit.
- Tests cover unit validation, repeatable V2 results, failure states, runtime provenance and unchanged V1 replay.
- Historical V2 replay requires the recorded runtime. Changing Node/V8 can prevent old replay unless that runtime remains available.

## P5 — Knowledge graph and reconstruction

- Continued using the existing single artifact registry and version-pinned graph. Live stale, conflicting and unknown context is derived without rewriting historical revisions.
- A source with purpose `knowledge-package` now supplies a stable package identity through its artifact ID, code and revision. New trusted knowledge must pin such a package and a validated evidence revision.
- External knowledge remains unknown until review; unresolved conflicts prevent trust. There is no automated external ingestion.
- Tests cover package identity, conflict blocking, transitive context, historical reconstruction and legacy knowledge replay. Existing demo knowledge is not rewritten and therefore still shows a missing package warning.

## P6 — Frontend workflows

- Preserved the existing product and Persian RTL visual language.
- Connected source purpose, package selection, evidence source links, asset registry references and V2 unit-bearing calculation inputs to backend fields.
- Forms prevent selecting a non-package source as a knowledge package and hide positive review choices when required evidence or package links are missing.
- UI contract tests cover calculation payload units, V1 compatibility and package selection. Browser inspection after restart confirmed the dashboard, V2 choices and inputs, source-purpose options and knowledge package fields. No browser records were submitted; the demo remained at 11 artifacts and 13 revisions. Browser console had no errors or warnings.

## P7 — Security and operations

- Retained loopback-only binding, same-origin write checks, strict session cookie settings, role checks, project scoping, bounded input, escaped output, structured request logs, health diagnostics, graceful shutdown, drive checks and snapshot integrity behavior.
- Existing integration coverage exercises authentication, authorization, concurrent project writes, service restart, backup restoration and restored-session revocation.
- The local service was relaunched on `127.0.0.1:4317`; `/health` returned `status: ok`, database `PostgreSQL · PGlite`, mode `local`, version `0.1.0`.
- Residual limits include no TLS beyond loopback, MFA, account recovery, independent audit signing, encrypted or off-device backups, remote monitoring, independent penetration testing, or real-PostgreSQL qualification. The historical dependency audit result in `docs/security.md` is not a current vulnerability scan.

## Acceptance boundary

The result is a tested, running local evaluation application. The available evidence does not establish shared operational service readiness or production readiness. Construction or design decisions still require an authoritative engineering method, reference data and qualified human review. The original release remains preserved; this local source update has not been published or pushed.

## Verification record

On 2026-12-26, `npm.cmd test` completed with 34 tests passed and zero failures. This includes loopback API, authentication and authorization, calculation, provenance, knowledge reconstruction, persistence transaction, restart, backup and recovery, plus UI contract tests. `git diff --check` passed. The post-restart health check returned `ok` on `127.0.0.1:4317`. The subsequent local implementation commit is in Git history after the baseline; no remote was added and nothing was pushed.
