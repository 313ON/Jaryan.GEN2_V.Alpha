export function resolveReleaseE2eDatabaseUrl(env = process.env) {
  const value = env.RELEASE_E2E_DATABASE_URL?.trim();
  if (!value) {
    throw new Error(
      'RELEASE_E2E_DATABASE_URL is required and must point to a disposable PostgreSQL test database. ' +
      'Release E2E refuses to run against the developer or production-like database.',
    );
  }

  const parsed = parsePostgresUrl(value, 'RELEASE_E2E_DATABASE_URL');
  const protectedTargets = [env.DATABASE_URL, env.PRISMA_DIRECT_TCP_URL]
    .filter(Boolean)
    .map((candidate) => normalizePostgresUrl(candidate));

  if (protectedTargets.includes(normalizePostgresUrl(value))) {
    throw new Error(
      'RELEASE_E2E_DATABASE_URL must differ from DATABASE_URL and PRISMA_DIRECT_TCP_URL; ' +
      'use a disposable isolated PostgreSQL database.',
    );
  }

  return { value, parsed };
}

export function parsePostgresUrl(value, variableName) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variableName} must be a valid PostgreSQL URL.`);
  }

  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) {
    throw new Error(`${variableName} must be a PostgreSQL TCP URL.`);
  }

  return {
    protocol: url.protocol,
    hostname: url.hostname,
    port: Number(url.port || 5432),
    database: decodeURIComponent(url.pathname.replace(/^\//, '')),
  };
}

function normalizePostgresUrl(value) {
  const url = new URL(value);
  url.password = '';
  url.search = '';
  url.hash = '';
  return url.toString();
}
