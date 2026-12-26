import test from 'node:test';
import assert from 'node:assert/strict';
import { derive, replay, editableData, digest, canonical, contextOf } from '../src/domain/index.mjs';

function write(kind, code, data, records = [], previous = null, review = null) {
  const metadata = {
    id: code.toLowerCase(), version: previous ? previous.version + 1 : 1, title: code, code, kind,
    actorId: 'author', actor: 'مهندس', reason: 'بازدید', at: '2026-01-01T00:00:00.000Z',
  };
  const record = { ...metadata, ...derive({ ...metadata, records, previous, review, data }) };
  return { ...record, hash: digest(canonical(record)) };
}

const revise = (previous, data, records) => write(previous.kind, previous.code, data, records, previous);
const review = (previous, status, records) => write(previous.kind, previous.code, previous.data, records, previous, status);
const ref = ({ id, version }) => ({ id, version });
const base = { category: 'گنبد', location: 'ایران', lifecycle: 'planned', parent: null };
const asset = write('asset', 'AS-01', base);
const modelData = { asset: ref(asset), modelType: 'پوسته', properties: { height: 4, material: null } };
const model = write('model', 'MD-01', modelData, [asset]);
const inputs = { model: ref(model), definition: 'cylinder-volume@1', radius: 2, height: 4, uncertainty: 0 };
const run = write('calculation', 'CL-01', inputs, [model]);
const context = [asset, model, run];
const material = { target: ref(run), source: 'بازدید ۱', classification: 'field', content: '  خاک\n', confidence: 90 };
const proof = write('evidence', 'EV-01', material, context);
const valid = review(proof, 'validated', context);
const proposition = { evidence: ref(valid), target: ref(asset), calculation: ref(run), rationale: 'مطابق مشاهده' };
const claim = { origin: 'external', source: 'گزارش', claim: 'آزمایشی', evidence: ref(valid) };

test('stable identity, lifecycle and version constraints', () => {
  assert.throws(() => write('asset', asset.code, base, [asset]), { code: 'IDENTITY_CONFLICT' });
  assert.throws(() => write('asset', asset.code, base, [{ ...asset, id: 'duplicate' }]), { code: 'DUPLICATE_CODE' });
  assert.throws(() => write('asset', 'NEW', base, [], asset), { code: 'IDENTITY_CONFLICT' });
  assert.throws(() => derive({ ...asset, version: 5, records: [], previous: asset }), { code: 'INVALID_VERSION' });
  assert.throws(() => write('asset', 'abc', base), { code: 'INVALID_CODE' });
  const retired = revise(asset, { ...base, lifecycle: 'retired' }, [asset]);
  assert.throws(() => revise(asset, base, [retired]), { code: 'IDENTITY_CONFLICT' });
  assert.throws(() => revise(retired, base, [retired]), { code: 'INVALID_LIFECYCLE' });
});

test('prevent multi-hop hierarchy cycles, stale versions and ambiguous heads', () => {
  const child = write('asset', 'AS-02', { ...base, parent: ref(asset) }, [asset]);
  const grandchild = write('asset', 'AS-03', { ...base, parent: ref(child) }, [asset, child]);
  assert.throws(() => revise(asset, { ...base, parent: ref(grandchild) }, [asset, child, grandchild]),
    { code: 'HIERARCHY_CYCLE' });
  const later = revise(asset, { ...base, location: 'شیراز' }, [asset]);
  assert.throws(() => write('model', 'M1', modelData, [later]), { code: 'STALE_REF' });
  assert.throws(() => write('model', 'M1', modelData, [asset, later]), { code: 'AMBIGUOUS' });
  assert.throws(() => write('model', 'M1', modelData), { code: 'MISSING_REF' });
});

test('geometry by itself does not qualify as a semantic model', () => {
  for (const properties of [{}, { x: {} }, { x: [] }, { x: Infinity }, { constructor: null }]) {
    assert.throws(() => write('model', 'M1', { ...modelData, geometry: 'model.ifc', properties }, [asset]));
  }
  assert.equal(model.data.properties.material, null);
});

const dome = { ...inputs, definition: 'dome-courses@1', radius: 5, height: 5, courseHeight: 3, thickness: 4 };

