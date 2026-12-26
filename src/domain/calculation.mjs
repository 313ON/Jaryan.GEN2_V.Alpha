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

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

const lengthInput = { type: 'quantity', dimension: 'length', unit: 'm', required: true };
const volumeOutput = { type: 'quantity', dimension: 'volume', unit: 'm³' };
const commonOutputSchema = {
  status: { type: 'enum', values: ['computed', 'uncertain', 'failed'] },
  value: { ...volumeOutput, nullable: true },
  unit: { type: 'literal', value: 'm³' },
  certified: { type: 'boolean', value: false },
  validationStatus: { type: 'literal', value: 'preliminary' },
  inputUnits: { type: 'object', description: 'Unit for each dimensional input field.' },
  provenance: {
    type: 'object', fields: {
      inputId: { type: 'sha256' },
      definitionFingerprint: { type: 'sha256' },
      implementationId: { type: 'sha256' },
      executionEnvironmentId: { type: 'sha256' },
    },
  },
  executionEnvironment: { type: 'object', description: 'Runtime profile used for this execution.' },
};
const commonInputSchema = {
  model: { type: 'reference', kind: 'model', required: true },
  radius: lengthInput,
  height: lengthInput,
  uncertainty: { type: 'quantity', dimension: 'percentage', unit: '%', required: true, nullable: true },
};

const rawCalculationDefinitions = [
  {
    definition: 'cylinder-volume@2',
    formula: 'π × R² × h',
    implementation: 'closed-form-cylinder-volume',
    inputSchema: commonInputSchema,
    outputSchema: commonOutputSchema,
  },
  {
    definition: 'annulus-volume@2',
    formula: 'π × (R² − r²) × h',
    implementation: 'closed-form-annulus-volume',
    inputSchema: { ...commonInputSchema, innerRadius: lengthInput },
    outputSchema: commonOutputSchema,
  },
  {
    definition: 'dome-courses@2',
    formula: 'Σ π (rₒ² − rᵢ²) Δh; rₒ = R √(1 − (z/H)²); rᵢ = max(0, rₒ − t)',
    implementation: 'midpoint-quarter-ellipse-annular-course-sum',
    inputSchema: {
      ...commonInputSchema,
      thickness: lengthInput,
      courseHeight: lengthInput,
    },
    outputSchema: {
      ...commonOutputSchema,
      bagLength: { ...lengthInput, required: false },
      courseCount: { type: 'integer', minimum: 1, maximum: 500 },
      courses: {
        type: 'array', items: {
          index: { type: 'integer' },
          z: { ...lengthInput, required: false },
          outer: { ...lengthInput, required: false },
          inner: { ...lengthInput, required: false },
          height: { ...lengthInput, required: false },
          length: { ...lengthInput, required: false },
          volume: volumeOutput,
        },
      },
      assumptions: { type: 'string' },
    },
  },
];

const implementationEngine = 'jaryan.gen2.calculation';
const implementationRevision = '2';
export const calculationDefinitions = Object.freeze(Object.fromEntries(rawCalculationDefinitions.map(spec => {
  const definitionFingerprint = digest(canonical({
    definition: spec.definition,
    formula: spec.formula,
    inputSchema: spec.inputSchema,
    outputSchema: spec.outputSchema,
  }));
  const implementationId = digest(canonical({
    engine: implementationEngine,
    revision: implementationRevision,
    definition: spec.definition,
    implementation: spec.implementation,
  }));
  return [spec.definition, deepFreeze({ ...spec, definitionFingerprint, implementationId })];
})));

const environmentDescriptor = deepFreeze({
  engine: 'node',
  node: process.versions.node,
  v8: process.versions.v8,
  platform: process.platform,
  architecture: process.arch,
  arithmetic: 'IEEE-754 binary64',
  math: 'ECMAScript Math.PI and Math.sqrt',
});
export const calculationExecutionEnvironment = deepFreeze({
  ...environmentDescriptor,
  id: digest(canonical(environmentDescriptor)),
});

function quantity(data, key, unit, { nullable = false } = {}) {
  const input = data[key];
  check(input && typeof input === 'object' && Object.getPrototypeOf(input) === Object.prototype &&
    Object.keys(input).length === 2 && Object.hasOwn(input, 'value') && Object.hasOwn(input, 'unit'),
  'INVALID_QUANTITY', 'هر مقدار باید همراه با واحد صریح ثبت شود.');
  check(input.unit === unit, 'UNIT_MISMATCH', 'واحد ورودی با طرح محاسبه تطابق ندارد.');
  if (nullable && input.value === null) return null;
  return unit === '%' ? percent(input.value) : dimension(input.value);
}

