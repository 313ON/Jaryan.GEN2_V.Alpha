# Local HTTP contract

Use `http://127.0.0.1:4317`. POST JSON objects with matching Origin and Content-Type application/json. Preserve the jaryan cookie. Successful JSON requests return 200. Error envelope: {code,error} with a Persian message. 401 invalid session, 403 insufficient role or origin, 404 absent/inaccessible, 409 stale/conflicting identity, 422 invalid domain input, 503 store unavailable. GET /health checks the selected store. GET /demo switches an anonymous client to the training project and redirects.

| Route | Input / behavior |
| --- | --- |
| GET /api/session | user or null, organizations, projects, demo |
| POST /api/register | name, email, password (12–256), organization, project |
| POST /api/login, /api/logout | email and password; empty object on logout |
| POST /api/profile, /api/password | name; currentPassword and password |
| POST /api/organizations, /api/projects | name; orgId and name |
| POST /api/{organizations or projects}/:id/rename | name and expected version |
| POST /api/projects/:pid/members | email, previous (null or current role), role (admin, engineer, viewer, remove) |
| GET /api/projects/:pid | project, members, current records with context, project audit |
| POST /api/projects/:pid/records | kind, code, title, data, reason |
| GET or POST /api/projects/:pid/records/:id | history newest first; POST full editable data, title, reason, expected version |
| POST …/:id/review | expected version, status, reason |
| GET …/:id/verify?version=N | valid, hash, details; replays through N |
| GET …/:id/export?version=N | verified document only, UTF-8 text attachment |

References are objects with id and version. Codes start with an uppercase Latin letter and use 2–40 uppercase letters, digits, periods, underscores or hyphens. New links require current heads. Never submit calculated or authority fields in data.

| Kind | Data fields | Status or review |
| --- | --- | --- |
| asset | category, location, optional identityReference, parent or null, lifecycle | planned, active, retired; no reversal |
| model | asset, modelType, properties (1–100 scalars), geometry (optional string) | valid |
| calculation | V1: scalar metre values. V2: model, definition, radius and height quantities (`{value,unit:'m'}`), uncertainty quantity (`{value,unit:'%'}`), plus innerRadius for annulus or thickness and courseHeight for dome | computed, uncertain, failed; every definition remains preliminary |
| source | origin (field, internal, external), purpose (`field-record`, `reference`, `knowledge-package`), content, optional locator and expectedHash | unverified |
| evidence | target, source label, optional sourceRef, classification (test, reference, field), content, confidence (% or null), optional expectedHash | unknown → validated or disputed; new validation requires sourceRef and positive confidence |
| knowledge | source label, origin (internal or external), claim, optional packageRef, evidence and conflict (nullable) | unknown → trusted or disputed; new trust requires a pinned knowledge-package source and validated evidence |
| decision | target, evidence, calculation, rationale | proposed → approved or rejected |
| document | source (any other kind) | generated |

Definitions: cylinder-volume@1/@2, annulus-volume@1/@2, dome-courses@1/@2. `@1` preserves the original scalar format. `@2` records explicit units, definition and implementation fingerprints, runtime identity and a calculation output ID. Outputs remain preliminary. A supplied asset `identityReference` is a project-scoped physical registry key; exact duplicates are rejected, while absence does not establish physical distinctness. See test/api.test.mjs and test/ui.test.mjs for end-to-end requests and UI contract checks.
