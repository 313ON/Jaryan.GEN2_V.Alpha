import { esc, num, options, describe, code, icon, hint } from './ui.js'
import { dayNumber, estimate, metricUnits, periods } from '../src/domain/schedule.js'

const units = Object.fromEntries(['m','m²','m³','kg','t','L','عدد','دستگاه','بسته'].map(unit => [unit, unit]))
const metrics = { '':'مقدار دستی', volume:'حجم مصالح گنبد (m³)', bagLength:'طول کیسه (m)', shellArea:'مساحت پوسته (m²)' }
const riskStates = { open:'باز', mitigated:'کاهش‌یافته', closed:'بسته' }
const procurement = { unknown:'نامشخص', needed:'در انتظار سفارش', ordered:'سفارش‌شده', delivered:'تحویل‌شده' }
const days = ['یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه','شنبه']
const format = (value, unit = '') => value == null ? 'نامشخص' : `<bdi>${num(value)} ${esc(unit)}</bdi>`
const attributes = rows => `<dl class="plan-metrics">${rows.map(([name, value]) =>
  `<div><dt>${esc(name)}</dt><dd>${value}</dd></div>`).join('')}</dl>`
const activities = records => records.filter(row => row.kind === 'activity').sort((left, right) =>
  left.data.wbs.localeCompare(right.data.wbs, 'en', {numeric:true}))
const stale = row => row.context && row.context !== 'current'
const dateRange = (start, end) => code(start === end ? start : start + ' → ' + (end ?? '…'))

function gantt(rows) {
  if (!rows.length) return hint('پس از ثبت اولین فعالیت، نمودار زمان‌بندی و گزارش کارکرد پروژه اینجا نمایش داده می‌شوند.')
  const bounds = rows.flatMap(({data}) => [data.start, data.finish, data.baselineStart, data.baselineFinish,
    data.actualStart, data.actualFinish, data.logs.at(-1)?.date].filter(Boolean).map(dayNumber))
  const first = Math.min(...bounds)
  const last = Math.max(...bounds)
  const span = last - first + 1
  const position = date => (dayNumber(date) - first) / span * 600
  const bar = (start, end, color, top, height) => `<rect x="${position(start)}" y="${top}" rx="2"
    width="${Math.max(2, position(end) - position(start) + 600 / span)}" height="${height}" fill="${color}"/>`
  const ticks = Array.from({length:Math.min(5, span)}, (_, index) =>
    new Date(86400000 * (first + Math.round((span - 1) * index / Math.max(1,Math.min(4,span - 1))))).toISOString().slice(0, 10))
  return `<div class="plan-chart">
    <div class="inline"><h3>زمان‌بندی پروژه</h3><span class="spacer"></span>
      <span class="plan-key">مبنا</span><span class="plan-key current">برنامه</span><span class="plan-key actual">عملکرد</span></div>
    <div class="scroller"><table><thead><tr><th>ساختار شکست کار</th><th>پیشرفت</th><th class="plan-band">
    <div dir="ltr">${ticks.map(date => code(date)).join('')}</div></th><th>اختلاف پایان</th></tr></thead>
    <tbody>${rows.map(row => {
      const plan = row.data
      const observedEnd = plan.actualFinish ?? plan.logs.at(-1)?.date ?? plan.actualStart
      const description = `${row.title} · ${plan.start} → ${plan.finish}`
      return `<tr><td>${code(plan.wbs)} ${esc(row.title)} ${code('v' + row.version)}
        ${stale(row) ? '<small class="alert">نیاز به بازبینی</small>' : ''}
        ${plan.conflicts.length ? '<small class="alert">تداخل پیش‌نیاز</small>' : ''}
        <small>${plan.milestone ? 'نقطهٔ عطف' : esc(plan.trade) + ' · ' + num(plan.crew) + ' نفر'} · ${dateRange(plan.start, plan.finish)}</small></td>
        <td>${format(plan.progress,'%')}</td>
        <td><svg viewBox="0 0 600 34" height="34" width="100%" preserveAspectRatio="none" role="img" aria-label="${esc(description)}">
        <title>${esc(description)}</title>
        ${ticks.map(tick => `<path d="M${position(tick)} 0v34" stroke="#d9e3e0"/>`).join('')}
        ${bar(plan.baselineStart, plan.baselineFinish, '#aebfbc', 2, 5)}
        ${bar(plan.start, plan.finish, '#17776c', 10, 10)}
        ${plan.actualStart ? bar(plan.actualStart, observedEnd, '#b96133', 23, 7) : ''}
        </svg></td><td>${format(plan.finishVarianceDays,'روز')}<small>${plan.actualFinish ? 'واقعی' : 'برنامه'}</small></td></tr>`
    }).join('')}</tbody></table></div></div>`
}

