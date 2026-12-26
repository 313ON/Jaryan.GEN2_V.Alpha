function recordFromRow({recorded_at,ordinal,...record}) {
  return {...record,at:new Date(recorded_at).toISOString()}
}

const projection = `SELECT artifact_id AS id, rev.project_id AS "projectId", kind, code,
  art.owner_id AS "ownerId", rev.version, title, status, payload AS data, actor,
  actor_id AS "actorId", recorded_at, reason, hash, previous_hash AS "previousHash", ordinal,
  coalesce((SELECT jsonb_agg(jsonb_build_object('id',target_id,'version',target_version,'type',relation) ORDER BY position)
    FROM edges WHERE (project_id,artifact_id,version)=(rev.project_id,rev.artifact_id,rev.version)), '[]'::jsonb) AS links
  FROM revisions rev JOIN artifacts art ON art.id=rev.artifact_id AND art.project_id=rev.project_id
  WHERE rev.project_id=$1`

export function repository(tx) {
  const rows = async (sql,...params) => (await tx.query(sql,params)).rows
  const one = async (...params) => (await rows(...params))[0] ?? null
  const projects = `SELECT id,name,projects.org_id AS "orgId",role,version FROM projects
    JOIN project_members ON project_id=id AND project_members.org_id=projects.org_id
    WHERE user_id=$1`
  return {
    findUser: email => one('SELECT id,name,email,credential FROM users WHERE email=$1',email),
    session: token => one(`SELECT id,name,email FROM users JOIN sessions ON user_id=id
      WHERE token_hash=$1 AND expires>now()`,token),
    addUser: ({id,name,email},credential) => rows('INSERT INTO users (id,name,email,credential) VALUES ($1,$2,$3,$4)',id,name,email,credential),
    changeName: (id,name) => rows('UPDATE users SET name=$2 WHERE id=$1',id,name),
    changePassword: (id,hash) => rows('UPDATE users SET credential=$2 WHERE id=$1',id,hash),
    endSession: token => rows('DELETE FROM sessions WHERE token_hash=$1 OR expires<=now()',token),
    endSessions: id => rows('DELETE FROM sessions WHERE user_id=$1',id),
    beginSession: (token,id) => rows("INSERT INTO sessions VALUES ($1,$2,now()+interval '8 hours')",token,id),
    organizations: uid => rows('SELECT id,name,role,version FROM organizations JOIN org_members ON org_id=id WHERE user_id=$1 ORDER BY name,id',uid),
    projects: uid => rows(projects+' ORDER BY name,id',uid),
    project: (uid,pid) => one(projects+' AND project_id=$2',uid,pid),
    addOrg: (id,name) => rows('INSERT INTO organizations(id,name) VALUES ($1,$2)',id,name),
    addOrgMember: (org,id,role) => rows('INSERT INTO org_members VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',org,id,role),
    addProject: (org,id,name) => rows('INSERT INTO projects(org_id,id,name) VALUES ($1,$2,$3)',org,id,name),
    lockOrganization: id => rows('SELECT id FROM organizations WHERE id=$1 FOR UPDATE',id),
    lockProject: id => rows('SELECT id FROM projects WHERE id=$1 FOR UPDATE',id),
    renameOrg: (id,name,version) => one('UPDATE organizations SET name=$2,version=version+1 WHERE id=$1 AND version=$3 RETURNING id',id,name,version),
    renameProject: (id,name,version) => one('UPDATE projects SET name=$2,version=version+1 WHERE id=$1 AND version=$3 RETURNING id',id,name,version),
    members: pid => rows('SELECT id,name,email,role FROM users JOIN project_members ON user_id=id WHERE project_id=$1 ORDER BY name,id',pid),
    setMember: (org,pid,uid,role) => rows(`INSERT INTO project_members VALUES ($1,$2,$3,$4)
      ON CONFLICT (project_id,user_id) DO UPDATE SET role=excluded.role`,org,pid,uid,role),
    removeMember: (pid,uid) => rows('DELETE FROM project_members WHERE project_id=$1 AND user_id=$2',pid,uid),
    releaseOrgMember: (org,uid) => rows(`DELETE FROM org_members WHERE org_id=$1 AND user_id=$2
      AND role='member' AND NOT EXISTS (SELECT 1 FROM project_members WHERE org_id=$1 AND user_id=$2)`,org,uid),
    audit: ({id,projectId,orgId,actor,action,target,at,detail}) => rows('INSERT INTO audit VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      id,projectId,orgId,actor.id,actor.name,action,target,at,JSON.stringify(detail)),
    events: pid => rows('SELECT id,actor,actor_id AS "actorId",action,target,at,detail FROM audit WHERE project_id=$1 ORDER BY at DESC,id',pid),
    async heads(pid,before=null) {
      const result = await rows(`SELECT DISTINCT ON (id) * FROM (${projection}
        AND ($2::integer IS NULL OR ordinal<$2)) AS versions ORDER BY id,version DESC`,pid,before)
      return result.sort((left,right)=>right.ordinal-left.ordinal).map(recordFromRow)
    },
    async history(pid,id) {
      return (await rows(projection+' AND artifact_id=$2 ORDER BY version DESC',pid,id)).map(recordFromRow)
    },
    async timeline(pid) {
      return (await rows(projection+' ORDER BY ordinal',pid)).map(recordFromRow)
    },
    async append(record) {
      const {projectId,id,kind,code,ownerId,version,title,status,data,actorId,actor,at,reason,hash,previousHash,links} = record
      if (version === 1) await rows('INSERT INTO artifacts VALUES ($1,$2,$3,$4,$5)',id,projectId,kind,code,ownerId)
      await rows(`INSERT INTO revisions (project_id,artifact_id,version,ordinal,title,status,payload,actor_id,actor,recorded_at,reason,hash,previous_hash,previous_version)
        VALUES ($1,$2,$3,(SELECT coalesce(max(ordinal),0)+1 FROM revisions WHERE project_id=$1),$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        projectId,id,version,title,status,JSON.stringify(data),actorId,actor,at,reason,hash,previousHash,version===1?null:version-1)
      for (const [index,link] of links.entries()) {
        await rows('INSERT INTO edges VALUES ($1,$2,$3,$4,$5,$6,$7)',projectId,id,version,index,link.type,link.id,link.version)
      }
    }
  }
}

export function unitOfWork(store) {
  return {
    read: handler=>store.read(tx=>handler(repository(tx))),
    write: handler=>store.write(tx=>handler(repository(tx))),
    healthy: ()=>store.healthy()
  }
}
