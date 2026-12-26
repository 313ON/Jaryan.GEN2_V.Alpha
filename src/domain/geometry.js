export const method = 'superadobe-frustum@1'
const turn = 2 * Math.PI
const tolerance = 1e-9
const modulo = angle => ((angle % turn) + turn) % turn

function requireValid(condition, message) {
  if (!condition) throw Object.assign(new Error(message), { code:'INVALID_GEOMETRY', status:422 })
}

function shape(input, keys) {
  requireValid(input && typeof input === 'object' && Object.getPrototypeOf(input) === Object.prototype &&
    Object.keys(input).length === keys.length && keys.every(key => Object.hasOwn(input, key)),
  'فیلدهای هندسی را کامل و بدون فیلد اضافی وارد کنید.')
}

function dimension(value, allowZero = false) {
  return Number.isFinite(value) && value <= 1000 && (allowZero && value === 0 || value >= 0.001)
}

function openingsFor(parameters) {
  const { openings, diameter, height } = parameters
  requireValid(Array.isArray(openings) && openings.length <= 12, 'حداکثر ۱۲ بازشو مجاز است.')
  const ids = new Set()
  const cuts = openings.map(opening => {
    shape(opening, ['id','azimuth','sill','height','width'])
    const { id, azimuth, sill, width, height:rise } = opening
    requireValid(typeof id === 'string' && /^[A-Za-z0-9_-]{1,48}$/.test(id) && !ids.has(id), 'شناسهٔ بازشو باید یکتا باشد.')
    ids.add(id)
    requireValid(Number.isFinite(azimuth) && azimuth >= 0 && azimuth < 360, 'زاویهٔ بازشو باید از صفر تا کمتر از ۳۶۰ درجه باشد.')
    requireValid(dimension(sill, true) && dimension(width) && dimension(rise) && width < diameter &&
      sill + rise < height, 'عرض بازشو باید از قطر و تراز بالای آن از ارتفاع گنبد کمتر باشد. ابعاد بازشو را بررسی کنید.')
    return { id, center:azimuth * Math.PI / 180, half:width / diameter, bottom:sill, top:sill + rise }
  })
  for (const [index, cut] of cuts.entries()) {
    for (const other of cuts.slice(0, index)) {
      const delta = Math.abs(cut.center - other.center)
      requireValid(cut.top <= other.bottom || other.top <= cut.bottom ||
        Math.min(delta, turn - delta) > cut.half + other.half + tolerance, 'بازشوها هم‌پوشانی دارند یا به هم چسبیده‌اند.')
    }
  }
  return cuts
}

function spansAt(cuts, level) {
  const gaps = []
  for (const cut of cuts.filter(item => item.bottom <= level && level < item.top)) {
    const start = modulo(cut.center - cut.half)
    const end = modulo(cut.center + cut.half)
    if (end < start) gaps.push([0, end], [start, turn])
    else gaps.push([start, end])
  }
  const spans = []
  let cursor = 0
  for (const [start, end] of gaps.sort((left, right) => left[0] - right[0])) {
    if (start - cursor > tolerance) spans.push([cursor, start])
    cursor = end
  }
  if (turn - cursor > tolerance) spans.push([cursor, turn])
  return spans
}

const frustum = (lower, upper, depth) => Math.PI * depth * (lower ** 2 + lower * upper + upper ** 2) / 3