function indicators(plan) {
  return attributes([
    ['پیشرفت مقداری', format(plan.progress,'%')], ['پایان نسبت به مبنا', format(plan.finishVarianceDays,'روز')],
    ...(plan.milestone ? [] : [
      ['روز کاری', format(plan.workingDays)], ['نفرساعت برنامه',format(plan.plannedManHours)],
      ['نفرساعت ثبت‌شده',format(plan.actualManHours)], ['انجام‌شده',format(plan.completed,plan.unit)],
      ['بهره‌وری واقعی',format(plan.productivity,plan.unit + ' / نفرساعت')],
      ['نرخ پروژه',format(plan.rate,plan.unit + ' / نفرساعت')], ['نفرساعت باقیمانده',format(plan.remainingEffort)],
      ['روز کاری باقیمانده',format(plan.remainingDays)],
    ]),
  ]) + (plan.milestone ? '' : `<small>مبنای پیش‌بینی: ${({observed:'نرخ مشاهده‌شده',project:'نرخ پروژه'})[plan.rateBasis] ?? 'نامشخص'} · اطمینان نامشخص؛ ظرفیت و بهره‌وری ثابت فرض شده‌اند.</small>`)
}

function report(plans, interval) {
  const rows = periods(plans, interval)
  if (!rows.length) return '<small>هنوز فعالیت دارای منبع نیروی کار ثبت نشده است.</small>'
  const scoped = plans.length === 1
  return `<div class="scroller plan-period"><table><thead><tr><th>${interval === 'week' ? 'آغاز هفته (شنبه)' : 'ماه میلادی'}</th>
    <th>نفرساعت برنامه</th><th>نفرساعت ثبت‌شده</th><th>گزارش روزانه</th>${scoped ? '<th>مقدار انجام‌شده</th><th>بهره‌وری / نفرساعت</th>' : ''}</tr></thead>
    <tbody>${rows.map(row => `<tr><td>${code(row.period)}</td><td>${format(row.planned)}</td>
      <td>${format(row.actual)}</td><td>${num(row.logCount)}</td>
      ${scoped ? `<td>${format(row.completed,plans[0].unit)}</td><td>${format(row.actual > 0 ? row.completed / row.actual : null,plans[0].unit)}</td>` : ''}</tr>`).join('')}</tbody>
    </table></div><small>مقادیر واقعی فقط از گزارش‌های ثبت‌شده جمع شده‌اند؛ پوشش کامل روزها فرض نشده است.</small>`
}

export function preview(record) {
  const plan = record.data
  return `<div class="plan-report">${gantt([record])}${indicators(plan)}
    <p>مبنا ${dateRange(plan.baselineStart, plan.baselineFinish)} · عملکرد ${plan.actualStart ? dateRange(plan.actualStart, plan.actualFinish) : 'نامشخص'}</p>
    ${plan.material ? `<p>${esc(plan.material)} · ${format(plan.materialQuantity,plan.materialUnit)} · ${esc(procurement[plan.procurement])}</p>` : ''}
    ${plan.constraints ? `<p>محدودیت: ${esc(plan.constraints)}</p>` : ''}
    ${plan.risks.map(risk => `<p>ریسک ${riskStates[risk.state]}: ${esc(risk.description)} · ${esc(risk.owner || 'بدون مسئول')}</p>`).join('')}
    ${plan.milestone ? '' : `<h3>کارکرد هفتگی</h3>${report([plan],'week')}<h3>کارکرد ماهانه</h3>${report([plan],'month')}`}
    ${plan.logs.map(log => `<p>${code(log.date)} · ${format(log.hours.reduce((total, hours) => total + hours, 0),'نفرساعت')} · ${format(log.completed, plan.unit)} · ${esc(log.note)}</p>`).join('')}</div>`
}

