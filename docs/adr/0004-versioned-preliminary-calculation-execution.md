# ADR 0004 — Identified preliminary calculation execution

- Status: accepted for implementation
- Date: 2026-12-26

## Context

The three existing geometric estimates were deterministic and replayable, but their inputs were untyped scalar values and the persisted result did not identify the exact schema or runtime that produced it. The estimates have no verified engineering reference basis and must not be presented as certified methods.

## Decision

Keep the `@1` definitions and their exact historical serialization. Add `@2` definitions for the same three existing methods. Version 2 accepts only explicit quantities in metres and percent, validates dimensions and ranges, and records a fingerprint of each definition and its schemas. The implementation identity is derived from an engine name, a manually advanced implementation revision and the named algorithm. Runtime identity includes Node and V8 versions, platform, architecture and arithmetic/math profile. Input, execution and output identities are persisted with the result.

The `@2` formulas remain the existing cylinder, annulus and midpoint dome estimates; no additional engineering method or reference data is introduced. An unknown uncertainty remains unknown. A specified percentage is reported but not propagated. All outputs are marked preliminary and uncertified.

## Consequences

Replaying `@2` requires the runtime identified in the record. A runtime change can make old replay fail integrity verification unless that runtime remains available. A code change to an algorithm must advance the implementation revision and create a new calculation definition version where historical output could change. `@1` remains available for old revisions.

These identities improve reproducibility and auditability; they do not validate the engineering method, certify a design or replace review by a qualified engineer.