function calculateV2({ id, version, data, model, definition }) {
  const spec = calculationDefinitions[definition];
  const annulus = definition === 'annulus-volume@2';
  const dome = definition === 'dome-courses@2';
  check(annulus || !Object.hasOwn(data, 'innerRadius'), 'INVALID_DIMENSION',
    'شعاع داخلی فقط برای استوانهٔ توخالی مجاز است.');
  check(dome || !(Object.hasOwn(data, 'thickness') || Object.hasOwn(data, 'courseHeight')),
    'INVALID_DIMENSION', 'ضخامت و ارتفاع رج فقط برای گنبد مجاز است.');

  const radius = quantity(data, 'radius', 'm');
  const height = quantity(data, 'height', 'm');
  const inner = annulus ? quantity(data, 'innerRadius', 'm') : 0;
  const thickness = dome ? quantity(data, 'thickness', 'm') : undefined;
  const courseHeight = dome ? quantity(data, 'courseHeight', 'm') : undefined;
  const uncertainty = quantity(data, 'uncertainty', '%', { nullable: true });
  const normalizedInputs = {
    model: pin(model), radius, height,
    ...(annulus ? { innerRadius: inner } : {}),
    ...(dome ? { thickness, courseHeight } : {}),
    uncertainty,
  };
  const inputUnits = {
    radius: 'm', height: 'm',
    ...(annulus ? { innerRadius: 'm' } : {}),
    ...(dome ? { thickness: 'm', courseHeight: 'm' } : {}),
    uncertainty: '%',
  };
  const serializedInputs = {
    model: normalizedInputs.model,
    radius: { value: radius, unit: 'm' },
    height: { value: height, unit: 'm' },
    ...(annulus ? { innerRadius: { value: inner, unit: 'm' } } : {}),
    ...(dome ? {
      thickness: { value: thickness, unit: 'm' },
      courseHeight: { value: courseHeight, unit: 'm' },
    } : {}),
    uncertainty: { value: uncertainty, unit: '%' },
  };
  const inputId = digest(canonical({
    ...normalizedInputs,
    inputUnits,
    modelHash: model.hash,
    definitionFingerprint: spec.definitionFingerprint,
  }));
  const provenance = {
    inputId,
    definitionFingerprint: spec.definitionFingerprint,
    implementationId: spec.implementationId,
    executionEnvironmentId: calculationExecutionEnvironment.id,
  };
  const fingerprint = digest(canonical({
    definition, formula: spec.formula, ...provenance, outputUnit: 'm³',
  }));
  const { total: volume, ...details } = dome ? domeCourses(normalizedInputs) : {
    total: Math.PI * (radius - inner) * (radius + inner) * height,
  };
  const failed = !(Number.isFinite(volume) && volume > 0);
  const value = failed ? null : volume;
  const status = failed ? 'failed' : uncertainty === 0 ? 'computed' : 'uncertain';
  const outputId = digest(canonical({ id, version, fingerprint, status, value, ...details, provenance }));
  return {
    status,
    data: {
      ...serializedInputs,
      definition,
      formula: spec.formula,
      inputUnits,
      inputId,
      definitionFingerprint: spec.definitionFingerprint,
      implementationId: spec.implementationId,
      executionEnvironmentId: calculationExecutionEnvironment.id,
      executionEnvironment: calculationExecutionEnvironment,
      provenance,
      fingerprint,
      outputId,
      value,
      unit: 'm³',
      ...details,
      ...(failed ? { error: inner >= radius ? 'شعاع داخلی باید کوچک‌تر از شعاع خارجی باشد.' :
        'نتیجه خارج از بازهٔ قابل محاسبه است.' } : {}),
      certified: false,
      validationStatus: 'preliminary',
    },
  };
}

export function calculate({ id, version, data, resolve }) {
  const model = resolve(data.model, ['model'], 'model');
  const definition = choice(data.definition, [
    'cylinder-volume@1', 'annulus-volume@1', 'dome-courses@1',
    'cylinder-volume@2', 'annulus-volume@2', 'dome-courses@2',
  ]);
  if (definition.endsWith('@2')) return calculateV2({ id, version, data, model, definition });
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
