import { check, choice, object, pin, text } from './validation.mjs';

export function asset({ data, id, previous, resolve, byId }) {
  const lifecycle = choice(data.lifecycle, ['planned', 'active', 'retired']);
  if (previous) {
    const allowed = { planned: ['planned', 'active', 'retired'], active: ['active', 'retired'], retired: ['retired'] };
    check(allowed[previous.status]?.includes(lifecycle), 'INVALID_LIFECYCLE', 'بازگشت به مرحلهٔ قبلی چرخهٔ عمر مجاز نیست.');
  }
  const parent = data.parent == null ? null : resolve(data.parent, ['asset'], 'parent');
  const seen = new Set([id]);
  let ancestor = parent;
  while (ancestor) {
    check(!seen.has(ancestor.id), 'HIERARCHY_CYCLE', 'چرخه در سلسله‌مراتب دارایی مجاز نیست.');
    seen.add(ancestor.id);
    const next = ancestor.data.parent;
    if (!next) break;
    ancestor = byId.get(next.id);
    check(ancestor?.kind === 'asset', 'MISSING_REF', 'زنجیرهٔ والدهای دارایی کامل نیست.');
  }
  return {
    status: lifecycle,
    data: {
      category: text(data.category, 'نوع دارایی'), location: text(data.location, 'موقعیت', 500),
      lifecycle, parent: parent ? pin(parent) : null,
    },
  };
}

export function model({ data, resolve }) {
  const target = resolve(data.asset, ['asset'], 'asset');
  object(data.properties);
  const entries = Object.entries(data.properties);
  check(entries.length > 0 && entries.length <= 100, 'INVALID_PROPERTIES', 'بین یک تا صد ویژگی مهندسی لازم است.');
  const properties = {};
  for (const [key, value] of entries) {
    check(text(key, 'نام ویژگی', 100) === key && !['__proto__', 'constructor', 'prototype'].includes(key),
      'INVALID_KEY', 'نام ویژگی معتبر نیست.');
    check(value === null || typeof value === 'boolean' || Number.isFinite(value) || typeof value === 'string',
      'INVALID_PROPERTY', 'مقدار ویژگی باید متن، عدد، مقدار منطقی یا نامشخص باشد.');
    properties[key] = typeof value === 'string' ? text(value, key, 500) : value;
  }
  const geometry = data.geometry == null || data.geometry === '' ? '' : text(data.geometry, 'مرجع هندسه', 1000);
  return {
    status: 'valid',
    data: { asset: pin(target), modelType: text(data.modelType, 'نوع مدل'), properties, geometry },
  };
}
