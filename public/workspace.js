import {kinds,studios,pages,esc,num,badge,options,btn,icon,pointer,formError,reference,describe,hint,blank} from './ui.js'
import {contextLabels,measure} from '../src/domain/briefing.js'
import {thermal} from '../src/domain/thermal.js'
import {estimate} from '../src/domain/schedule.js'
import {consequences} from '../src/domain/impact.js'
import * as dome from './dome.js'
import * as gis from './site.js'
import * as planning from './planning.js'
import * as climate from './climate.js'
import * as review from './review.js'
import * as assistant from './assistant.js'

const modules={dome,site:gis,borehole:gis,weather:climate,energy:climate,activity:planning,report:review,assistant}
const prefixes={dome:'DOME',site:'SITE',borehole:'BH',weather:'WX',energy:'HT',activity:'ACT',report:'REP'}
const groups={
  'معماری و طراحی':['dome','model','calculation','asset'],
  'عمران و زمین':['site','borehole','source','evidence'],
  'انرژی و اقلیم':['weather','energy','dome','site'],
  'کنترل پروژه':['activity','report','decision','assistant'],
}
const help={
  dome:'طراحی پوسته، بازشو و رج‌چینی · متره مقدماتی',
  site:'موقعیت دارایی، مرز زمین و اندازه‌گیری در شبکه محلی',
  borehole:'مشاهدات زمین، لایه‌ها و نتایج هر نمونه',
  weather:'مشاهدات ایستگاه، داده مدل یا سری تمرینی',
  energy:'مقایسه اتلاف حرارت پوسته و سناریوی عایق',
  activity:'زمان‌بندی، منابع، ریسک و کارکرد روزانه',
  report:'انتخاب مستندات، ارائه و ثبت صورت‌جلسه نسخه‌دار',
  assistant:'کاوش در مستندات پروژه و تهیه پیش‌نویس',
}
function shortcuts(group,records) {
  return groups[group].map(key=>{
    const rows=records.filter(row=>row.kind===key)
    const detail=key==='assistant'?'جست‌وجو و جمع‌بندی':rows.length?num(rows.length)+' نسخه جاری':'شروع کار'
    return `<button type="button" data-action="go" data-page="${key}">${icon(pages[key][1],23)}<span>${pages[key][0]}<small>${detail}</small></span>${icon('arrow-up-left',16)}</button>`
  }).join('')
}
export function dashboardTools(workspace) {
  const {records,project}=workspace
  const start=project.role==='admin'?'کنترل پروژه':'معماری و طراحی'
  return `<section class="panel project-tools">
    <div class="role-tabs">${Object.keys(groups).map(group=>`<button type="button" data-group="${group}" aria-pressed="${group===start}">${group}</button>`).join('')}</div>
    <div class="work-links">${shortcuts(start,records)}</div>
  </section>
  <div class="entry-strip">${btn('go','طراحی سه‌بعدی گنبد','orbit','secondary','data-page="dome"')}${btn('go','نقشه سایت','map','secondary','data-page="site"')}
    ${btn('go','اتاق بررسی و گزارش','presentation','secondary','data-page="report"')}<span class="spacer"></span>
    ${btn('go','دفتر دارایی‌ها','boxes','link','data-page="asset"')}
  </div>`
}
function nextCode(kind,records) {
  let index=1
  const used=new Set(records.map(row=>row.code))
  while(used.has(prefixes[kind]+'-'+String(index).padStart(3,'0'))) index++
  return prefixes[kind]+'-'+String(index).padStart(3,'0')
}
export function workpage(state) {
  const {workspace,page:kind,focusId}=state
  const {records,project}=workspace
  const rows=records.filter(row=>row.kind===kind)
  const record=focusId===''?null:rows.find(row=>row.id===focusId)??rows[0]??null
  const canEdit=project.role!=='viewer'
  const ctx={kind,record,records,project,canEdit,connected:workspace.weatherConnected}
  state.studio=ctx
  const title=`<div class="page-title"><div><h1>${pages[kind][0]}</h1><p>${help[kind]}</p></div>`
  if(kind==='assistant') return title+'</div><div id="studio-body">'+assistant.render(ctx)+'</div>'
  const picker=`<div class="studio-picker">${rows.length?`<select aria-label="انتخاب نسخه برای کار" id="studio-select">
    <option value="">${canEdit?'ثبت مورد تازه':'انتخاب مورد'}</option>${options(Object.fromEntries(rows.map(row=>[row.id,describe(row)])),record?.id)}</select>`:''}
    ${canEdit && record?btn('create',kinds[kind][0]+' جدید','plus','primary',`data-kind="${kind}"`):''}</div>`
  const head=title+picker+'</div>'
  const needed={dome:'asset',site:'asset',borehole:'site',energy:'dome',weather:'site',activity:'asset'}[kind]
  if (needed && !records.some(row=>row.kind===needed)) {
    return head+blank('ابتدا '+kinds[needed][0]+' را ثبت کنید','برای حفظ ارتباط اطلاعات، به مرجع پروژه نیاز دارید.',
      btn('go',pages[needed][0],pages[needed][1],'primary',`data-page="${needed}"`),pages[kind][1])
  }
  if (!record && !canEdit && kind!=='report') return head+blank('نسخه‌ای ثبت نشده است','شما دسترسی مشاهده دارید.')
  const history=record?`<div class="studio-history">${reference(record,records)}${badge(record.status)}
    ${record.context!=='current'?hint(contextLabels[record.context]+'؛ برای ثبت نسخه تازه ابتدا مرجع را بازبینی کنید.','warn'):''}
    <span class="spacer"></span>${btn('show','تاریخچه و مقایسه','history','link',pointer(record))}</div>`:''
  const form=`<section class="panel save-strip">
    <label>عنوان<input name="studio-title" required maxlength="180" value="${esc(record?.title)}" placeholder="${kinds[kind][0]} پروژه"></label>
    <label>کد یکتا<input name="code" dir="ltr" required maxlength="40" pattern="[A-Z][A-Z0-9._\-]{1,39}" value="${esc(record?.code??nextCode(kind,records))}" ${record?'readonly':''}></label>
    <label>${record?'دلیل بازنگری':'مبنای ثبت'}<input name="studio-reason" required maxlength="1000" placeholder="شرح کوتاه تغییر یا منبع"></label>
    <button type="submit" class="primary">${icon('save',17)}${record?'ثبت نسخه جدید':'ثبت '+kinds[kind][0]}</button>
    ${formError}
  </section>`
  return head+history+`<form class="studio" data-form="studio" data-id="${esc(record?.id)}">
    <div id="studio-body">${modules[kind].render(ctx)}</div><div data-impact hidden></div>${canEdit?form:''}</form>`
}