const input = (key, label, value, attrs = '') =>
  `<label>${esc(label)}<input data-plan="${key}" value="${esc(value)}" ${attrs}></label>`
const number = (key,label,value,attrs = '') => input(key,label,value,'dir="ltr" type="number" min="0" step="any" ' + attrs)
const select = (key, label, values, value, attrs = '') => `<label>${esc(label)}
  <select data-plan="${key}" ${attrs}>${options(values, value ?? '')}</select></label>`
const control = (op,label,glyph) => `<button type="button" class="secondary" data-plan-op="${op}">${icon(glyph,16)} ${esc(label)}</button>`
const keyOf = row => row ? row.id + '@' + row.version : ''
function links(records, kinds, value, required = false) {
  const choices = { '':required ? 'انتخاب کنید…' : 'بدون پیوند' }
  for (const row of records.filter(record => kinds.includes(record.kind))) {
    choices[keyOf(row)] = describe(row) + (stale(row) ? ' · نیازمند بازبینی' : '')
  }
  if (value && !Object.hasOwn(choices,keyOf(value))) choices[keyOf(value)] = 'نسخهٔ قدیمی · مرجع را دوباره انتخاب کنید'
  return choices
}

function logRow(log) {
  return `<div class="plan-row" data-log="${esc(log.id)}">
    ${input('date','تاریخ',log.date,'type="date" required')}
    ${input('work','ساعت هر نفر',log.hours?.join(', '),'placeholder="7, 8, 7.5" dir="ltr" required')}
    ${number('completed','مقدار انجام‌شده',log.completed,'required')}
    ${input('note','شرح روزانه',log.note,'maxlength="1000"')}
    ${control('remove','حذف','minus')}</div>`
}

function riskRow(risk) {
  return `<div class="plan-row" data-risk="${esc(risk.id)}">
    ${input('description','شرح ریسک',risk.description,'maxlength="500" required')}
    ${input('owner','مسئول',risk.owner)}
    ${select('state','وضعیت',riskStates,risk.state)}
    ${control('remove','حذف','minus')}</div>`
}