test('dome uses a partial last course and closes the inner radius at the crown', () => {
  const result = write('calculation', 'DOM-01', dome, [model]);
  const { courses, courseCount, bagLength, value, certified } = result.data;
  assert.equal(courseCount, 2);
  assert.deepEqual(courses.map(row => [row.index, row.z, row.height]), [[1, 1.5, 3], [2, 4, 2]]);
  assert.equal(courses[1].inner, 0);
  assert.ok(Math.abs(courses[1].volume - 18 * Math.PI) < 1e-12);
  assert.ok(Math.abs(bagLength - Math.PI * (Math.sqrt(91) - 1)) < 1e-12);
  assert.ok(Math.abs(value - Math.PI * (12 * (Math.sqrt(91) - 4) + 18)) < 1e-12);
  assert.equal(certified, false);
  assert.equal(replay(result, [model]), true);
  const changed = revise(result, { ...dome, thickness: 0.4 }, [model, result]);
  assert.notEqual(changed.data.fingerprint, result.data.fingerprint);
  assert.equal(replay(changed, [model, result], result), true);
  const altered = structuredClone(result);
  altered.data.courses[0].length++;
  assert.equal(replay(altered, [model]), false);
});

test('dome estimates bound work, reject mixed inputs, and avoid rounding-only extra courses', () => {
  const estimate = data => write('calculation', 'DOM-02', { ...dome, ...data }, [model]);
  assert.equal(estimate({ courseHeight: 0.01 }).data.courseCount, 500);
  assert.equal(estimate({ height: 2.1, courseHeight: 0.3 }).data.courseCount, 7);
  assert.equal(estimate({ courseHeight: 6, uncertainty: null }).status, 'uncertain');
  assert.throws(() => estimate({ courseHeight: 0.009 }), { code: 'COURSE_LIMIT' });
  for (const invalid of [{ thickness: NaN }, { courseHeight: Infinity }, { thickness: 0 }, { courseHeight: -1 },
    { thickness: Number.MIN_VALUE }, { innerRadius: 1 }, { courseCount: 2 }, { definition: 'cylinder-volume@1' }]) {
    assert.throws(() => estimate(invalid));
  }
});

test('stable calculation input, unique execution output, verifiable old revision', () => {
  const repeat = revise(run, inputs, [model, run]);
  assert.equal(run.data.value, 16 * Math.PI);
  assert.equal(run.data.certified, false);
  assert.equal(repeat.data.inputId, run.data.inputId);
  assert.equal(repeat.data.fingerprint, run.data.fingerprint);
  assert.notEqual(repeat.data.outputId, run.data.outputId);
  assert.equal(replay(repeat, [model, run], run), true);
  assert.equal(replay({ ...repeat, data: { ...repeat.data, value: 42 } }, [model, run], run), false);
  const changed = revise(model, { ...modelData, properties: { height: 3 } }, [asset, model]);
  assert.equal(replay(run, [changed]), false);
  assert.equal(replay(run, [model]), true);
  const other = revise(run, { ...inputs, model: ref(changed) }, [changed]);
  assert.notEqual(other.data.fingerprint, run.data.fingerprint);
});

test('invalid input, explicit failure and unknown uncertainty are distinct states', () => {
  const calc = data => write('calculation', 'C1', { ...inputs, ...data }, [model]);
  for (const invalid of [{ radius: 0 }, { height: '4' }, { uncertainty: -1 }, { value: 40 },
    { innerRadius: 1 }, { definition: 'invalid' }, { height: Infinity }, { uncertainty: 101 }]) {
    assert.throws(() => calc(invalid));
  }
  assert.equal(calc({ uncertainty: null }).status, 'uncertain');
  assert.equal(calc({ uncertainty: 5 }).status, 'uncertain');
  const annular = { definition: 'annulus-volume@1', innerRadius: 1 };
  assert.equal(calc(annular).data.value, 12 * Math.PI);
  const invalid = calc({ ...annular, innerRadius: 2 });
  assert.equal(invalid.status, 'failed');
  assert.equal(invalid.data.value, null);
  assert.equal(replay(invalid, [model]), true);
});

test('evidence preserves exact bytes and rejects forged hashes and validation edits', () => {
  const create = data => write('evidence', 'E1', { ...material, ...data }, context);
  assert.equal(proof.data.content, material.content);
  const hash = digest(material.content);
  assert.equal(create({ expectedHash: hash.toUpperCase() }).data.contentHash, hash);
  assert.throws(() => create({ expectedHash: digest(material.content.trim()) }), { code: 'HASH_MISMATCH' });
  assert.throws(() => create({ contentHash: hash }), { code: 'UNKNOWN_FIELD' });
  assert.throws(() => review(create({ confidence: null }), 'validated', context), { code: 'UNKNOWN_CONFIDENCE' });
  assert.throws(() => review(valid, 'disputed', context), { code: 'INVALID_REVIEW' });
  assert.throws(() => review({ ...proof, data: { ...proof.data, content: 'دستکاری' } }, 'validated', context),
    { code: 'PROVENANCE_MISMATCH' });
  assert.equal(replay(valid, context, proof), true);
  assert.equal(revise(valid, { ...material, source: 'بازدید بعدی' }, context).status, 'unknown');
});

