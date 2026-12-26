import { createHash } from 'node:crypto';

export function check(predicate, code, message, status = 422) {
  if (!predicate) throw Object.assign(new Error(message), { code, status });
}

export function digest(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  }
  check(value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value),
    'INVALID_VALUE', 'مقدار داده معتبر نیست.');
  return JSON.stringify(value);
}

export function object(value) {
  check(value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype,
    'INVALID_OBJECT', 'ساختار داده معتبر نیست.');
}

export function fields(data, allowed) {
  object(data);
  check(Object.keys(data).every(key => allowed.includes(key)), 'UNKNOWN_FIELD',
    'فیلد ناشناخته یا غیرقابل ویرایش در داده وجود دارد.');
}

export function text(value, label, max = 180, preserve = false) {
  check(typeof value === 'string' && value.trim().length && value.length <= max &&
    value.isWellFormed() && !value.includes('\u0000') && (preserve || !/[\r\n]/u.test(value)),
    'INVALID_TEXT', 'مقدار «' + label + '» الزامی است و باید حداکثر ' + max + ' نویسهٔ معتبر داشته باشد.');
  return preserve ? value : value.trim();
}

export function choice(value, allowed) {
  check(allowed.includes(value), 'INVALID_CHOICE', 'گزینهٔ انتخاب‌شده معتبر نیست.');
  return value;
}

export function percent(value = null) {
  check(value === null || (Number.isFinite(value) && value >= 0 && value <= 100),
    'INVALID_PERCENT', 'درصد باید بین صفر تا صد یا نامشخص باشد.');
  return value;
}

export function pin(record) {
  return { id: record.id, version: record.version };
}

export function same(left, right) {
  return left?.id === right?.id && left?.version === right?.version;
}

export function resolver(records, self) {
  const byId = new Map();
  for (const record of records) {
    check(!byId.has(record.id), 'AMBIGUOUS', 'شناسهٔ تکراری در ورودی ارجاع وجود دارد.', 409);
    byId.set(record.id, record);
  }
  const links = [];
  function resolve(ref, allowed, type) {
    fields(ref, ['id', 'version']);
    check(typeof ref.id === 'string' && ref.id.length > 0 && Number.isSafeInteger(ref.version) && ref.version > 0,
      'INVALID_REF', 'شناسه و شمارهٔ بازنگری مرجع الزامی است.');
    check(ref.id !== self, 'SELF_REFERENCE', 'ارجاع به خود مجاز نیست.');
    const target = byId.get(ref.id);
    check(target && allowed.includes(target.kind), 'MISSING_REF', 'مرجع پیدا نشد یا نوع آن نادرست است.');
    check(same(target, ref), 'STALE_REF', 'بازنگری مرجع تغییر کرده است. مرجع را دوباره انتخاب کنید.', 409);
    if (type) links.push({ ...pin(target), type });
    return target;
  }
  return { byId, resolve, links };
}