export function render({ record, records, canEdit }) {
  const data = record?.data ?? {}
  const rows = activities(records)
  const current = rows.filter(row => !stale(row))
  const candidates = rows.filter(row => row.id !== record?.id)
  const pins = data.predecessors ?? []
  const previous = pins.filter(pin => !candidates.some(row => keyOf(row) === keyOf(pin)))
  const reference = (key, label, kinds, required) => select(key, label, links(records,kinds,data[key],required),
    keyOf(data[key]), required ? 'required' : '')
  const calendar = data.weekdays ?? [0,1,2,3,4,6]
  return `<section class="planner">
    ${gantt(rows)}
    ${rows.length ? `<details><summary>گزارش نیروی کار پروژه · ${num(current.length)} فعالیت جاری</summary>
      ${rows.length !== current.length ? hint('فعالیت‌های نیازمند بازبینی در جمع پروژه وارد نشده‌اند.','warn') : ''}
      <h3>هفتگی</h3>${report(current.map(row => row.data),'week')}
      <h3>ماهانه</h3>${report(current.map(row => row.data),'month')}</details>` : ''}
    ${!canEdit ? (record ? preview(record) : '') : `<div class="plan-edit">
    <div class="plan-grid">
      ${input('wbs','کد شکست کار',data.wbs,'dir="ltr" placeholder="1.2" maxlength="50" required')}
      ${select('type','نوع',{work:'فعالیت اجرایی',milestone:'نقطهٔ عطف'},data.milestone ? 'milestone' : 'work',record ? 'disabled' : '')}
      ${reference('target','دارایی یا مدل مبنا',['asset','model','dome'],true)}
    </div>
    <fieldset><legend>تقویم و زمان‌بندی · میلادی</legend><div class="plan-grid">
      ${input('start','شروع برنامه',data.start,'type="date" required')}
      <div data-work>${input('finish','پایان برنامه',data.finish,'type="date" required')}</div>
      <div data-work>${input('actualStart','شروع واقعی',data.actualStart,'type="date"')}</div>
      ${input('actualFinish','پایان واقعی',data.actualFinish,'type="date"')}
    </div>
    <small>${record ? 'مبنای ثابت ' + dateRange(data.baselineStart,data.baselineFinish) : 'تاریخ‌های نخستین ثبت، مبنای مقایسه خواهند بود.'}</small>
    <div data-work><div class="plan-checks">${[6,0,1,2,3,4,5].map(index =>
      `<label><input type="checkbox" data-day="${index}" ${calendar.includes(index) ? 'checked' : ''}>${days[index]}</label>`).join('')}</div>
    ${input('holidays','تعطیلات اضافه · با ویرگول',(data.holidays ?? []).join(', '),'dir="ltr" placeholder="2026-03-21, 2026-03-22"')}</div>
    </fieldset>
    ${candidates.length || previous.length ? `<details ${pins.length ? 'open' : ''}><summary>پیش‌نیازها · پایان پیش از شروع</summary>
      <div class="plan-checks">${[...previous,...candidates].map(row =>
        `<label><input type="checkbox" data-dep="${esc(keyOf(row))}" ${pins.some(pin => keyOf(pin) === keyOf(row)) ? 'checked' : ''}>
        ${esc(row.title ? describe(row) + ' · ' + row.data.finish : 'نسخهٔ قدیمی ' + keyOf(row) + ' · دوباره انتخاب کنید')}</label>`).join('')}</div></details>` : ''}

    <fieldset data-work><legend>گروه، مقدار کار و بهره‌وری</legend>
      <div class="plan-grid">
      ${select('metric','روش تعیین مقدار',metrics,data.metric)}
      ${number('quantity','مقدار کار',data.metric ? null : data.quantity,'required')}
      ${select('unit','یکا',units,data.unit ?? 'm³')}
      ${input('trade','تخصص گروه',data.trade,'required')}
      ${number('crew','تعداد نفرات',data.crew,'required max="100000"')}
      ${number('hours','ساعت هر نفر در روز',data.hours,'required max="24"')}
      ${input('shift','نام شیفت',data.shift)}
      ${number('rate','نرخ پروژه · یکا / نفرساعت',data.rate)}
      </div><small>مقدار گنبد از بازنگری انتخاب‌شده خوانده می‌شود. نرخ پروژه اختیاری است.</small>
    </fieldset>
    <fieldset data-work><legend>گزارش‌های روزانه</legend>
      <small>برای هر روز یک ردیف؛ ساعت کار هر نفر را با ویرگول جدا کنید. اگر شروع واقعی خالی باشد، اولین تاریخ کارکرد در نظر گرفته می‌شود.</small>
      <div data-logs>${(data.logs ?? []).map(logRow).join('')}</div>
      ${control('log','ثبت کارکرد روز','plus')}
    </fieldset>
    <div class="plan-live" aria-live="polite"></div>
    <details data-work><summary>مقایسهٔ سناریوی تخصیص نیرو</summary>
      <div class="plan-grid">${number('alternate','تعداد نفرات پیشنهادی',null)}
      ${number('altHours','ساعت هر نفر در روز',null)}</div>
      <div data-scenario></div>
      <small>سناریوی آزمایشی ذخیره نمی‌شود. با نرخ یکسان و بدون تغییر بهره‌وری، روزهای کاری مقایسه می‌شوند.</small>
    </details>
    <details ${data.risks?.length || data.material || data.constraints || data.weather || data.source ? 'open' : ''}>
      <summary>تدارکات، ریسک، محدودیت‌ها و منابع</summary>
      <div class="plan-grid">
        ${input('material','نام مصالح',data.material)}
        ${number('materialQuantity','مقدار موردنیاز',data.materialQuantity)}
        ${select('materialUnit','یکای مصالح',{'':'انتخاب یکا',...units},data.materialUnit)}
        ${select('procurement','وضعیت تأمین',procurement,data.procurement)}
        ${reference('source','منبع یا شاهد کارکرد',['source','evidence'])}
        ${reference('weather','هواشناسی مؤثر',['weather'])}
      </div>
      ${input('constraints','محدودیت‌های اجرایی',data.constraints,'maxlength="1500"')}
      <div data-risks>${(data.risks ?? []).map(riskRow).join('')}</div>
      ${control('risk','افزودن ریسک','plus')}
    </details>
    </div>`}
  </section>`
}