test('decisions require the same exact engineering context, verified proof and successful execution', () => {
  const heads = [...context, valid];
  const proposal = write('decision', 'DC-01', proposition, heads);
  const approved = review(proposal, 'approved', heads);
  assert.equal(approved.status, 'approved');
  assert.equal(replay(approved, heads, proposal), true);
  const other = write('asset', 'AS-02', base);
  assert.throws(() => write('decision', 'DC-02', { ...proposition, target: ref(other) }, [...heads, other]),
    { code: 'WRONG_MODEL' });
  const pending = write('decision', 'DC-03', { ...proposition, evidence: ref(proof) }, [...context, proof]);
  assert.throws(() => review(pending, 'approved', [...context, proof]), { code: 'UNVERIFIED_EVIDENCE' });
  assert.equal(review(pending, 'rejected', [...context, proof]).status, 'rejected');
  const failed = write('calculation', run.code, { ...inputs, definition: 'annulus-volume@1', innerRadius: 3 }, [model]);
  assert.throws(() => review(proposal, 'approved', [failed, model, asset, valid]), { code: 'FAILED_CALCULATION' });
});

test('external knowledge enters untrusted; unresolved incoming or outgoing conflicts block trust', () => {
  const heads = [...context, valid];
  const unproven = write('knowledge', 'KN-01', { ...claim, evidence: null });
  assert.equal(unproven.status, 'unknown');
  assert.throws(() => review(unproven, 'trusted', []), { code: 'UNVERIFIED_EVIDENCE' });
  const item = write('knowledge', 'KN-02', claim, heads);
  const other = write('knowledge', 'KN-03', { ...claim, conflict: ref(item) }, [...heads, item]);
  const contested = [...heads, item, other];
  assert.throws(() => review(item, 'trusted', contested), { code: 'KNOWLEDGE_CONFLICT' });
  assert.throws(() => review(other, 'trusted', contested), { code: 'KNOWLEDGE_CONFLICT' });
  assert.equal(review(item, 'trusted', heads).status, 'trusted');
  assert.throws(() => review(item, 'trusted', [...context, proof]), { code: 'STALE_REF' });
  assert.throws(() => write('knowledge', 'KN-04', { ...claim, status: 'trusted' }, heads), { code: 'UNKNOWN_FIELD' });
});

test('document generation pins a single source and can reconstruct old content', () => {
  const report = write('document', 'DOC-01', { source: ref(valid) }, [valid]);
  assert.ok(report.data.content.includes(valid.hash));
  assert.equal(report.data.contentHash, digest(report.data.content));
  assert.equal(replay(report, [valid]), true);
  assert.equal(replay(report, [proof]), false);
  const next = revise(report, editableData(report), [valid]);
  assert.notEqual(report.data.contentHash, next.data.contentHash);
  assert.throws(() => write('document', 'DOC-02', { source: ref(report) }, [report]), { code: 'MISSING_REF' });
});

test('live context resolves transitive changes without rewriting historical trust', () => {
  const heads = [...context, valid];
  const item = write('knowledge', 'KN-02', claim, heads);
  const trusted = review(item, 'trusted', heads);
  const report = write('document', 'DOC-01', { source: ref(trusted) }, [trusted]);
  const all = [...heads, trusted, report];
  const snapshot = canonical(all);
  assert.equal(contextOf(report, all), 'current');
  const replacement = revise(asset, { ...base, location: 'شیراز' }, [asset]);
  const stale = [replacement, model, run, valid];
  assert.equal(contextOf(report, [...stale, trusted, report]), 'stale');
  assert.throws(() => review(item, 'trusted', stale), { code: 'STALE_CONTEXT' });
  const conflict = write('knowledge', 'KN-03', { ...claim, conflict: ref(trusted) }, all);
  assert.equal(contextOf(report, [...all, conflict]), 'conflicting');
  assert.equal(contextOf(trusted, [...all, conflict]), 'conflicting');
  assert.equal(contextOf(conflict, [...all, conflict]), 'conflicting');
  assert.equal(contextOf(trusted, [trusted, valid]), 'unknown');
  assert.equal(contextOf(report, [...all, asset]), 'unknown');
  assert.equal(canonical(all), snapshot);
  assert.equal(replay(trusted, heads, item), true);
});
