import { canonical, check, choice, digest, percent, pin, same, text } from './validation.mjs';

const observedKinds = ['asset', 'model', 'calculation', 'dome', 'site', 'borehole', 'weather', 'energy', 'activity'];

export function evidence({ data, resolve, review, legacyEvidence = false }) {
  const target = resolve(data.target, observedKinds, 'target');
  const sourceRef = data.sourceRef == null ? null : resolve(data.sourceRef, ['source'], 'source');
  const content = text(data.content, 'متن شاهد', 60_000, true);
  const contentHash = digest(content);
  const source = text(data.source, 'منبع', 1000);
  const classification = choice(data.classification, ['field', 'reference', 'test']);
  const confidence = percent(data.confidence);
  if (data.expectedHash !== undefined) {
    check(typeof data.expectedHash === 'string' && data.expectedHash.toLowerCase() === contentHash,
      'HASH_MISMATCH', 'محتوای شاهد با اثر انگشت ارائه‌شده مطابقت ندارد.');
  }
  const legacy = legacyEvidence && !Object.hasOwn(data, 'provenanceVersion');
  if (review === 'validated') {
    check(confidence > 0, 'UNKNOWN_CONFIDENCE', 'برای تأیید، میزان اطمینان باید مشخص و بیشتر از صفر باشد.');
    if (!legacy) check(sourceRef, 'MISSING_SOURCE', 'برای اعتبارسنجی، نسخهٔ منبع شاهد را پیوند دهید.');
  }
  return {
    status: review ?? 'unknown',
    data: {
      target: pin(target), source, ...(legacy ? {} : { provenanceVersion: 1 }),
      ...(sourceRef ? { sourceRef: pin(sourceRef) } : {}),
      classification, content, confidence, contentHash,
      ...(data.expectedHash === undefined ? {} : { expectedHash: contentHash }),
    },
  };
}

function validated(record) {
  check(record?.status === 'validated' && record.data.confidence > 0 &&
    digest(record.data.content) === record.data.contentHash &&
    (!record.data.provenanceVersion || record.data.sourceRef), 'UNVERIFIED_EVIDENCE',
    'برای تأیید، شاهد معتبر با محتوای سالم لازم است.');
}

export function source({ data }) {
  const origin = choice(data.origin, ['field', 'internal', 'external']);
  const purpose = choice(data.purpose, ['field-record', 'reference', 'knowledge-package']);
  const locator = data.locator == null || data.locator === '' ? '' : text(data.locator, 'نشانی منبع', 2000, true);
  const content = text(data.content, 'محتوای منبع', 60_000, true);
  const contentHash = digest(content);
  if (data.expectedHash !== undefined) {
    check(typeof data.expectedHash === 'string' && data.expectedHash.toLowerCase() === contentHash,
      'HASH_MISMATCH', 'محتوای منبع با اثر انگشت ارائه‌شده مطابقت ندارد.');
  }
  return {
    status: 'unverified',
    data: { origin, purpose, locator, content, contentHash },
  };
}

export function decision({ data, resolve, review }) {
  const target = resolve(data.target, ['asset', 'model'], 'target');
  const proof = resolve(data.evidence, ['evidence'], 'evidence');
  const run = resolve(data.calculation, ['calculation'], 'calculation');
  const model = resolve(run.data.model, ['model']);
  const asset = resolve(model.data.asset, ['asset']);
  const study = data.study == null ? null : resolve(data.study, ['dome','site','borehole','energy','activity','weather'], 'study');
  check(same(target, model) || same(target, asset), 'WRONG_MODEL',
    'محاسبه به همین بازنگری از مدل یا دارایی مربوط نیست.');
  check([run, model, asset].some(record => same(proof.data.target, record)), 'UNRELATED_EVIDENCE',
    'شاهد باید به همین بازنگری از محاسبه، مدل یا دارایی مرتبط باشد.');
  if (review === 'approved') {
    validated(proof);
    check(['computed', 'uncertain'].includes(run.status) && Number.isFinite(run.data.value) && run.data.value > 0,
      'FAILED_CALCULATION', 'محاسبهٔ ناموفق نمی‌تواند مبنای تصویب تصمیم باشد.');
  }
  return {
    status: review ?? 'proposed',
    data: {
      target: pin(target), evidence: pin(proof), calculation: pin(run),
      ...(study ? { study: pin(study) } : {}),
      rationale: text(data.rationale, 'دلیل تصمیم', 8000, true),
    },
  };
}