export function evaluate(parameters) {
  shape(parameters, ['unit','diameter','height','wallHeight','thickness','rings','profile','openings'])
  const { unit, diameter, height, wallHeight, thickness, rings, profile } = parameters
  requireValid(unit === 'm', 'یکای ابعاد گنبد باید متر باشد.')
  requireValid([diameter,height,thickness].every(value => dimension(value)) && dimension(wallHeight,true),
    'ابعاد مثبت را بین ۰٫۰۰۱ و ۱۰۰۰ متر وارد کنید. ارتفاع دیوار می‌تواند صفر باشد.')
  const radius = diameter / 2
  requireValid(thickness < radius && wallHeight < height, 'ضخامت باید از شعاع و ارتفاع دیوار از ارتفاع کل کمتر باشد.')
  requireValid(Number.isInteger(rings) && rings >= 3 && rings <= 120, 'تعداد رج‌ها باید عدد صحیح بین ۳ و ۱۲۰ باشد.')
  requireValid(['ellipse', 'parabola'].includes(profile), 'نیمرخ گنبد معتبر نیست.')
  const cuts = openingsFor(parameters)
  const outer = level => {
    const fraction = Math.max(0, (level - wallHeight) / (height - wallHeight))
    return radius * Math.sqrt(Math.max(0, 1 - (profile === 'ellipse' ? fraction ** 2 : fraction)))
  }
  const levels = Array.from({length:rings + 1}, (_,index) => index === rings ? height : height * index / rings)
  if (wallHeight > 0 && !levels.includes(wallHeight)) levels.push(wallHeight)
  levels.sort((left, right) => left - right)
  const courses = Array.from({length:rings}, (_,index) => ({
    index:index + 1, bottom:height * index / rings, top:height * (index+1) / rings, volume:0, area:0, length:0,
  }))
  const bands = []
  let grossArea = 0
  let shellArea = 0
  let volume = 0
  let bagLength = 0
  let interiorVolume = 0
  for (let levelIndex = 1; levelIndex < levels.length; levelIndex++) {
    const lower = levels[levelIndex - 1]
    const upper = levels[levelIndex]
    const base = outer(lower)
    const crown = outer(upper)
    const split = new Set([lower, upper])
    const interpolate = level => level === upper ? crown : base + (crown - base) * (level - lower) / (upper - lower)
    if (base > thickness && crown < thickness) split.add(lower + (upper - lower) * (base - thickness) / (base - crown))
    for (const cut of cuts) {
      if (cut.top > lower && cut.top <= upper) {
        requireValid(interpolate(cut.top) > thickness, 'بازشو نباید به بخش توپر تاج برسد.')
      }
      for (const edge of [cut.bottom,cut.top]) if (edge > lower && edge < upper) split.add(edge)
    }
    const boundaries = [...split].sort((left, right) => left - right)
    for (let index = 1; index < boundaries.length; index++) {
      const bottom = boundaries[index - 1]
      const top = boundaries[index]
      const depth = top - bottom
      if (depth <= 0) continue
      const mid = (top + bottom) / 2
      const course = courses[Math.min(rings - 1, Math.floor(mid / height * rings))]
      const spans = spansAt(cuts, mid)
      const fraction = spans.reduce((sum, [start, end]) => sum + (end - start), 0) / turn
      requireValid(fraction > 0, 'بازشوها تمام یک لایه را حذف کرده‌اند.')
      const outer0 = interpolate(bottom)
      const outer1 = interpolate(top)
      const inner0 = Math.max(0, outer0 - thickness)
      const inner1 = Math.max(0, outer1 - thickness)
      const gross = Math.PI * (outer0 + outer1) * Math.hypot(depth, outer0 - outer1)
      const inner = frustum(inner0, inner1, depth)
      const material = (frustum(outer0, outer1, depth) - inner) * fraction
      const length = Math.PI / 2 * (inner0 + inner1 + outer0 + outer1) * fraction * depth / (height / rings)
      course.volume += material
      course.length += length
      course.area += gross * fraction
      grossArea += gross
      shellArea += gross * fraction
      volume += material
      bagLength += length
      interiorVolume += inner
      bands.push({ring:course.index, bottom, top, outer0, outer1, inner0, inner1, spans})
    }
  }
  requireValid(Number.isFinite(volume) && volume > 0 && shellArea > 0, 'دقت ابعاد برای محاسبه کافی نیست.')
  const quantities = {method, radius, grossArea, shellArea, openingArea:Math.max(0,grossArea - shellArea),
    volume, interiorVolume, bagLength, courseHeight:height / rings}
  return { quantities, bands, courses }
}

export function mesh(bands, { section = false, segments = 72, hidden = new Set() } = {}) {
  const faces = []
  const point = (radius, angle, level) => [radius * Math.sin(angle), radius * Math.cos(angle), level]
  const quad = (ring, surface, first, second, third, fourth) => {
    faces.push({ring, surface, points:[first, second, third, fourth]})
  }
  for (const {ring, bottom, top, outer0, outer1, inner0, inner1, spans} of bands) {
    if (hidden.has(ring)) continue
    for (const [start, limit] of spans) {
      const end = section ? Math.min(limit, Math.PI * 1.5) : limit
      const from = section ? Math.max(start, Math.PI * 0.5) : start
      if (end <= from) continue
      const count = Math.ceil(segments * (end - from) / turn)
      const slice = angle => [
        point(outer0, angle, bottom), point(outer1, angle, top),
        point(inner1, angle, top), point(inner0, angle, bottom),
      ]
      let last = slice(from)
      if (from > tolerance || spans.at(-1)[1] < turn - tolerance) quad(ring, 'edge', ...last.slice().reverse())
      for (let index = 1; index <= count; index++) {
        const next = slice(from + (end - from) * index / count)
        for (const [side, face] of ['outer', 'top', 'inner', 'bottom'].entries()) {
          if (side === 2 && inner0 === 0 && inner1 === 0) continue
          const adjacent = (side + 1) % 4
          quad(ring, face, last[side], last[adjacent], next[adjacent], next[side])
        }
        last = next
      }
      if (end < turn - tolerance || spans[0][0] > tolerance) quad(ring, 'edge', ...last)
    }
  }
  return faces
}

export function wavefront(bands, identity) {
  const lines = ['# Jaryan SuperAdobe | metres | Z up | preliminary | ' + method, '# ' + identity]
  let previous = 0
  let index = 0
  for (const {ring, points} of mesh(bands)) {
    if (previous !== ring) lines.push('g ring_' + ring)
    previous = ring
    const vertices = [...new Set(points.map(point => point.map(value => value.toFixed(8)).join(' ')))]
    if (vertices.length < 3) continue
    for (const vertex of vertices) lines.push('v ' + vertex)
    lines.push('f ' + vertices.map(() => ++index).join(' '))
  }
  return lines.join('\n') + '\n'
}
