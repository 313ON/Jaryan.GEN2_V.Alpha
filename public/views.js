import { brand, icon, esc, num, date, fields, pages, kinds, roles, statuses, reviews, code, version, badge, btn, tool, pointer, blank, options, hint, addRecord, reference, display, dialogHead } from './ui.js'

import { studios } from './ui.js'
import { brief } from '../src/domain/briefing.js'
import { dashboardTools, workpage } from './workspace.js'

const descriptions = {
  asset:'دارایی‌های فیزیکی، موقعیت و رابطه والد و فرزند',
  model:'مدل‌های معنایی و ویژگی‌های وابسته به نسخه مشخص دارایی',
  calculation:'برآوردهای هندسی اولیه و قابل بازاجرا، بدون تأییدیه سازه‌ای',
  source:'ثبت متن، نشانی، هویت و نسخه منابع و بسته‌های دانش',
  evidence:'ردیابی منبع، یکپارچگی محتوا و وضعیت اعتبارسنجی',
  decision:'مسیر پیشنهاد تا تصویب، با ارجاع به محاسبات و شواهد',
  document:'سندهای تولیدشده از نسخه مشخص اطلاعات مهندسی',
  knowledge:'ثبت گزاره‌های داخلی و خارجی و ارزیابی اعتبار آن‌ها',
  revisions:'برای بازسازی و مقایسه نسخه‌ها، یک مورد را انتخاب کنید.',
  audit:'سلامت سرویس و سابقه رویدادهای پروژه',
  management:'اطلاعات حساب، دسترسی اعضای پروژه و مدیریت سازمان‌ها',
}
const contexts = { stale:'پیوند قدیمی',conflicting:'تعارض',unknown:'زمینه نامشخص' }
const pending = row => reviews[row.kind]?.initial === row.status
const navigate = (key, label, glyph) => btn('go',label,glyph,'link',`data-page="${key}"`)
const administer = (task, label, glyph, id = '', classes = 'secondary') =>
  btn('admin',label,glyph,classes,`data-task="${task}" data-id="${esc(id)}"`)