export function knowledge({ id, data, resolve, byId, review, legacyKnowledge = false }) {
  const proof = data.evidence == null ? null : resolve(data.evidence, ['evidence'], 'evidence');
  const packageRecord = data.packageRef == null ? null : resolve(data.packageRef, ['source'], 'package');
  const conflict = data.conflict == null ? null : resolve(data.conflict, ['knowledge'], 'conflict');
  if (packageRecord) check(packageRecord.data.purpose === 'knowledge-package', 'INVALID_PACKAGE',
    'بسته دانش باید به نسخه یک منبع با کاربرد «بسته دانش» پیوند داشته باشد.');
  if (review === 'trusted') {
    validated(proof);
    if (!legacyKnowledge) check(packageRecord, 'MISSING_PACKAGE', 'برای اعتماد به گزاره، نسخه بسته دانش را پیوند دهید.');
    const target = resolve(proof.data.target, observedKinds);
    check(target.status !== 'failed', 'FAILED_CALCULATION',
      'محاسبهٔ ناموفق نمی‌تواند مبنای اعتماد به دانش باشد.');
    check(!conflict && ![...byId.values()].some(record =>
      record.kind === 'knowledge' && record.data.conflict?.id === id && record.status !== 'disputed'),
    'KNOWLEDGE_CONFLICT', 'تا رفع تعارض، تأیید این دانش مجاز نیست.');
  }
  return {
    status: review ?? 'unknown',
    data: {
      source: text(data.source, 'منبع', 1000), claim: text(data.claim, 'گزارهٔ دانش', 20_000, true),
      origin: choice(data.origin, ['external', 'internal']),
      ...(legacyKnowledge && !Object.hasOwn(data, 'knowledgeVersion') ? {} : {
        knowledgeVersion: 1, packageRef: packageRecord ? pin(packageRecord) : null,
      }),
      evidence: proof ? pin(proof) : null, conflict: conflict ? pin(conflict) : null,
    },
  };
}

export function document({ data, resolve, title, code, version, projectName, projectId, at, id, context }) {
  const source = resolve(data.source, [...observedKinds, 'evidence', 'decision', 'knowledge'], 'source');
  const generator = projectName ? 'jaryan-text@2' : 'jaryan-text@1';
  const content = [
    'جریان | گزارش مهندسی',
    title,
    'کد سند: ' + code, 'بازنگری سند: ' + version, 'مولد: ' + generator,
    ...(projectName ? ['پروژه: ' + projectName, 'شناسه پروژه: ' + projectId, 'شناسه سند: ' + id, 'زمان تولید: ' + at,
      'وضعیت سند: تولید شده و بدون تصویب', 'وضعیت ارتباط مرجع: ' + context(source),
      'ارجاع اجرا: ' + (source.data.execution?.id ?? source.data.fingerprint ?? 'به پیوندها مراجعه کنید')] : []),
    'این سند برگرفته از بازنگری مشخص زیر است و گواهی فنی محسوب نمی‌شود.',
    '',
    'عنوان منبع: ' + source.title,
    'نوع: ' + source.kind, 'کد: ' + source.code, 'شناسه: ' + source.id,
    'بازنگری: ' + source.version, 'وضعیت در زمان ثبت: ' + source.status,
    'مسئول: ' + source.actor + ' (' + source.actorId + ')', 'تاریخ ثبت: ' + source.at,
    'علت تغییر: ' + source.reason, 'SHA-256: ' + source.hash, '',
    'ارجاع‌های نسخه‌دار:', canonical(source.links),
    'محتوای مهندسی:', canonical(source.data), '',
  ].join('\n');
  return { status: 'generated', data: { source: pin(source), generator, content, contentHash: digest(content),
    ...(projectName ? { projectName } : {}) } };
}
