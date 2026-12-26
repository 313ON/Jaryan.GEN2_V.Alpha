# ADR 0003 — Versioned source provenance and knowledge packages

- Status: accepted for implementation
- Date: 2026-12-26

## Context

The registry already stores evidence, knowledge, decisions and documents as append-only artifact revisions with version-pinned graph edges. Evidence content had a digest, but a validated evidence revision could rely on only a free-text source label. A knowledge claim likewise had a free-text source label and no stable package revision.

## Decision

Use the existing artifact identity and revision model for sources and knowledge packages. A source records an origin (`field`, `internal` or `external`), a purpose (`field-record`, `reference` or `knowledge-package`), exact text, optional locator and SHA-256 hash. A source's artifact ID, code and revision identify the package snapshot. Source registration and hash matching do not certify authenticity.

New evidence revisions may pin `sourceRef` to a particular source revision. A new evidence validation requires a source pin and positive confidence. New knowledge revisions may pin `packageRef` to a source whose purpose is `knowledge-package`; a trust review requires that package pin and validated evidence. The existing graph stores those pins and historical reconstruction replays them. Manual import is the only ingestion path; no remote source is fetched or silently trusted.

## Consequences

The source, evidence and knowledge package all use one identity registry and one graph. Old evidence and knowledge revisions retain their original serialized shape and replay under their original rules. A new revision adopts the new provenance format. Existing stored data does not need rewriting.

Content hashes detect accidental or later content changes but do not prove authorship, authority, licensing or factual accuracy. A package can remain unverified while its claims remain unknown. Trust still requires an authorized project administrator and the existing conflict and live-context checks.
