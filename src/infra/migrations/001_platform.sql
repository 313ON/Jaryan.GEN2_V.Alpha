CREATE TABLE users (
  id uuid PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE,
  credential text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (email=lower(email))
);
CREATE TABLE sessions (
  token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users,
  expires timestamptz NOT NULL
);
CREATE INDEX sessions_by_user ON sessions (user_id);
CREATE TABLE organizations (
  id uuid PRIMARY KEY, name text NOT NULL, version integer NOT NULL DEFAULT 1 CHECK (version>0)
);
CREATE TABLE org_members (
  org_id uuid REFERENCES organizations, user_id uuid REFERENCES users,
  role text NOT NULL CHECK (role IN ('owner','member')), PRIMARY KEY(org_id,user_id)
);
CREATE TABLE projects (
  id uuid PRIMARY KEY, org_id uuid NOT NULL REFERENCES organizations,
  name text NOT NULL, version integer NOT NULL DEFAULT 1 CHECK (version>0),
  UNIQUE(org_id,id), UNIQUE(org_id,name)
);
CREATE TABLE project_members (
  org_id uuid NOT NULL, project_id uuid NOT NULL, user_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('admin','engineer','viewer')),
  PRIMARY KEY(project_id,user_id),
  FOREIGN KEY(org_id,user_id) REFERENCES org_members,
  FOREIGN KEY(org_id,project_id) REFERENCES projects(org_id,id)
);
CREATE TABLE artifacts (
  id uuid PRIMARY KEY, project_id uuid NOT NULL REFERENCES projects,
  kind text NOT NULL CHECK (kind IN ('asset','model','calculation','evidence','knowledge','decision','document')),
  code text NOT NULL CHECK (code ~ '^[A-Z][A-Z0-9._-]{1,39}$'),
  owner_id uuid NOT NULL REFERENCES users,
  UNIQUE(project_id,code), UNIQUE(project_id,id)
);
CREATE TABLE revisions (
  project_id uuid, artifact_id uuid, version integer CHECK (version>0),
  ordinal integer NOT NULL CHECK (ordinal>0), title text NOT NULL,
  status text NOT NULL, payload jsonb NOT NULL, actor_id uuid NOT NULL REFERENCES users,
  actor text NOT NULL, recorded_at timestamptz NOT NULL, reason text NOT NULL,
  hash text NOT NULL, previous_hash text, previous_version integer,
  PRIMARY KEY(project_id,artifact_id,version), UNIQUE(project_id,ordinal),
  UNIQUE(project_id,artifact_id,version,hash),
  FOREIGN KEY(project_id,artifact_id) REFERENCES artifacts(project_id,id),
  FOREIGN KEY(project_id,artifact_id,previous_version,previous_hash)
    REFERENCES revisions(project_id,artifact_id,version,hash),
  CHECK ((version=1 AND previous_hash IS NULL AND previous_version IS NULL)
    OR (version>1 AND previous_version IS NOT NULL AND previous_version=version-1 AND previous_hash IS NOT NULL))
);
CREATE TABLE edges (
  project_id uuid, artifact_id uuid, version integer, position integer,
  relation text NOT NULL, target_id uuid NOT NULL, target_version integer NOT NULL,
  PRIMARY KEY(project_id,artifact_id,version,position),
  FOREIGN KEY(project_id,artifact_id,version) REFERENCES revisions(project_id,artifact_id,version),
  FOREIGN KEY(project_id,target_id,target_version) REFERENCES revisions(project_id,artifact_id,version),
  CHECK (artifact_id<>target_id OR target_version<version)
);
CREATE INDEX incoming ON edges(project_id,target_id,target_version);
CREATE TABLE audit (
  id uuid PRIMARY KEY, project_id uuid REFERENCES projects, org_id uuid REFERENCES organizations,
  actor_id uuid NOT NULL REFERENCES users, actor text NOT NULL,
  action text NOT NULL, target text NOT NULL, at timestamptz NOT NULL, detail jsonb NOT NULL,
  FOREIGN KEY(org_id,project_id) REFERENCES projects(org_id,id)
);
CREATE INDEX audit_project ON audit(project_id,at DESC);
CREATE FUNCTION preserve_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Historical records are immutable';
END;
$$;
CREATE TRIGGER artifact_frozen BEFORE UPDATE OR DELETE ON artifacts FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER history_frozen BEFORE UPDATE OR DELETE ON revisions FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER edges_frozen BEFORE UPDATE OR DELETE ON edges FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER audit_frozen BEFORE UPDATE OR DELETE ON audit FOR EACH ROW EXECUTE FUNCTION preserve_history();
