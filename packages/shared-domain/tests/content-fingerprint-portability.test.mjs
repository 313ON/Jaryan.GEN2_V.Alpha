import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { contentFingerprint, stableSerialize } from '../dist/index.js';

test('content fingerprints retain SHA-256 compatibility without Node imports in the domain', async () => {
  const source = await readFile(new URL('../src/engineering/content-fingerprint.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:crypto/);

  const payload = { nested: ['Jaryan', 42, true], value: 'portable' };
  const expected = createHash('sha256').update(stableSerialize(payload), 'utf8').digest('hex');
  assert.equal(contentFingerprint(payload), expected);
});
