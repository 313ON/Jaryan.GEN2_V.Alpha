import { asset, model } from './models.mjs';
import { calculate } from './calculation.mjs';
import { decision, document, evidence, knowledge, source } from './provenance.mjs';
import { canonical, check, digest, fields, resolver, same, text } from './validation.mjs';
import { domeType } from './dome.mjs';
import { siteType, boreholeType } from './site.mjs';
import { energyType, weatherType } from './climate.mjs';
import { activityType } from './planning.mjs';
import { reportType } from './report.mjs';
export { canonical, digest } from './validation.mjs';

const studies = { dome:domeType, site:siteType, borehole:boreholeType, weather:weatherType, energy:energyType, activity:activityType };
const types = {
  ...studies, report:reportType,
  asset: { build: asset, keys: ['category', 'location', 'identityReference', 'parent', 'lifecycle'] },
  model: { build: model, keys: ['asset', 'modelType', 'properties', 'geometry'] },
  calculation: {
    build: calculate,
    keys: ['model', 'definition', 'radius', 'height', 'innerRadius', 'uncertainty', 'thickness', 'courseHeight'],
  },
  evidence: {
    build: evidence, keys: ['target', 'source', 'sourceRef', 'provenanceVersion', 'classification', 'content', 'confidence', 'expectedHash'],
    from: 'unknown', reviews: ['validated', 'disputed'],
  },
  source: { build: source, keys: ['origin', 'purpose', 'locator', 'content', 'expectedHash'] },
  decision: {
    build: decision, keys: ['target', 'evidence', 'calculation', 'rationale', 'study'],
    from: 'proposed', reviews: ['approved', 'rejected'],
  },
  knowledge: {
    build: knowledge, keys: ['source', 'claim', 'origin', 'packageRef', 'knowledgeVersion', 'evidence', 'conflict'],
    from: 'unknown', reviews: ['trusted', 'disputed'],
  },
  document: { build: document, keys: ['source'] },
};

export function editableData(record) {
  return Object.fromEntries(types[record.kind].keys.filter(key => Object.hasOwn(record.data, key))
    .map(key => [key, record.data[key]]));
}

export function contextOf(record, heads) {
  const byId = new Map();
  const conflicts = new Set();
  for (const head of heads) {
    if (byId.has(head.id)) return 'unknown';
    byId.set(head.id, head);
    if (head.kind === 'knowledge' && head.status !== 'disputed' && head.data.conflict) {
      conflicts.add(head.id);
      conflicts.add(head.data.conflict.id);
    }
  }
  const pending = [record];
  const visited = new Set();
  let result = 'current';
  while (pending.length) {
    const ref = pending.pop();
    const current = byId.get(ref.id);
    if (!current || !Array.isArray(current.links)) {
      result = 'unknown';
      continue;
    }
    if (!same(current, ref)) {
      if (result !== 'unknown') result = 'stale';
      continue;
    }
    if (conflicts.has(current.id)) return 'conflicting';
    if (visited.has(current.id)) continue;
    visited.add(current.id);
    pending.push(...current.links);
  }
  return result;
}