export function impactPreview(record,records,draft) {
  const affected=consequences(record,records)
  if (!affected.length) return ''
  const difference=(label,before,after,unit)=>label+' '+measure(before,unit)+' ← '+measure(after,unit)
  const lines=affected.map(row=>{
    const {data}=row
    let detail='نیازمند بازبینی پس از ثبت'
    try {
      if (row.context==='current' && row.kind==='energy' && data.dome.id===record.id) {
        const next=thermal({...data,area:draft.shellArea,thickness:draft.parameters.thickness})
        detail=difference('انتقال با عایق',data.insulated.watts,next.insulated.watts,'W')
      }
      if (row.context==='current' && row.kind==='activity' && data.target.id===record.id && data.metric) {
        const quantity=draft[data.metric]
        const next=estimate({...data,quantity})
        detail=difference('مقدار',data.quantity,quantity,data.unit)+' · '+difference('نفرساعت مانده',data.remainingEffort,next.remainingEffort,'')
      }
    } catch { detail='پیش‌نمایش این وابستگی نامشخص است.' }
    return `<p>${reference(row,records)} · ${esc(detail)}</p>`
  })
  return `<section class="impact-readout"><h3>اثر هندسه · ثبت‌شده ← پیشنهادی</h3>${lines.join('')}
    <small>سایر ورودی‌ها ثابت فرض شده‌اند. نتایج وابسته فقط با ثبت بازنگری جداگانه تغییر می‌کنند.</small></section>`
}

export function mountPage(app,state,request,render,announce) {
  if (state.page==='dashboard') {
    for(const item of app.querySelectorAll('[data-group]')) item.onclick=()=>{
      for(const tab of app.querySelectorAll('[data-group]')) tab.setAttribute('aria-pressed',tab===item)
      app.querySelector('.work-links').innerHTML=shortcuts(item.dataset.group,state.workspace.records)
    }
    return
  }
  const selector=app.querySelector('#studio-select')
  if(selector) selector.onchange=()=>{
    state.focusId=selector.value
    render()
  }
  const root=app.querySelector('#studio-body')
  if(!root) return
  const ctx=state.studio
  Object.assign(ctx,{request,announce,downloadReport})
  if (ctx.record && ctx.kind==='dome') ctx.previewImpact=draft=>{
    const target=app.querySelector('[data-impact]')
    target.innerHTML=draft?impactPreview(ctx.record,ctx.records,draft):''
    target.hidden=!target.innerHTML
  }
  return modules[state.page].mount(root,ctx)
}

export function readStudio(state,form) {
  const {record,kind,read}=state.studio
  const data=read()
  const value=name=>form.querySelector('.save-strip [name="'+name+'"]').value.trim()
  return {data,title:value('studio-title'),reason:value('studio-reason'),
    ...(record?{version:record.version}:{kind,code:value('code')})}
}

export function confirmImpact(records,id,payload) {
  if (!id) return true
  const current=records.find(row=>row.id===id)
  const affected=consequences(current,records)
  payload.impact=affected.map(({id,version})=>({id,version}))
  if (!affected.length) return true
  return window.confirm(['اثر ثبت نسخه تازه «'+current.code+'»',
    'این موارد به نسخه پیشین وابسته می‌مانند و نیازمند بررسی خواهند بود:',
    ...affected.slice(0,12).map(describe), affected.length>12?'و '+num(affected.length-12)+' مورد دیگر':'',
    'نسخه‌های قبلی حفظ می‌شوند. ادامه می‌دهید؟'].join('\n'))
}

export async function downloadReport(path,record) {
  const response=await fetch(path+'/pdf?version='+record.version)
  if (!response.ok) throw Error((await response.json()).error)
  const link=document.createElement('a')
  link.href=URL.createObjectURL(await response.blob())
  link.download=record.code+'-v'+record.version+'.pdf'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