const tile = kind => `<span class="tile ${kind}">${icon(kinds[kind][2],20)}</span>`
const panel = (title, content, action = '', classes = '') => `<section class="panel ${classes}"><div class="panel-title"><h2>${esc(title)}</h2>${action}</div>${content}</section>`
const table = (headings,rows) => `<div class="scroller"><table><thead><tr>${headings.map(item => `<th scope="col">${esc(item)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`
const nameOf = (session, orgId) => session.organizations.find(row => row.id === orgId)?.name ?? ''
const canWrite = workspace => workspace.project.role !== 'viewer'

export function shell({ session, workspace, page, health }, body) {
  const project = workspace?.project
  const { user,demo,projects } = session
  const nav = keys => keys.filter(key => project || key === 'management').map(key => `<button data-action="go" data-page="${key}" ${key === page ? 'aria-current="page"' : ''}>${icon(pages[key][1])}${pages[key][0]}</button>`).join('')
  return `<a class="skip" href="#main">پرش به محتوای اصلی</a><div class="shell">
    <button class="shade" data-action="menu" aria-label="بستن فهرست"></button>
    <aside id="sidebar"><div class="rail-brand">${brand}${tool('menu','بستن فهرست','x')}</div>
      <nav aria-label="فهرست اصلی">${nav(['dashboard'])}
        ${project ? `<small>طراحی و کارگاه</small>${nav(Object.keys(studios))}${nav(['assistant'])}
        <details ${kinds[page] && !studios[page]?'open':''}><summary>دفتر مهندسی</summary>
          ${nav(Object.keys(kinds).filter(key=>!studios[key]))}</details>` : ''}
        <small>مدیریت</small>${nav(['revisions','audit','management'])}
      </nav>
      <div class="account"><button data-action="go" data-page="management">
        <span class="avatar">${esc(user.name.slice(0,1))}</span><span><b>${esc(user.name)}</b><small>${roles[project?.role] ?? 'حساب کاربری'}</small></span>
      </button>${tool('logout',demo ? 'خروج از نسخه آزمایشی' : 'خروج','log-out')}</div>
    </aside>
    <div class="stage">
      <header class="topbar">
        ${tool('menu','فهرست','menu','aria-controls="sidebar"')}
        ${project ? `<div class="project-picker">${icon('folder-open',22)}<label>${esc(nameOf(session,project.orgId))}
          <select aria-label="انتخاب پروژه" id="project">${options(Object.fromEntries(projects.map(item => [item.id,item.name])),project.id)}</select>
        </label></div>` : brand}
        <div class="spacer"></div>
        ${project ? `<button data-action="search" class="quick-search" aria-label="جست‌وجو در پروژه">${icon('search',18)}<span>جست‌وجو در پروژه</span><kbd>Ctrl K</kbd></button>` : ''}
        ${tool('refresh','تازه‌سازی','refresh-cw')}
        ${project ? `<button class="health-pill ${health?.status !== 'ok' ? 'offline' : ''}" data-action="go" data-page="audit"><i></i>${health?.status === 'ok' ? 'سامانه فعال' : 'اختلال سامانه'}</button>` : ''}
      </header>
      ${demo ? `<div class="demo-ribbon">${icon('flask-conical',16)} محیط آزمایشی · داده‌های ساختگی و مشترک ${btn('logout','خروج از آزمایش','log-out','link')}</div>` : ''}
      ${health?.status !== 'ok' ? hint('سامانه در وضعیت محدود است. پیش از ثبت تغییرات، وضعیت سرویس را بررسی کنید.','warn') : ''}
      <main id="main" tabindex="-1">${body}</main>
    </div>
  </div>`
}
function activity(records) {
  return records.length ? `<ol class="timeline">${records.map(row => `<li><button data-action="show" ${pointer(row)}>
    ${tile(row.kind)}<span class="truncate"><b>${esc(row.title)}</b><small>${esc(row.actor)} · ${date(row.at)}</small></span>${version(row.version)}
  </button></li>`).join('')}</ol>` : blank('هنوز تغییری ثبت نشده است','نسخه‌های تازه اینجا نمایش داده می‌شوند.')
}
function dashboard(workspace,demo) {
  const { project,records,members } = workspace
  const queue = records.filter(row => pending(row) || contexts[row.context])
  const counts = `${num(members.length)} عضو · ${num(records.length)} مورد مهندسی · ${num(records.reduce((sum,row) => sum + row.version,0))} نسخه`
  return `<div class="page-title"><div><h1>${esc(project.name)}</h1><p>${counts}</p></div>${canWrite(workspace) ? btn('new','ثبت مورد جدید','plus','primary') : ''}</div>
    ${dashboardTools(workspace)}
    ${demo && !records.some(row=>row.code==='DEMO-DOME')?`<div class="inline demo-intro">${btn('scenario','افزودن نمونه یکپارچه','flask-conical','secondary')}<small>۱۰ رکورد ساختگی مرتبط شامل مدل، گمانه، اقلیم و برنامه به محیط آزمایشی افزوده می‌شود.</small></div>`:''}
    ${records.length ? `<div class="columns">
      ${panel('مسیر شواهد',graph(records),navigate('knowledge','کاوش دانش','network'),'graph-panel')}
      ${panel('آخرین تغییرات',activity(records.slice(0,5)),navigate('revisions','همه','arrow-left'))}
    </div>
    ${panel('نیازمند بررسی',queue.length ? recordTable(queue,records) : blank('مورد بازی برای بررسی نیست','شواهد نامشخص، تصمیم‌های پیشنهادی و پیوندهای قدیمی اینجا نمایش داده می‌شوند.','','list-checks'),`<span class="count">${num(queue.length)}</span>`)}`
    : `<section class="welcome"><div><h2>با ثبت یک دارایی شروع کنید</h2><p>مدل‌ها، محاسبات و شواهد به نسخه مشخص هر دارایی پیوند می‌خورند.</p>
      ${canWrite(workspace) ? addRecord('asset','ثبت اولین دارایی') : hint('شما دسترسی مشاهده دارید.')}</div><img src="/dome.svg" alt=""></section>`}`
}

function node(record, relation, ref = record) {
  if (!record) return ''
  return `<button class="node" data-action="show" ${pointer(ref)}>
    ${tile(record.kind)}<span class="truncate"><small>${esc(relation)} · ${version(ref.version)}</small>
    <b>${record.version === ref.version ? esc(record.title) : code(record.code)}</b></span></button>`
}
export function graph(records, focus) {
  const selected = records.find(row => row.id === focus) ?? records.find(row => row.kind === 'decision') ?? records.find(row => row.links.length) ?? records[0]
  if (!selected) return ''
  const outgoing = selected.links.map(edge => node(records.find(row => row.id === edge.id),fields[edge.type] ?? edge.type,edge)).join('')
  const incoming = records.filter(row => row.links.some(edge => edge.id === selected.id && edge.version === selected.version))
    .map(row => node(row,kinds[row.kind][0])).join('')
  return `<div id="graph">
    <div class="graph-select"><label>کانون نمودار<select id="focus">${options(Object.fromEntries(records.map(row => [row.id,`${row.title} · ${row.code}`])),selected.id)}</select></label>${badge(selected.status)}</div>
    <div class="graph-scroll"><div class="graph">
      <div class="branch"><small>منابع این نسخه</small>${outgoing || '<small>بدون منبع پیوندی</small>'}</div>
      <div class="origin">${node(selected,kinds[selected.kind][0])}</div>
      <div class="branch"><small>ارجاع به این نسخه</small>${incoming || '<small>بدون ارجاع</small>'}</div>
    </div></div>
  </div>`
}
function summary(row, records) {
  const { data } = row
  const linked = ref => ref ? code(records.find(head => head.id === ref.id)?.code ?? '—')+' '+version(ref.version) : '—'
  switch (row.kind) {
    case 'asset': return `${esc(data.category)} · ${esc(data.location)}${data.identityReference ? `<small>شناسه مرجع: ${code(data.identityReference)}</small>` : ''}${data.parent ? `<small>والد: ${linked(data.parent)}</small>` : ''}`
    case 'model': return `${esc(data.modelType)} · ${linked(data.asset)}`
    case 'calculation': return data.value == null ? esc(data.error) : code(`${data.value} ${data.unit}`)
    case 'decision': return linked(data.target)
    case 'knowledge': return `${data.origin === 'external' ? 'خارجی' : 'داخلی'} · ${esc(data.source)}<small>${data.packageRef ? linked(data.packageRef) : 'بدون هویت بسته دانش'}</small>`
    case 'source': return `${data.purpose === 'knowledge-package' ? 'بسته دانش' : data.purpose === 'field-record' ? 'ثبت میدانی' : 'مرجع'} · ${data.locator ? `<bdi>${esc(data.locator)}</bdi>` : 'بدون نشانی'}`
    case 'evidence': return `${esc(data.source)} · ${data.confidence == null ? 'نامشخص' : num(data.confidence)+'٪'}<small>${data.sourceRef ? linked(data.sourceRef) : 'بدون پیوند به منبع'}</small>`
    case 'document': return linked(data.source)
    default: return esc(brief(row)[0])
  }
}
export function recordTable(rows, records) {
  if (!rows.length) return blank('نتیجه‌ای پیدا نشد','عبارت جست‌وجو یا فیلترها را تغییر دهید.','','search')
  return table(['عنوان و کد','نسخه','وضعیت','مشخصات','آخرین تغییر',''],rows.map(row => `<tr>
    <td><button data-action="show" class="record" ${pointer(row)}>${tile(row.kind)}<span><b>${esc(row.title)}</b>${code(row.code)}</span></button></td>
    <td>${version(row.version)}</td><td>${badge(row.status)}${contexts[row.context] ? `<small class="alert">${contexts[row.context]}</small>` : ''}</td>
    <td class="summary">${summary(row,records)}</td><td>${date(row.at,true)}<small>${esc(row.actor)}</small></td>
    <td>${tool('show','مشاهده جزئیات','chevron-left',pointer(row))}</td></tr>`).join(''))
}
export function filterBar(records, page) {
  const states = Array.from(new Set(records.map(row => row.status)))
  return `<div class="filters"><label class="search">${icon('search',18)}<input type="search" id="query" placeholder="جست‌وجوی عنوان، کد یا محتوا…" aria-label="جست‌وجو"></label>
    ${!kinds[page] ? `<select id="kind" aria-label="نوع"><option value="">همه انواع</option>${options(Object.fromEntries(Object.entries(kinds).map(([key,[title]]) => [key,title])))}</select>` : ''}
    <select id="status" aria-label="وضعیت"><option value="">همه وضعیت‌ها</option>${options(Object.fromEntries(states.map(key => [key,statuses[key]])))}</select>
  </div>`
}
function catalog(page, workspace) {
  const rows = workspace.records.filter(row => page === 'revisions' || row.kind === page)
  if (!rows.length) return `<section class="panel">${blank('هنوز موردی ثبت نشده است',page === 'revisions' ? 'با ثبت نخستین مورد، تاریخچه فعال می‌شود.' : descriptions[page],'',pages[page][1])}</section>`
  return `${page === 'knowledge' ? panel('شبکه دانش',graph(workspace.records,rows[0].id)) : ''}
    ${page === 'decision' ? panel('خط زمانی تصمیم‌ها',activity(rows.slice(0,5))) : ''}
    <section class="panel">${filterBar(rows,page)}<div id="results">${recordTable(rows,workspace.records)}</div></section>`
}
function management({ session, workspace }) {
  const { demo,user,organizations } = session
  const { project,members } = workspace ?? {}
  const admin = project?.role === 'admin' && !demo
  const me = `<div class="account-line"><div><b>${esc(user.name)}</b><small dir="ltr">${esc(user.email)}</small></div>
    ${!demo ? `<div class="actions">${administer('profile','ویرایش نام','pencil')}${administer('password','گذرواژه','key-round')}</div>` : ''}</div>`
  const orgs = organizations.map(org => `<div class="account-line"><div><b>${esc(org.name)}</b><small>${roles[org.role]}</small></div>
    ${org.role === 'owner' && !demo ? `<div class="actions">${administer('renameOrg','ویرایش','pencil',org.id)}${administer('project','پروژه جدید','plus',org.id)}</div>` : ''}</div>`).join('')
  return `${demo ? hint('مدیریت اعضا، حساب و سازمان در محیط آزمایشی غیرفعال است.') : ''}${panel('حساب کاربری',me)}
    ${project ? panel(`اعضای ${project.name}`,table(['نام','ایمیل','دسترسی',''],members.map(member => `<tr><td>${esc(member.name)}</td><td>${code(member.email)}</td><td>${roles[member.role]}</td><td>${admin ? administer('member','تغییر نقش','user-cog',member.id,'link') : ''}</td></tr>`).join('')),admin ? `<div class="actions">${administer('renameProject','نام پروژه','pencil')}${administer('member','افزودن عضو','user-plus')}</div>` : '') : ''}
    ${panel('سازمان‌ها',orgs,!demo ? administer('organization','سازمان جدید','plus') : '')}`
}
function audit({workspace,health}) {
  const events = workspace.audit
  return `${panel('وضعیت سرویس',`<div class="account-line"><span>پایگاه داده: ${code(health?.database ?? '—')}</span><span>نسخه: ${code(health?.version ?? '—')}</span><span>${health?.mode === 'demo' ? 'آزمایشی' : 'محلی'}</span></div>`,btn('refresh','به‌روزرسانی','refresh-cw'))}
    ${panel('وقایع پروژه',events.length ? table(['زمان','عامل','رویداد','موضوع','جزئیات'],events.map(event => `<tr><td>${date(event.at,true)}</td><td>${esc(event.actor)}</td><td>${code(event.action)}</td><td>${code(workspace.records.find(row => row.id === event.target)?.code ?? event.target)}</td><td><details><summary>نمایش</summary><pre dir="ltr">${esc(JSON.stringify(event.detail,null,2))}</pre></details></td></tr>`).join('')) : blank('رویدادی وجود ندارد','پس از تغییرات، اطلاعات اینجا نمایش داده می‌شود.'))}`
}
export function pageBody(state) {
  const { page,workspace } = state
  if (page === 'dashboard') return dashboard(workspace,state.session.demo)
  if (studios[page] || page==='assistant') return workpage(state)
  const action = kinds[page] && canWrite(workspace) ? addRecord(page) : ''
  return `<div class="page-title"><div><h1>${pages[page][0]}</h1><p>${descriptions[page]}</p></div>${action}</div>
    ${page === 'management' ? management(state) : page === 'audit' ? audit(state) : catalog(page,workspace)}`
}

function changes(record) {
  return {title:record.title,status:record.status,...record.data,actor:record.actor,at:record.at,reason:record.reason}
}
export function comparison(record, other, records) {
  const current = changes(record)
  const previous = changes(other)
  const keys = [...new Set([...Object.keys(current),...Object.keys(previous)])].filter(key => JSON.stringify(current[key]) !== JSON.stringify(previous[key]))
  return table(['ویژگی',`نسخه ${num(other.version)}`,`نسخه ${num(record.version)}`],keys.map(key =>
    `<tr><th scope="row">${esc(fields[key] ?? key)}</th><td>${display(key,previous[key],records)}</td><td>${display(key,current[key],records)}</td></tr>`).join(''))
}
function definitions(entries, records) {
  return `<dl class="attributes">${Object.entries(entries).map(([key,value]) =>
    `<dt>${esc(fields[key] ?? key)}</dt><dd>${display(key,value,records)}</dd>`).join('')}</dl>`
}
function domeResult(data) {
  const { courses, bagLength, value } = data
  const radius = data.radius?.value ?? data.radius
  const height = data.height?.value ?? data.height
  const courseHeight = data.courseHeight?.value ?? data.courseHeight
  if (!courses?.length) return ''
  const scale = Math.min(240 / radius, 190 / height)
  const top = 212 - height * scale
  const left = 300 - radius * scale
  const right = 300 + radius * scale
  const format = measure => Number(measure.toPrecision(7)).toString()
  const shapes = courses.map(course => {
    const width = (course.outer - course.inner) * scale
    const start = 212 - (course.z + course.height / 2) * scale
    return `<g><title>${num(course.index)} · ${format(course.volume)} m³</title>
      <rect x="${300 - course.outer * scale}" y="${start}" width="${width}" height="${course.height * scale}"/>
      <rect x="${300 + course.inner * scale}" y="${start}" width="${width}" height="${course.height * scale}"/></g>`
  }).join('')
  const headers = ['رج','تراز میانی','شعاع بیرونی','شعاع درونی','ارتفاع','طول کیسه','حجم (m³)']
  const measurements = courses.map(course => `<tr><th scope="row">${num(course.index)}</th>${['z','outer','inner','height','length','volume']
    .map(key => `<td title="${course[key]}">${code(format(course[key]))}</td>`).join('')}</tr>`).join('')
  return `<figure class="dome-result">
    <figcaption>مقطع گنبد · ${num(data.courseCount)} رج</figcaption>
    <svg viewBox="0 0 600 250" dir="ltr" role="img" aria-label="مقطع رج‌ها با مقیاس یکسان افقی و عمودی">
      <g fill="none" stroke="#79928b">
        <path d="M300 7V222" stroke-dasharray="4 4"/>
        <path d="M42 212H558M${left} 218v10m0-5H${right}m0-5v10M37 ${top}h10m-5 0V212m-5 0h10"/>
      </g>
      <g fill="#e7ac75" stroke="#815737" stroke-width="${Math.min(.95,courseHeight*scale*.22)}">${shapes}</g>
      <g fill="#234f48" text-anchor="middle" font-size="13" font-family="monospace" direction="ltr">
        <text x="300" y="242">D = ${format(2*radius)} m</text>
        <text transform="translate(30 ${(212+top)/2}) rotate(-90)">H = ${format(height)} m</text>
      </g>
    </svg>
    <div class="inline">حجم تقریبی ${code(format(value)+' m³')}<span class="spacer"></span>طول کیسه ${code(format(bagLength)+' m')}</div>
  </figure>
  <details class="course-table"><summary>جدول اندازه‌های ${num(courses.length)} رج</summary>
    <small>ابعاد و طول خط میانی به متر، حجم به متر مکعب. مقادیر جدول تا ۷ رقم معنادار نمایش داده می‌شوند.</small>
    ${table(headers,measurements)}
  </details>`
}
export function details(history, record, workspace) {
  const { project,records } = workspace
  const current = record.version === history[0].version
  const context = records.find(row => row.id === record.id)?.context
  const other = history.filter(row => row.version !== record.version)
  const policy = reviews[record.kind]
  const dome = record.kind === 'calculation' && record.data.definition?.startsWith('dome-courses@')
  const { courses, ...attributes } = record.data
  const incoming = records.filter(row => row.links.some(edge => edge.id === record.id && edge.version === record.version))
  return `${dialogHead(record.title,tile(record.kind))}
    <div class="padded details-body">
      <div class="inline">${code(record.code)}${badge(record.status)}${record.kind === 'calculation' && record.data.validationStatus ? badge(record.data.validationStatus) : ''}<span class="spacer"></span>${esc(record.actor)} · ${date(record.at,true)}</div>
      <div class="versions" aria-label="تاریخچه نسخه‌ها">${history.map(row => `<button type="button" data-action="version" data-version="${row.version}" ${row.version === record.version ? 'aria-current="true"' : ''}>${version(row.version)}<small>${date(row.at)}</small></button>`).join('')}</div>
      ${!current ? hint('این یک نسخه تاریخی است. وضعیت آن را فقط در زمان ثبت در نظر بگیرید.','warn') : contexts[context] ? hint(`${contexts[context]}؛ قبل از اتکا به وضعیت این نسخه، پیوندهای آن را بررسی کنید.`,'warn') : ''}
      ${dome ? hint('برآورد اولیه با شعاع میانه هر رج؛ بدون کسر بازشوها و بدون بررسی سازه‌ای.') + domeResult(record.data) :
        record.kind === 'calculation' ? hint('این برآورد اولیه است و تأییدیه فنی ندارد.') : ''}
      ${record.kind === 'source' ? hint('هش برای تطبیق متن ثبت‌شده است. اعتبار محتوای منبع باید جداگانه بررسی شود.') : ''}
      ${record.kind === 'evidence' && !record.data.sourceRef ? hint('این نسخه شاهد به منبع ثبت‌شده پیوند ندارد.','warn') : ''}
      ${record.kind === 'knowledge' && !record.data.packageRef ? hint('این نسخه گزاره هویت نسخه‌دار بسته دانش ندارد.','warn') : ''}
      ${record.kind === 'knowledge' && !record.data.evidence ? hint('این نسخه گزاره به شاهد اعتبارسنجی‌شده پیوند ندارد.','warn') : ''}
      ${definitions({reason:record.reason,...attributes},records)}
      ${incoming.length ? `<section><h3>ارجاع‌های جاری به این نسخه</h3><div class="actions">${incoming.map(target => reference(target,records)).join('')}</div></section>` : ''}
      ${other.length ? `<details class="compare"><summary>مقایسه نسخه‌ها</summary><label>مقایسه با<select id="compare">${options(Object.fromEntries(other.map(row => [String(row.version),`نسخه ${num(row.version)} · ${date(row.at,true)}`])),String(other[0].version))}</select></label>
        <div class="diff">${comparison(record,other[0],records)}</div></details>` : ''}
      <details><summary>شناسه‌ها و تمامیت نسخه</summary>${definitions({id:record.id,ownerId:record.ownerId,actorId:record.actorId,hash:record.hash,previousHash:record.previousHash},records)}</details>
      <div id="verified" role="status"></div>
      <div class="form-end">
        ${btn('verify',record.kind === 'calculation' ? 'بازاجرای محاسبه' : 'بررسی صحت','shield-check','secondary',pointer(record))}
        ${['report','document'].includes(record.kind) ? `<a class="secondary" download href="/api/projects/${project.id}/records/${record.id}/export?version=${record.version}">${icon('download',17)}دریافت سند</a>` : ''}
        ${record.kind==='report' ? btn('pdf','دریافت PDF','download','primary',pointer(record)) : ''}
        ${current && studios[record.kind] ? btn('studio','باز کردن در فضای کار','panels-top-left','secondary',pointer(record)) : ''}
        ${current && canWrite(workspace) ? btn('revise','نسخه جدید','git-branch','secondary',pointer(record)) : ''}
        ${current && policy && pending(record) && project.role === 'admin' ? btn('review',policy.action,'check-check','primary',pointer(record)) : ''}
      </div>
    </div>`
}
