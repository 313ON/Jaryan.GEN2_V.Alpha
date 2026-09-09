import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { spawn } from 'node:child_process';

const root = process.cwd();
const failures = [];

async function filesUnder(directory) {
  const result = [];
  async function visit(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      if (['node_modules', 'dist', '.next', '.git', '.tmp'].includes(entry.name)) {
        continue;
      }
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        await visit(path);
      } else {
        result.push(path);
      }
    }
  }
  await visit(directory);
  return result;
}

function check(condition, message) {
  if (!condition) failures.push(message);
}

async function runNodeCheck(path) {
  await new Promise((resolve) => {
    const child = spawn(process.execPath, ['--check', path], { stdio: 'pipe' });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('close', (code) => {
      if (code !== 0) {
        failures.push(`${relative(root, path)}: ${stderr.trim() || 'JavaScript syntax check failed'}`);
      }
      resolve();
    });
  });
}

const sourceFiles = await filesUnder(join(root, 'packages'));
sourceFiles.push(...await filesUnder(join(root, 'apps')));
const scriptFiles = await filesUnder(join(root, 'scripts'));

for (const path of [...sourceFiles, ...scriptFiles]) {
  if (path.endsWith('.mjs') || path.endsWith('.js')) await runNodeCheck(path);
}

const domainFiles = sourceFiles.filter((path) => path.includes(`${sep}packages${sep}shared-domain${sep}src${sep}`));
for (const path of domainFiles) {
  const source = await readFile(path, 'utf8');
  check(!/from\s+['"]node:|require\(['"]node:|from\s+['"](?:fs|crypto|path|os)['"]|process\.env|@prisma\//.test(source),
    `${relative(root, path)}: shared-domain must remain framework, Node, environment, and persistence independent`);
}

const webFiles = sourceFiles.filter((path) => path.includes(`${sep}apps${sep}web${sep}`));
for (const path of webFiles) {
  const source = await readFile(path, 'utf8');
  check(!/@prisma\/|from\s+['"](?:@jaryan\/shared-infrastructure|prisma)['"]/.test(source),
    `${relative(root, path)}: web presentation code must not import persistence infrastructure`);
}

const lifecycle = {
  'packages/shared-domain/package.json': ['build', 'typecheck', 'test'],
  'packages/shared-application/package.json': ['build', 'typecheck', 'test'],
  'packages/shared-infrastructure/package.json': ['build', 'typecheck', 'test'],
  'packages/shared-knowledge/package.json': ['typecheck', 'test'],
  'apps/api/package.json': ['build', 'typecheck', 'test', 'start'],
  'apps/web/package.json': ['build', 'typecheck', 'test', 'start'],
};

for (const [file, scripts] of Object.entries(lifecycle)) {
  const packageJson = JSON.parse(await readFile(join(root, file), 'utf8'));
  for (const script of scripts) check(typeof packageJson.scripts?.[script] === 'string', `${file}: missing deliberate ${script} lifecycle`);
}

if (failures.length) {
  console.error(`Lint failed with ${failures.length} issue(s):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`Lint passed: ${sourceFiles.length} source files checked, boundary rules enforced, lifecycle metadata valid.`);
}
