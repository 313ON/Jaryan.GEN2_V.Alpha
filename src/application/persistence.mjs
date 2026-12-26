const repositoryMethods = [
  'findUser', 'session', 'addUser', 'changeName', 'changePassword', 'endSession', 'endSessions',
  'beginSession', 'organizations', 'projects', 'project', 'addOrg', 'addOrgMember', 'addProject',
  'renameOrg', 'renameProject', 'lockOrganization', 'lockProject', 'members', 'setMember',
  'removeMember', 'releaseOrgMember', 'audit', 'events', 'heads', 'history', 'timeline', 'append'
]

function checkRepository(repo, mode) {
  for (const method of repositoryMethods) {
    if (typeof repo?.[method] !== 'function') {
      throw new TypeError(`Persistence ${mode} repository is missing ${method}().`)
    }
  }
  return repo
}

export function assertPersistencePort(port) {
  for (const method of ['read', 'write', 'healthy']) {
    if (typeof port?.[method] !== 'function') throw new TypeError(`Persistence port is missing ${method}().`)
  }
  return Object.freeze({
    read: work => port.read(tx => work(checkRepository(tx, 'read'))),
    write: work => port.write(tx => work(checkRepository(tx, 'write'))),
    healthy: () => port.healthy()
  })
}
