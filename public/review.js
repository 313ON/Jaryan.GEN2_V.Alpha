import {esc,options,reference,hint,badge,code,date,icon,btn,kinds,pointer,blank,describe} from './ui.js'
import {brief,formats,attention,contextLabels} from '../src/domain/briefing.js'
import {preview as dome} from './dome.js'
import {preview as site} from './site.js'
import {preview as work} from './planning.js'

const views={dome,site,borehole:site,activity:work}
const order=['asset','dome','site','borehole','weather','energy','activity','model','calculation','decision','evidence','knowledge','source']
const candidates=records=>order.flatMap(kind=>records.filter(row=>row.kind===kind))
const pin=row=>({id:row.id,version:row.version})
const supported={soil:['site','borehole','evidence'],inspection:['activity','site','evidence'],calculation:['energy','calculation','dome'],
  material:['dome','activity','source'],daily:['activity'],weekly:['activity'],decisions:['decision','evidence']}

export function render({records,project,record}) {
  const rows=candidates(records)
  const checked=row=>!record || record.data.sources.some(ref=>ref.id===row.id && ref.version===row.version)
  return `<section class="panel meeting-options">
    ${record?`<div class="inline">${btn('show','متن ثبت‌شده','file-text','secondary',pointer(record))}
      <button type="button" data-pdf class="primary">${icon('download')} PDF نسخه ${record.version}</button>
      <small>خروجی به نسخه ثبت‌شده تعلق دارد. انتخاب‌های زیر پیش‌نویس نسخه بعدی هستند.</small></div>`:''}
    ${record?.context==='stale'?hint('نسخه‌های تغییرکرده از پیش‌نویس کنار گذاشته شده‌اند. برای استفاده از مرجع تازه، آن را دوباره انتخاب کنید.','warn'):''}
    <div class="inline"><label>نوع گزارش<select name="format">${options(formats,record?.data.format??'meeting')}</select></label>
      <button type="button" class="secondary" data-suggest>انتخاب متناسب با گزارش</button>
      <button type="button" class="link" data-clear>پاک کردن انتخاب</button>
      <span class="spacer"></span><button type="button" data-present class="primary">${icon('presentation')}نمایش جلسه</button></div>
    <details><summary>انتخاب منابع و بخش‌ها</summary><div class="meeting-select">${rows.map(row=>`<label><input type="checkbox" value="${esc(row.id)}" ${checked(row)?'checked':''}><span>${esc(describe(row))}<small>${kinds[row.kind][0]} · ${contextLabels[row.context]}</small></span></label>`).join('')}</div></details>
    <label>یادداشت و پیگیری‌های جلسه<textarea maxlength="8000" name="notes" placeholder="جمع‌بندی، مسئول و موعد پیگیری">${esc(record?.data.notes)}</textarea></label>
  </section><article class="meeting panel"><div class="meeting-head"><div><small>جریان / بررسی مهندسی · پیش‌نویس بدون تصویب</small>
    <h2>${esc(project.name)}</h2>${code(project.id)}</div><button type="button" class="secondary" data-leave>خروج از ارائه · Esc</button></div>
    <div data-presentation></div><div data-minutes></div></article>`
}
export function mount(root,ctx) {
  const find=selector=>root.querySelector(selector)
  const boxes=[...root.querySelectorAll('.meeting-select input')]
  const rows=candidates(ctx.records)
  const selected=()=>rows.filter((row,index)=>boxes[index].checked)
  const format=()=>find('[name=format]').value
  const notes=()=>find('[name=notes]').value.trim()
  const meeting=find('.meeting')
  function refresh() {
    const records=selected()
    const open=records.filter(row=>attention(row).length)
    const changed=records.filter(row=>row.version>1)
    find('[data-presentation]').innerHTML=records.length?`<div class="meeting-overview"><h2>${formats[format()]} · ${records.length} مرجع</h2>
      <p>موارد نیازمند بررسی: ${open.length} · دارای بازنگری: ${changed.length}</p>
      ${open.map(row=>`<div>${reference(row,records)} ${esc(attention(row).join('، '))}</div>`).join('')}
      ${changed.length?`<details><summary>علت آخرین تغییرها</summary>${changed.map(row=>`<p>${reference(row,records)} ${esc(row.reason)}</p>`).join('')}</details>`:''}</div>
      ${records.map(row=>`<section class="meeting-section"><div class="inline"><h3>${kinds[row.kind][0]}</h3>
        ${reference(row,records)}${badge(row.status)}<small>${contextLabels[row.context]} · ${date(row.at,true)}</small></div>
        ${views[row.kind]?.(row,records)??''}
        ${brief(row).map(line=>`<p dir="auto">${esc(line)}</p>`).join('')}
        ${row.links.length?`<div class="inline"><small>مراجع</small>${row.links.map(link=>reference(link,ctx.records)).join('')}</div>`:''}
        ${row.data.method?`<small>${code(row.data.method)} · ${code(row.id)}</small>`:''}</section>`).join('')}`
      :blank('بخشی انتخاب نشده است','برای تنظیم صورت‌جلسه، منابع پروژه را انتخاب کنید.')
  }
  const syncNotes=()=>{find('[data-minutes]').textContent=notes()}
  const leave=()=>{meeting.classList.remove('presenting');find('[data-present]').focus()}
  const onKey=event=>{ if(event.key==='Escape' && meeting.classList.contains('presenting') && !document.querySelector('dialog[open]')) leave() }
  find('[data-present]').onclick=()=>{
    meeting.classList.add('presenting')
    meeting.scrollTop=0
    find('[data-leave]').focus()
  }
  find('[data-leave]').onclick=leave
  document.addEventListener('keydown',onKey)
  find('[data-suggest]').onclick=()=>{
    boxes.forEach((box,index)=>{box.checked=(supported[format()]??order).includes(rows[index].kind)})
    refresh()
  }
  find('[data-clear]').onclick=()=>{boxes.forEach(box=>{box.checked=false});refresh()}
  if(ctx.record) find('[data-pdf]').onclick=async()=>{
    try { await ctx.downloadReport('/api/projects/'+ctx.project.id+'/records/'+ctx.record.id,ctx.record) }
    catch(error) { ctx.announce(error.message) }
  }
  root.addEventListener('change',refresh)
  find('[name=notes]').oninput=syncNotes
  ctx.read=()=>{
    const sources=selected().map(pin)
    if(!sources.length) throw Error('حداقل یک منبع را انتخاب کنید.')
    return {format:format(),sources,notes:notes()}
  }
  refresh()
  syncNotes()
  return ()=>document.removeEventListener('keydown',onKey)
}
