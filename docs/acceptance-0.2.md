# 0.2.0 · Workstation acceptance · 2026-12-26

Baseline master 765174a, Windows x64, Node 22.23.2. The original ZIP and two pre-upgrade checkpoints are retained outside the repository. No change to V1/V2 methods, table manifest or checkpoint format. New records in the shared demonstration project are synthetic. The project has no configured lint/typecheck command. npm.cmd test: 60 passed, 0 failed, 0 skipped. The tests include isolated PGlite projects, API authorization, old history, recovery, new demo snapshot restoration and verified report reconstruction.

| Capability | Status | Scope and evidence |
| --- | --- | --- |
| Existing Persian registry, revision links and history | IMPLEMENTED AND VERIFIED | Browser and API; prior records present after upgrade, legacy document replay, account boundaries. |
| Dome design and quantities | PRELIMINARY ENGINEERING | WebGL viewport, section and diameter/radius synchronized in browser. Demo 7→8 m changed material volume 28.007→32.4575 m³ without saving. Geometry, cuts and OBJ checked by tests. No stability check. |
| Alternative cameras, measurement, selection and Canvas fallback | IMPLEMENTED BUT NOT FULLY VERIFIED | Present in the editor; not all interactions or GPU/device combinations exercised. |
| Survey and site map | IMPLEMENTED AND VERIFIED | Offline local grid, area and perimeter, marker and borehole links; automated transformation, boundary and GeoJSON tests. Local horizontal approximation only. |
| Geotechnical registry | IMPLEMENTED AND VERIFIED | Depth and sample validation, method, units, source, profile and limited attachment handling. Test inputs remain unverified observations. |
| Climate sample | DEMO DATA ONLY | Built-in seasonal fixture; saved series and its dependent energy case are marked synthetic. |
| Station import and climate summaries | IMPLEMENTED BUT NOT FULLY VERIFIED | UTC entry and seasonal statistics, missing hours and circular wind checks. No real station feed verified. |
| Weather service | PROVIDER NOT CONNECTED | Opt-in Open-Meteo adapter; fixture tests for units, outage, cache and authorization boundaries. No live provider qualification. |
| Shell heat transmission | PRELIMINARY ENGINEERING | Analytical test and browser check: demo 0.05→0.10 m insulation changed insulated loss 886.084→513.78 W. No whole-building certification. |
| Activity, resources and workforce | IMPLEMENTED AND VERIFIED | Gantt shown in browser. Automated WBS, dependency, calendar, scenario, logs, productivity and period checks. Forecast depends on project data. |
| Report generation, review room and PDF | IMPLEMENTED AND VERIFIED | Browser presentation and selection, nine-source demo report replayed and downloaded from PDF endpoint. Five rendered A4 pages inspected for Persian shaping, references and clipping. Installed Python and font helper required for PDF. |
| Local assistant | IMPLEMENTED AND VERIFIED | Project search and cited explanations in browser. Automated guidance, revisions, verification and read-only proposals. No language model connected. |
| Downstream impact | IMPLEMENTED AND VERIFIED | Dome edits affect energy, activity and report. Tests reject missing impact acknowledgment, retain previous reports and flag stale context. Recalculation and acceptance are explicit. |
| External PostgreSQL deployment | IMPLEMENTED BUT NOT FULLY VERIFIED | Pool contract tested; no live server qualification. |
| Advanced extensions | NOT IMPLEMENTED | IFC authoring, external terrain/raster tiles, structural or foundation verification, full dynamic solar/HVAC analysis, automated critical path, report signing and generative AI. |

See README and the discipline guides for reproduction. Scope is local engineering review; a successful replay verifies integrity and deterministic reconstruction, not engineering approval.
