import { badge, btn, code, esc, fields, hint, icon, kinds, num, options, reference } from './ui.js'
import { attention, brief, contextLabels, measure, statusName } from '../src/domain/briefing.js'

const modes = {
  all:'کاوش پروژه', checks:'موارد نیازمند پیگیری', calculations:'توضیح محاسبات', evidence:'مرور شواهد',
  meeting:'پیش‌نویس جلسه', report:'پیش‌نویس فنی',
}
const normalize = value => String(value).toLowerCase().replaceAll('ي','ی').replaceAll('ك','ک')
  .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776)).replaceAll('\u200c',' ')
const evaluationKinds = ['dome','site','borehole','energy','calculation','activity','weather']
const contextName = row => contextLabels[row.context] ?? 'زمینه نامشخص'
const cite = (row, records) => `<div class="assist-cite">${reference(row, records)}
  ${code(row.id)} ${badge(row.status)} <span class="badge ${row.context === 'current' ? 'neutral' : 'warn'}">${esc(contextName(row))}</span></div>`
const factList = facts => `<ul>${facts.map(line => `<li>${esc(line)}</li>`).join('')}</ul>`

export function checks(row, heads) {
  const notes = new Set(attention(row))
  const { data, kind } = row
  for (const link of row.links) {
    const head = heads.get(link.id)
    if (!head) notes.add('نسخهٔ مرجع در دسترس نیست: ' + link.id + ' / v' + link.version)
    else if (head.version !== link.version) notes.add('مرجع تغییر کرده: ' + head.code + ' / v' + link.version + ' → v' + head.version)
    else if (['disputed','failed','rejected'].includes(head.status)) notes.add('مرجع را بازبینی کنید: ' + head.code + ' / v' + head.version + ' · ' + statusName(head.status))
  }
  if (kind === 'calculation' && (data.uncertainty == null || data.uncertainty?.value === null)) notes.add('عدم قطعیت مشخص نشده است')
  if (kind === 'evidence' && data.confidence == null) notes.add('اطمینان شاهد نامشخص است')
  if (kind === 'decision' && row.status === 'proposed') notes.add('شواهد و محاسبهٔ تصمیم را پیش از بررسی تطبیق دهید')
  if (kind === 'activity') {
    if (data.conflicts.length) notes.add('تاریخ پایان پیش‌نیازها را با شروع کار تطبیق دهید')
    if (!data.milestone && !data.logs.length) notes.add('کارکرد واقعی نامشخص است')
    if (!data.milestone && data.actualFinish && data.progress !== 100) notes.add('پایان واقعی با مقدار گزارش‌شده تطبیق داده شود')
    if (data.risks.some(risk => risk.state === 'open')) notes.add('رسیدگی به ریسک‌های باز را پیگیری کنید')
  }
  if (kind === 'borehole' && !data.tests.length) notes.add('نتیجهٔ آزمایش ثبت نشده است')
  if (kind === 'knowledge' && data.conflict) notes.add('مرجع تعارض گزاره را بررسی کنید')
  if (kind === 'report' && data.approval !== 'approved') notes.add('پیش‌نویس گزارش بدون تصویب است')
  return [...notes]
}

function explanation(row) {
  const { data, kind } = row
  const lines = [...brief(row)]
  if (kind === 'calculation') {
    for (const key of ['radius','innerRadius','height','thickness','courseHeight','uncertainty']) {
      if (!Object.hasOwn(data,key)) continue
      const input = data[key]
      const value = typeof input === 'object' && input !== null ? input.value : input
      lines.push(fields[key] + ': ' + measure(value,input?.unit ?? (key === 'uncertainty' ? '%' : 'm')))
    }
  }
  if (kind === 'activity' && !data.milestone) {
    lines.push('نفرساعت برنامه = تعداد نفرات × ساعت هر نفر در روز × تعداد روز کاری: ' +
      [data.crew, data.hours, data.workingDays].join(' × '))
  }
  if (kind === 'energy') lines.push('اختلاف دمای داخل و خارج × مساحت × ضریب انتقال حرارت؛ برآورد مقدماتی')
  if (kind === 'evidence') lines.push('متن شاهد: ' + data.content.slice(0, 500) + (data.content.length > 500 ? '…' : ''))
  if (kind === 'document') lines.push(data.content.slice(0, 350) + (data.content.length > 350 ? '…' : ''))
  if (data.method) lines.push('روش: ' + data.method)
  if (data.assumptions) lines.push(...[data.assumptions].flat())
  if (data.execution?.id || data.fingerprint) lines.push('ارجاع اجرا: ' + (data.execution?.id ?? data.fingerprint))
  return lines.filter(line => typeof line === 'string' && line.trim())
}

