export const metricUnits = { volume:'m³', bagLength:'m', shellArea:'m²' }
export const dayNumber = date => Date.parse(date + 'T00:00:00Z') / 86400000
const iso = day => new Date(day * 86400000).toISOString().slice(0, 10)
const weekday = day => ((day + 4) % 7 + 7) % 7
const sum = values => values.reduce((total, value) => total + value, 0)

function requireValue(valid, message) {
  if (!valid) throw Object.assign(new Error(message), { code:'INVALID_SCHEDULE', status:422 })
}

export function checkDate(value) {
  requireValue(typeof value === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(dayNumber(value)) && iso(dayNumber(value)) === value, 'تاریخ میلادی معتبر به صورت سال-ماه-روز وارد کنید.')
  return value
}

function workdays(plan) {
  const exceptions = new Set(plan.holidays)
  const end = dayNumber(plan.finish)
  const days = []
  for (let day = dayNumber(plan.start); day <= end; day++) {
    if (plan.weekdays.includes(weekday(day)) && !exceptions.has(iso(day))) days.push(day)
  }
  return days
}

export function estimate(plan, baseline = plan) {
  const { start, finish, actualStart, actualFinish, quantity, logs, crew, hours, rate, milestone } = plan
  checkDate(start)
  checkDate(finish)
  requireValue(start <= finish && dayNumber(finish) - dayNumber(start) <= 3660, 'بازهٔ برنامه باید معتبر و حداکثر ۳۶۶۱ روز باشد.')
  if (actualStart != null) checkDate(actualStart)
  if (actualFinish != null) {
    checkDate(actualFinish)
    requireValue(actualStart && actualStart <= actualFinish, 'شروع واقعی لازم است و نباید پس از پایان واقعی باشد.')
  }
  const dates = {
    baselineStart:baseline.start, baselineFinish:baseline.finish,
    finishVarianceDays:dayNumber(actualFinish ?? finish) - dayNumber(baseline.finish),
    plannedVarianceDays:dayNumber(finish) - dayNumber(baseline.finish),
  }
  if (milestone) {
    requireValue(start === finish && actualStart === actualFinish && !logs.length,
      'نقطهٔ عطف یک تاریخ دارد و کارکرد روزانه ندارد.')
    return { ...dates, workingDays:0, plannedHours:0, plannedManHours:0, actualManHours:null, completed:null,
      progress:actualFinish ? 100 : null, productivity:null, remainingEffort:null, remainingDays:null, rateBasis:null }
  }
  const positive = value => Number.isFinite(value) && value > 0 && value <= 1e12
  requireValue(positive(quantity), 'مقدار کار باید عدد مثبت باشد.')
  requireValue(Number.isInteger(crew) && crew > 0 && crew <= 100000 && positive(hours) && hours <= 24,
    'تعداد نیروی صحیح و مثبت و ساعت هر نفر تا ۲۴ ساعت در روز لازم است.')
  requireValue(rate == null || positive(rate), 'نرخ پروژه باید مثبت یا خالی باشد.')
  requireValue(plan.weekdays.every(day => Number.isInteger(day) && day >= 0 && day <= 6), 'روزهای کاری معتبر نیستند.')
  plan.holidays.forEach(checkDate)
  const workingDays = workdays(plan).length
  requireValue(workingDays > 0, 'تقویم انتخابی در این بازه روز کاری ندارد.')
  const datesLogged = new Set()
  for (const log of logs) {
    checkDate(log.date)
    requireValue(!datesLogged.has(log.date), 'برای هر روز تنها یک ردیف کارکرد ثبت کنید.')
    datesLogged.add(log.date)
    requireValue(actualStart && log.date >= actualStart && (!actualFinish || log.date <= actualFinish),
      'تاریخ کارکرد باید در بازهٔ واقعی فعالیت باشد.')
    requireValue(log.hours.length && log.hours.every(hour => Number.isFinite(hour) && hour >= 0 && hour <= 24),
      'ساعت واقعی هر نفر را بین صفر تا ۲۴ وارد کنید.')
    requireValue(log.completed === 0 || positive(log.completed), 'مقدار کار انجام‌شده باید صفر یا مثبت باشد.')
  }
  const plannedHours = workingDays * hours
  const actualManHours = logs.length ? sum(logs.map(log => sum(log.hours))) : null
  const completed = logs.length ? sum(logs.map(log => log.completed)) : null
  const progress = completed == null ? null : Math.min(100, 100 * completed / quantity)
  const productivity = actualManHours > 0 ? completed / actualManHours : null
  const rateBasis = productivity > 0 ? 'observed' : rate > 0 ? 'project' : null
  const remaining = completed == null ? null : Math.max(0, quantity - completed)
  const remainingEffort = remaining === 0 ? 0 : !rateBasis || remaining == null || actualFinish
    ? null : remaining / (rateBasis === 'observed' ? productivity : rate)
  const remainingDays = remainingEffort == null ? null : Math.ceil(remainingEffort / (crew * hours))
  const result = { ...dates, workingDays, plannedHours, plannedManHours:crew * plannedHours,
    actualManHours, completed, progress, productivity, remainingEffort, remainingDays, rateBasis }
  requireValue(Object.values(result).every(value => typeof value !== 'number' || Number.isFinite(value)),
    'دامنهٔ اعداد خارج از دقت روش محاسبه است.')
  return result
}

export function periods(plans, interval) {
  requireValue(['week','month'].includes(interval), 'دورهٔ گزارش معتبر نیست.')
  const grouped = new Map()
  function bucket(day) {
    const period = interval === 'month' ? iso(day).slice(0, 7) : iso(day - (weekday(day) + 1) % 7)
    if (!grouped.has(period)) grouped.set(period, { period, planned:0, actual:null, logCount:0, completed:null })
    return grouped.get(period)
  }
  for (const plan of plans) {
    if (plan.milestone) continue
    for (const day of workdays(plan)) bucket(day).planned += plan.hours * plan.crew
    for (const log of plan.logs) {
      const row = bucket(dayNumber(log.date))
      row.actual = (row.actual ?? 0) + sum(log.hours)
      row.logCount++
      if (plans.length === 1) row.completed = (row.completed ?? 0) + log.completed
    }
  }
  return [...grouped.values()].sort((left, right) => left.period.localeCompare(right.period))
}
