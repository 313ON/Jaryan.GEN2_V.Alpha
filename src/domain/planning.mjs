import { check, choice, fields, pin, text } from './validation.mjs'
import { checkDate, estimate, metricUnits } from './schedule.js'

const optional = (value, label, max = 200) => value == null || value === '' ? '' : text(value, label, max)
const units = ['m','m²','m³','kg','t','L','عدد','دستگاه','بسته']
function list(value = [], limit = 100) {
  check(Array.isArray(value) && value.length <= limit, 'INVALID_LIST', 'تعداد یا ساختار ردیف‌های برنامه معتبر نیست.')
  return value
}

function identified(rows, allowed, read, limit) {
  const ids = new Set()
  return list(rows, limit).map(row => {
    fields(row, ['id', ...allowed])
    check(typeof row.id === 'string' && /^[a-z0-9_-]{1,64}$/i.test(row.id) && !ids.has(row.id),
      'ROW_ID', 'شناسهٔ ردیف تکراری یا نامعتبر است.')
    ids.add(row.id)
    return { id:row.id, ...read(row) }
  })
}

function dependents({ id, byId, resolve, data }) {
  const predecessors = list(data.predecessors).map(ref => resolve(ref, ['activity'], 'predecessor'))
  check(new Set(predecessors.map(row => row.id)).size === predecessors.length,
    'DUPLICATE_PREDECESSOR', 'پیش‌نیاز تکراری است.')
  const pending = [...predecessors]
  const visited = new Set()
  while (pending.length) {
    const item = pending.pop()
    check(item?.kind === 'activity', 'MISSING_REF', 'زنجیرهٔ پیش‌نیاز ناقص است.')
    check(item.id !== id, 'SCHEDULE_CYCLE', 'چرخه در پیش‌نیازهای فعالیت مجاز نیست.')
    if (visited.has(item.id)) continue
    visited.add(item.id)
    for (const ref of item.data.predecessors) pending.push(byId.get(ref.id))
  }
  return predecessors
}

function resources(data, target, milestone) {
  const logs = identified(data.logs, ['date','hours','completed','note'], log => ({
    date:checkDate(log.date), hours:list(log.hours, 500), completed:log.completed,
    note:optional(log.note, 'شرح روزانه', 1000),
  }), 1000).sort((left, right) => left.date.localeCompare(right.date))
  const metric = data.metric ?? null
  if (milestone) {
    check(['metric','quantity','unit','trade','crew','hours','shift','rate'].every(key => data[key] == null) &&
      !list(data.weekdays).length && !list(data.holidays).length,
    'MILESTONE_RESOURCES', 'نقطهٔ عطف نمی‌تواند منابع کارگاهی یا مقدار کار داشته باشد.')
    return { metric, quantity:null, unit:null, trade:null, crew:null, hours:null, shift:null, rate:null,
      weekdays:[], holidays:[], logs }
  }
  if (metric != null) {
    choice(metric, Object.keys(metricUnits))
    check(target.kind === 'dome' && (data.quantity === undefined || data.quantity === target.data[metric]) &&
      (data.unit === undefined || data.unit === metricUnits[metric]),
    'QUANTITY_MISMATCH', 'مقدار کار یا یکا با نسخهٔ گنبد تطابق ندارد.')
  }
  const weekdays = list(data.weekdays, 7)
  const holidays = list(data.holidays, 1000)
  check(new Set(weekdays).size === weekdays.length && new Set(holidays).size === holidays.length,
    'DUPLICATE_DAY', 'روز کاری یا تعطیلی تکراری است.')
  return {
    metric, quantity:metric ? target.data[metric] : data.quantity,
    unit:metric ? metricUnits[metric] : choice(data.unit, units),
    trade:text(data.trade, 'تخصص'), crew:data.crew, hours:data.hours,
    shift:optional(data.shift, 'نام شیفت'), rate:data.rate ?? null,
    weekdays, holidays, logs,
  }
}

