import { canonical, check, choice, digest, percent, pin } from './validation.mjs';

function dimension(value) {
  check(Number.isFinite(value) && value > 0 && value <= 1_000_000,
    'INVALID_DIMENSION', 'ابعاد باید مثبت و حداکثر یک میلیون متر باشند.');
  return value;
}

function domeCourses({ radius, height, thickness, courseHeight }) {
  const ratio = height / courseHeight;
  const courseCount = Math.max(1, Math.ceil(ratio - 4 * Number.EPSILON * ratio));
  check(Number.isSafeInteger(courseCount) && courseCount <= 500,
    'COURSE_LIMIT', 'تعداد رج‌های گنبد نباید بیشتر از ۵۰۰ باشد.');
  const courses = [];
  let bagLength = 0;
  let total = 0;
  for (let index = 1; index <= courseCount; index++) {
    const bottom = (index - 1) * courseHeight;
    const top = index === courseCount ? height : index * courseHeight;
    const depth = top - bottom;
    const z = bottom + depth / 2;
    const outer = radius * Math.sqrt(1 - (z / height) ** 2);
    const inner = Math.max(0, outer - thickness);
    const length = Math.PI * (outer + inner);
    const volume = length * (outer - inner) * depth;
    check(z > bottom && z < top && Number.isFinite(volume) && volume > 0,
      'INVALID_DIMENSION', 'ابعاد رج خارج از محدودهٔ دقت محاسبه هستند.');
    bagLength += length;
    total += volume;
    courses.push({ index, z, outer, inner, height: depth, length, volume });
  }
  return {
    courseCount, bagLength, courses, total,
    assumptions: 'برآورد هندسی اولیه با نیمرخ ربع بیضی، ضخامت افقی و مقطع یکنواخت هر رج در تراز میانی آن است. طول از محور رج‌ها محاسبه شده؛ بازشو، مقدار پرکننده و طراحی سازه در نظر گرفته نشده است.',
  };
}

export function calculate({ id, version, data, resolve }) {
  const model = resolve(data.model, ['model'], 'model');
  const definition = choice(data.definition, ['cylinder-volume@1', 'annulus-volume@1', 'dome-courses@1']);
  const annulus = definition === 'annulus-volume@1';
  const dome = definition === 'dome-courses@1';
  check(annulus || !Object.hasOwn(data, 'innerRadius'), 'INVALID_DIMENSION',
    'شعاع داخلی فقط برای استوانهٔ توخالی مجاز است.');
  check(dome || !(Object.hasOwn(data, 'thickness') || Object.hasOwn(data, 'courseHeight')),
    'INVALID_DIMENSION', 'ضخامت و ارتفاع رج فقط برای گنبد مجاز است.');
  const radius = dimension(data.radius);
  const height = dimension(data.height);
  const inner = annulus ? dimension(data.innerRadius) : 0;
  const inputs = {
    model: pin(model), radius, height, ...(annulus ? { innerRadius: inner } : {}),
    ...(dome ? { thickness: dimension(data.thickness), courseHeight: dimension(data.courseHeight) } : {}),
    uncertainty: percent(data.uncertainty),
  };
  const formula = dome ? 'Σ π (rₒ² − rᵢ²) Δh; rₒ = R √(1 − (z/H)²); rᵢ = max(0, rₒ − t)' :
    annulus ? 'π × (R² − r²) × h' : 'π × R² × h';
  const inputId = digest(canonical({ ...inputs, modelHash: model.hash, unit: 'm' }));
  const fingerprint = digest(canonical({ definition, formula, inputId, unit: 'm³' }));
  const { total: volume, ...details } = dome ? domeCourses(inputs) :
    { total: Math.PI * (radius - inner) * (radius + inner) * height };
  const failed = !(Number.isFinite(volume) && volume > 0);
  const value = failed ? null : volume;
  const status = failed ? 'failed' : inputs.uncertainty === 0 ? 'computed' : 'uncertain';
  const outputId = digest(canonical({ id, version, fingerprint, status, value, ...details }));
  return {
    status,
    data: {
      ...inputs, definition, formula, inputId, fingerprint, outputId, value, unit: 'm³', ...details,
      ...(failed ? { error: inner >= radius ? 'شعاع داخلی باید کوچک‌تر از شعاع خارجی باشد.' :
        'نتیجه خارج از بازهٔ قابل محاسبه است.' } : {}),
      certified: false,
    },
  };
}
