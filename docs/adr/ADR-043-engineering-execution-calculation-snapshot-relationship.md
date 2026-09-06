# ADR-043: Engineering Execution and Durable Calculation Snapshot Relationship

**Status:** Accepted — 2026-09-06

## Decision

`EngineeringExecutionSnapshot` and `DurableCalculationSnapshot` remain distinct
immutable snapshots.

An engineering execution may reference zero or more durable calculation
snapshots:

```text
EngineeringExecutionSnapshot 1 ──── 0..N ──── DurableCalculationSnapshot
```

Each durable calculation snapshot produced by an engineering execution carries
an immutable typed `ENGINEERING_EXECUTION_SNAPSHOT` origin reference containing
the project scope and execution identifier. The existing canonical
`CALCULATION` artifact identity remains the calculation identity authority.

`EngineeringExecutionSnapshot` is not independently persisted at this stage.
`DurableCalculationSnapshot` remains the sole durable historical calculation
boundary and existing append-only persistence semantics are unchanged.

Relationship reconstruction is exact and pinned by project scope, snapshot
identity, calculation identity, and durable snapshot fingerprint. Missing or
mismatched references remain unresolved. No latest/current definition,
evidence, authority, graph, or project state may be used as fallback.

## Invariants

- No second engineering identity authority is introduced.
- No calculation-like identity is created for an execution.
- `KnowledgeGraph` remains the sole canonical graph authority.
- No execution graph, execution persistence store, evidence registry, or trust
  engine is introduced.
- Validation, evidence, fulfillment, sufficiency, approval, authority, and
  trust remain separate semantics.
- Execution and durable calculation access remain project-scoped through the
  existing authorization boundary.