function build(context) {
  const { data, id, resolve, byId, previous } = context
  const wbs = text(data.wbs, 'کد شکست کار', 50)
  check(/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(wbs) && ![...byId.values()].some(record =>
    record.id !== id && record.kind === 'activity' && record.data.wbs.toLowerCase() === wbs.toLowerCase()),
  'INVALID_WBS', 'کد شکست کار باید یکتا و با حروف و اعداد لاتین، خط تیره، زیرخط و نقطه باشد.')
  const target = resolve(data.target, ['asset','model','dome'], 'target')
  const weather = data.weather == null ? null : pin(resolve(data.weather, ['weather'], 'weather'))
  const source = data.source == null ? null : pin(resolve(data.source, ['source','evidence'], 'source'))
  const predecessors = dependents(context)
  const milestone = data.milestone ?? false
  check(typeof milestone === 'boolean' && (!previous || previous.data.milestone === milestone),
    'INVALID_MILESTONE', 'تبدیل نوع فعالیت و نقطهٔ عطف در بازنگری مجاز نیست.')
  const work = resources(data, target, milestone)
  const risks = identified(data.risks, ['description','owner','state'], row => ({
    description:text(row.description, 'شرح ریسک', 500), owner:optional(row.owner, 'مسئول ریسک'),
    state:choice(row.state, ['open','mitigated','closed']),
  }))
  const material = optional(data.material, 'مصالح')
  const materialQuantity = data.materialQuantity ?? null
  const materialUnit = data.materialUnit ?? null
  const procurement = choice(data.procurement ?? 'unknown', ['unknown','needed','ordered','delivered'])
  check((material || procurement === 'unknown') && ((materialQuantity === null && materialUnit === null) ||
    (material && Number.isFinite(materialQuantity) && materialQuantity > 0 && units.includes(materialUnit))),
  'INVALID_MATERIAL', 'نام مصالح، مقدار مثبت و یکای آن را با هم وارد کنید.')
  const plan = {
    wbs, milestone, target:pin(target), source, weather, predecessors:predecessors.map(pin),
    start:data.start, finish:data.finish, actualStart:data.actualStart ?? work.logs[0]?.date ?? null,
    actualFinish:data.actualFinish ?? null, ...work, risks, material, materialQuantity, materialUnit, procurement,
    constraints:optional(data.constraints, 'محدودیت', 1500),
  }
  const baseline = previous && { start:previous.data.baselineStart, finish:previous.data.baselineFinish }
  const results = estimate(plan, baseline || plan)
  const conflicts = predecessors.filter(row => row.data.finish >= plan.start ||
    (plan.actualStart && row.data.actualFinish && row.data.actualFinish >= plan.actualStart)).map(pin)
  const assumptions = [
    'تقویم میلادی؛ ابتدا و انتهای بازه داخل برنامه‌اند. پیش‌نیاز باید پیش از روز شروع تمام شود.',
    'مبنا تاریخ‌های نخستین بازنگری است. اختلاف پایان بر حسب روز تقویمی است.',
    ...(milestone ? [] : [
      'یک گروه و یک شیفت ثابت در هر روز کاری؛ ثبت جداگانه برای گروه‌های دیگر لازم است.',
      'کارکرد و پیشرفت فقط از روزهای ثبت‌شده‌اند. اطمینان پیش‌بینی نامشخص است.',
      'برآورد با نرخ مثبت مشاهده‌شده، سپس نرخ پروژه، با فرض ثبات بهره‌وری و ظرفیت گروه است.',
    ]),
  ]
  return { status:'preliminary', data:{
    ...plan, ...results, conflicts, assumptions, method:'wbs-shift@1', certified:false,
    inputUnits:{ hours:'h/person/day', logHours:'h/person', rate:plan.unit ? plan.unit + '/person·h' : null },
  } }
}

export const activityType = {
  build,
  keys:['wbs','milestone','target','source','weather','predecessors','start','finish','actualStart','actualFinish',
    'metric','quantity','unit','trade','crew','hours','shift','rate','weekdays','holidays','logs',
    'risks','material','materialQuantity','materialUnit','procurement','constraints'],
}