function indexRows(records) {
  const heads = new Map(records.map(row => [row.id,row]))
  return records.map(row => {
    const notes = checks(row, heads)
    const facts = explanation(row)
    const text = normalize([row.title, row.id, row.code, kinds[row.kind]?.[0], row.kind, statusName(row.status),
      contextName(row),row.reason,row.actor,...facts,...notes,row.data.content ?? '',...row.links.map(link => heads.get(link.id)?.code)].join(' '))
    return { row, notes, facts, text }
  })
}

function retrieve(index, mode, kind, query) {
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean)
  return index.filter(({ row, notes, text }) => {
    if (kind && kind !== row.kind) return false
    if (mode === 'checks' && !notes.length) return false
    if (mode === 'calculations' && !evaluationKinds.includes(row.kind)) return false
    if (mode === 'evidence' && !['evidence','source','knowledge'].includes(row.kind)) return false
    if (mode === 'meeting' && !notes.length && !['activity','decision'].includes(row.kind)) return false
    return terms.every(term => text.includes(term))
  }).sort((left,right) => Number(!!right.notes.length) - Number(!!left.notes.length) || left.row.code.localeCompare(right.row.code))
}

function item({row,notes,facts}, mode, records) {
  const detail = ['report','calculations','evidence'].includes(mode)
  const draft = mode === 'report' || mode === 'meeting'
  const shown = detail ? facts : facts.slice(0,2)
  return `<article data-assist-record="${esc(row.id)}">
    <small>${esc(kinds[row.kind]?.[0])}${row.data.certified === false || row.data.validationStatus === 'preliminary' ? ' · مقدماتی، بدون گواهی' : ''}</small>
    ${cite(row,records)}
    ${factList(shown)}
    ${notes.length ? `<div class="assist-checks"><b>${draft ? 'پیشنهاد پیگیری' : 'نکات بررسی'}</b>${factList(notes)}</div>` : ''}
    ${row.links.length ? `<details><summary>ارجاع‌های نسخه‌دار · ${num(row.links.length)}</summary>
      ${row.links.map(ref => `<div class="assist-cite">${reference(ref,records)} ${code(ref.id)}</div>`).join('')}
      </details>` : ''}
    <div class="inline">${row.version > 1 ? '<button type="button" class="link" data-assist="compare">مقایسه با نسخهٔ قبل</button>' : ''}
    <button type="button" class="link" data-assist="verify">آزمون یکپارچگی این نسخه</button></div>
    <div data-response aria-live="polite"></div></article>`
}

function results(ctx, index, mode, kind, query, limit) {
  const matches = retrieve(index,mode,kind,query)
  const draft = mode === 'meeting' || mode === 'report'
  if (!matches.length) return hint('در فهرست بارگذاری‌شده موردی با این شرایط پیدا نشد. وضعیت داده‌های دیگر نامشخص است.')
  return `<div class="inline"><h3>${esc(modes[mode])} · ${esc(ctx.project.name)}</h3>
      <span class="spacer"></span><span class="count">${num(Math.min(matches.length,limit))} از ${num(matches.length)} مرجع</span></div>
    ${draft ? hint('پیشنهاد بر مبنای موارد فهرست‌شده؛ پیش از تهیهٔ سند، نسخه‌ها، محدودیت‌ها و منابع را در اتاق بررسی مرور کنید.','warn') : ''}
    ${matches.slice(0,limit).map(hit => item(hit,mode,ctx.records)).join('')}
    ${matches.length > limit ? '<button type="button" class="secondary" data-assist="more">نمایش موارد بیشتر</button>' : ''}
    ${draft ? btn('go','انتخاب منابع در اتاق بررسی','presentation','primary','data-page="report"') : ''}`
}

export function answer(ctx, {mode='all',kind='',query=''} = {}) {
  return results(ctx,indexRows(ctx.records),mode,kind,query,12)
}