export function derive({
  kind, data, records, previous = null, review = null, actorId, id, version, title, code,
  legacyEvidence = false, legacyKnowledge = false, at, projectId, projectName,
}) {
  check(typeof kind === 'string' && Object.hasOwn(types, kind), 'UNKNOWN_KIND', 'نوع رکورد معتبر نیست.');
  check(typeof code === 'string' && /^[A-Z][A-Z0-9._-]{1,39}$/.test(code), 'INVALID_CODE',
    'کد باید با حرف لاتین بزرگ شروع شود و شامل ۲ تا ۴۰ نویسهٔ مجاز باشد.');
  check(typeof id === 'string' && id.trim() && typeof actorId === 'string' && actorId.trim(),
    'MISSING_IDENTITY', 'شناسهٔ رکورد و اقدام‌کننده الزامی است.');
  check(Number.isSafeInteger(version) && version === (previous ? previous.version + 1 : 1),
    'INVALID_VERSION', 'شمارهٔ بازنگری با سوابق تطابق ندارد.', 409);
  check(!previous || (previous.id === id && previous.kind === kind && previous.code === code),
    'IDENTITY_CONFLICT', 'شناسه، نوع و کد رکورد قابل تغییر نیست.', 409);
  check(!records.some(record => record.code === code && record.id !== id),
    'DUPLICATE_CODE', 'این کد قبلاً در پروژه ثبت شده است.', 409);
  const label = text(title, 'عنوان');
  const type = types[kind];
  if (review !== null) {
    check(previous && previous.status === type.from && type.reviews?.includes(review),
      'INVALID_REVIEW', 'این تغییر وضعیت برای بازنگری فعلی مجاز نیست.', 409);
    check(label === previous.title && (data === undefined || canonical(data) === canonical(previous.data) ||
      canonical(data) === canonical(editableData(previous))), 'REVIEW_MUTATION',
    'در زمان بررسی، تغییر داده یا عنوان مجاز نیست.');
    data = editableData(previous);
  }
  fields(data, type.keys);
  const refs = resolver(records, id);
  const head = refs.byId.get(id);
  check(!head || (previous && same(head, previous) && head.hash === previous.hash),
    'IDENTITY_CONFLICT', 'شناسه قبلاً ثبت شده یا بازنگری مبنا دیگر جاری نیست.', 409);
  const result = type.build({ id, version, title: label, code, data, previous, review, legacyEvidence, legacyKnowledge,
    at, projectId, projectName, context: record => contextOf(record, records), ...refs });
  if (Object.hasOwn(studies, kind)) {
    const method = text(result.data.method, 'روش محاسبه');
    const inputs = editableData({kind, data:result.data});
    const sources = refs.links.map(link => ({...link, hash:refs.byId.get(link.id).hash ?? null}));
    const inputId = digest(canonical({method, inputs, sources}));
    const outputId = digest(canonical(result.data));
    result.data.execution = { inputId, outputId, id:digest(canonical({id, version, actorId, inputId, outputId})), certified:false };
  }
  if (review !== null) {
    check(canonical(result.data) === canonical(previous.data) && canonical(refs.links) === canonical(previous.links),
      'PROVENANCE_MISMATCH', 'محتوا یا ارجاع‌های بازنگری پیشین معتبر نیست.');
    if (['validated', 'approved', 'trusted'].includes(review)) {
      const snapshot = refs.byId.has(id) ? records : [...records, previous];
      check(contextOf(previous, snapshot) === 'current', 'STALE_CONTEXT',
        'ارجاع‌های وابسته ناقص، قدیمی یا در تعارض‌اند. بازنگری تازه‌ای ثبت کنید.', 409);
    }
  } else if (type.reviews?.includes(previous?.status)) {
    check(label !== previous.title || canonical(result.data) !== canonical(previous.data), 'UNCHANGED_REVIEW',
      'برای بازنگری رکورد بررسی‌شده باید عنوان یا محتوای آن تغییر کند.');
  }
  return { ...result, links: refs.links };
}

export function replay(record, records, previous = null) {
  try {
    const { kind, id, version, title, code, actorId, data, status, links } = record;
    const review = types[kind].reviews?.includes(status) ? status : null;
    const result = derive({
      kind, id, version, title, code, actorId, data: editableData(record), records, previous, review,
      at:record.at, projectId:record.projectId, projectName:data.projectName,
      legacyEvidence: kind === 'evidence' && !Object.hasOwn(data, 'provenanceVersion'),
      legacyKnowledge: kind === 'knowledge' && !Object.hasOwn(data, 'knowledgeVersion'),
    });
    return canonical(result) === canonical({ data, status, links });
  } catch {
    return false;
  }
}