function tokenize(value) {
  if (!value.trim()) return []
  return value.split(/[,،]/).map(entry => entry.trim())
}

export function mount(root, ctx) {
  const editor = root.querySelector('.plan-edit')
  if (!editor) return
  const { records, record } = ctx
  const byKey = new Map(records.map(row => [keyOf(row), row]))
  const query = selector => editor.querySelector(selector)
  const all = selector => [...editor.querySelectorAll(selector)]
  const control = (key, row = editor) => row.querySelector(`[data-plan="${key}"]`)
  const value = (key, row) => control(key,row).value.trim()
  const numeric = (key,row) => value(key,row) === '' ? null : Number(value(key,row))
  const ref = key => {
    if (!key) return null
    const target = byKey.get(key)
    if (!target) throw new Error('نسخهٔ قدیمی را حذف و مرجع جاری را انتخاب کنید.')
    return { id:target.id, version:target.version }
  }
  const read = () => {
    const milestone = value('type') === 'milestone'
    const target = ref(value('target'))
    if (!target) throw new Error('دارایی یا مدل مبنا را انتخاب کنید.')
    const metric = milestone ? null : value('metric') || null
    const plan = {
      wbs:value('wbs'), target, milestone, start:value('start'), finish:milestone ? value('start') : value('finish'),
      actualStart:(milestone ? value('actualFinish') : value('actualStart')) || null,
      actualFinish:value('actualFinish') || null,
      predecessors:all('[data-dep]:checked').map(input => ref(input.dataset.dep)),
      source:ref(value('source')), weather:ref(value('weather')), constraints:value('constraints'),
      material:value('material'), materialQuantity:numeric('materialQuantity'), materialUnit:value('materialUnit') || null,
      procurement:value('procurement'), risks:all('[data-risk]').map(row => ({
        id:row.dataset.risk, owner:value('owner',row), description:value('description',row), state:value('state',row),
      })), logs:[],
    }
    if (milestone) return plan
    const logs = all('[data-log]').map(row => ({
      id:row.dataset.log, date:value('date',row), note:value('note',row), completed:numeric('completed',row),
      hours:tokenize(value('work',row)).map(entry => {
        const digits = entry.replace(/[۰-۹]/g, char => String(char.charCodeAt(0) - 1776)).replace('٫','.')
        if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(digits)) throw new Error('ساعت کار هر نفر را با ویرگول جدا کنید.')
        return Number(digits)
      }),
    }))
    return { ...plan, metric, logs, quantity:metric ? byKey.get(value('target')).data[metric] : numeric('quantity'),
      unit:metric ? metricUnits[metric] : value('unit'), trade:value('trade'), shift:value('shift'),
      crew:numeric('crew'), hours:numeric('hours'), rate:numeric('rate'),
      weekdays:all('[data-day]:checked').map(input => Number(input.dataset.day)), holidays:tokenize(value('holidays')),
      actualStart:plan.actualStart ?? logs.map(log => log.date).sort()[0] ?? null }
  }
  const calculate = plan => estimate(plan,record ? {start:record.data.baselineStart,finish:record.data.baselineFinish} : plan)
  ctx.read = () => {
    const plan = read()
    calculate(plan)
    return plan
  }

  const live = query('.plan-live')
  const scenario = query('[data-scenario]')
  let manualQuantity = control('quantity').value
  let manualUnit = control('unit').value
  let linked = !!record?.data.metric
  function update() {
    const milestone = value('type') === 'milestone'
    for (const group of all('[data-work]')) {
      group.hidden = milestone
      for (const element of group.querySelectorAll('select,input,button')) element.disabled = milestone
    }
    const target = byKey.get(value('target'))
    control('metric').disabled = milestone || target?.kind !== 'dome'
    if (target && target.kind !== 'dome') control('metric').value = ''
    const metric = value('metric')
    if (metric) {
      if (!linked) {
        manualQuantity = control('quantity').value
        manualUnit = control('unit').value
      }
      control('unit').disabled = true
      control('quantity').value = target?.data[metric] ?? ''
      control('unit').value = metricUnits[metric]
    } else if (linked) {
      control('quantity').value = manualQuantity
      control('unit').value = manualUnit
    }
    linked = Boolean(metric)
    control('quantity').readOnly = linked
    scenario.innerHTML = ''
    try {
      const plan = read()
      const result = calculate(plan)
      const conflicts = plan.predecessors.map(ref => byKey.get(keyOf(ref))).filter(row =>
        row.data.finish >= plan.start || (plan.actualStart && row.data.actualFinish && row.data.actualFinish >= plan.actualStart))
      live.innerHTML = `<h3>برآورد مقدماتی · ورودی‌های فرم</h3>${indicators({...plan, ...result})}
        ${conflicts.length ? hint('تداخل با پایان پیش‌نیاز: ' + conflicts.map(row => row.code).join('، '),'warn') : ''}
        ${stale(target) || stale(record ?? {}) ? hint('مرجع یا فعالیت نیازمند بازبینی است؛ مبنای جاری محسوب نمی‌شود.','warn') : ''}
        ${plan.actualFinish && !milestone && result.progress !== 100 ? hint('پایان ثبت شده است؛ مقدار گزارش‌شده به هدف نرسیده یا نامشخص است.','warn') : ''}`
      if (milestone) return
      const altCrew = numeric('alternate')
      const altHours = numeric('altHours') ?? plan.hours
      if (Number.isInteger(altCrew) && altCrew > 0 && altCrew <= 100000 && altHours > 0 && altHours <= 24) {
        const alt = estimate({...plan, crew:altCrew, hours:altHours})
        scenario.innerHTML = attributes([
          ['نفرساعت برنامه',format(result.plannedManHours)],['نفرساعت پیشنهادی',format(alt.plannedManHours)],
          ['روز کاری باقیمانده',format(result.remainingDays)],['روز پیشنهادی باقیمانده',format(alt.remainingDays)],
        ])
      } else scenario.innerHTML = '<small>تعداد صحیح پیشنهادی را وارد کنید. ساعت خالی از برنامه گرفته می‌شود.</small>'
    } catch (error) {
      live.innerHTML = hint('برآورد آماده نیست: ' + error.message, 'warn')
    }
  }
  function click(event) {
    const button = event.target.closest('[data-plan-op]')
    if (!button) return
    const op = button.dataset.planOp
    if (op === 'remove') button.closest('.plan-row').remove()
    else {
      const rows = query(op === 'log' ? '[data-logs]' : '[data-risks]')
      rows.insertAdjacentHTML('beforeend', (op === 'log' ? logRow : riskRow)({ id:crypto.randomUUID() }))
      rows.lastElementChild.querySelector('input').focus()
    }
    editor.dispatchEvent(new Event('input',{bubbles:true}))
  }
  editor.addEventListener('click', click)
  editor.addEventListener('input', update)
  update()
  return () => {
    editor.removeEventListener('click', click)
    editor.removeEventListener('input', update)
  }
}