export function render(ctx) {
  return `<section class="panel assistant"><div class="assist-controls">
    ${hint('دستیار محلی و قاعده‌محور است؛ مدل زبانی متصل نیست. پیشنهادها ذخیره یا تصویب نمی‌شوند.')}
    <div class="inline"><label class="search">${icon('search')}
      <input type="search" data-assist-query placeholder="جست‌وجو در عنوان، کد، شاهد، وضعیت یا روش…" aria-label="کاوش در پروژه"></label>
      <select data-assist-kind aria-label="نوع مرجع">${options({'':'همهٔ مراجع',...Object.fromEntries(
        Object.entries(kinds).filter(([key]) => ctx.records.some(row => row.kind === key)).map(([key,[name]]) => [key,name]))},'')}</select></div>
    <div class="inline" role="group" aria-label="نوع پاسخ">${Object.entries(modes).map(([key,name]) =>
      `<button type="button" class="secondary" data-mode="${key}" aria-pressed="${key === 'all'}">${name}</button>`).join('')}</div>
    </div><div class="assist-output" aria-live="polite">${answer(ctx)}</div></section>`
}

const showText = value => value === undefined ? 'ثبت نشده' : value === null ? 'نامشخص' :
  typeof value === 'string' ? value : JSON.stringify(value)
export async function investigate(ctx, row, operation) {
  const path = '/api/projects/' + ctx.project.id + '/records/' + row.id
  if (operation === 'verify') {
    const result = await ctx.request(path + '/verify?version=' + row.version)
    return result.valid === true && result.hash === row.hash ? hint('یکپارچگی بازنگری و بازسازی آن تأیید شد. این آزمون اعتبار فنی را تعیین نمی‌کند.') :
      hint('یکپارچگی این بازنگری تأیید نشد؛ پیش از استناد، تاریخچه را بررسی کنید.','warn')
  }
  const {history} = await ctx.request(path)
  const previous = history.find(item => item.id === row.id && item.version === row.version - 1)
  if (!previous) return hint('نسخهٔ پیشین در دسترس نیست؛ مقایسه نامشخص است.','warn')
  const values = item => ({title:item.title,status:statusName(item.status),...item.data,
    ...(item.data.attachment ? {attachment:item.data.attachment.name} : {}),reason:item.reason})
  const before = values(previous)
  const after = values(row)
  const changed = [...new Set([...Object.keys(before),...Object.keys(after)])].filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
  return `<h3>بازنگری پیشین · زمینهٔ تاریخی</h3>${cite({...previous,context:'unknown'},ctx.records)}
    <div class="scroller"><table><thead><tr><th>ویژگی</th><th>${code('v' + previous.version)}</th><th>${code('v' + row.version)}</th></tr></thead>
    <tbody>${changed.map(key => `<tr><th>${esc(fields[key] ?? key)}</th><td><pre dir="auto">${esc(showText(before[key]))}</pre></td>
      <td><pre dir="auto">${esc(showText(after[key]))}</pre></td></tr>`).join('')}</tbody></table></div>`
}

export function mount(root,ctx) {
  const section = root.querySelector('.assistant')
  const output = section.querySelector('.assist-output')
  const query = section.querySelector('[data-assist-query]')
  const scope = section.querySelector('[data-assist-kind]')
  const index = indexRows(ctx.records)
  let mode = 'all'
  let limit = 12
  function refresh() {
    output.innerHTML = results(ctx,index,mode,scope.value,query.value,limit)
  }
  function filter() {
    limit = 12
    refresh()
  }
  async function click(event) {
    const button = event.target.closest('[data-assist],[data-mode]')
    if (!button) return
    if (button.dataset.mode) {
      mode = button.dataset.mode
      section.querySelectorAll('[data-mode]').forEach(item => item.setAttribute('aria-pressed', String(item === button)))
      filter()
      return
    }
    if (button.dataset.assist === 'more') {
      limit += 12
      refresh()
      return
    }
    const article = button.closest('article')
    const row = ctx.records.find(record => record.id === article.dataset.assistRecord)
    const result = article.querySelector('[data-response]')
    const buttons = article.querySelectorAll('[data-assist]')
    buttons.forEach(item => { item.disabled = true })
    result.textContent = 'در حال بررسی…'
    try { result.innerHTML = await investigate(ctx,row,button.dataset.assist) }
    catch { result.innerHTML = hint('بازیابی نسخه ممکن نشد. وضعیت نامشخص است. اتصال و دسترسی پروژه را بررسی کنید.','warn') }
    finally { buttons.forEach(item => { item.disabled = false }) }
  }
  section.addEventListener('click',click)
  query.addEventListener('input',filter)
  scope.addEventListener('change',filter)
  return () => {
    section.removeEventListener('click',click)
    query.removeEventListener('input',filter)
    scope.removeEventListener('change',filter)
  }
}
