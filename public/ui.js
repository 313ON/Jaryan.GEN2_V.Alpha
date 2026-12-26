export const studios = {
  dome:['گنبد','طراحی سه‌بعدی گنبد','orbit'],
  site:['سایت','نقشه سایت','map-pin'],
  borehole:['گمانه','گمانه و آزمایشگاه','layers'],
  weather:['داده اقلیم','هوا و اقلیم','cloud-sun'],
  energy:['تحلیل انرژی','انتقال حرارت','thermometer'],
  activity:['فعالیت','برنامه و نفرساعت','calendar-range'],
  report:['گزارش','اتاق بررسی و گزارش','presentation'],
}
export const kinds = {
  ...studios,
  asset: ['دارایی', 'دارایی‌ها', 'boxes'],
  model: ['مدل', 'مدل‌های مهندسی', 'box'],
  calculation: ['محاسبه', 'محاسبات', 'calculator'],
  source: ['منبع', 'منابع', 'book-open'],
  evidence: ['شاهد', 'شواهد', 'file-search'],
  decision: ['تصمیم', 'تصمیم‌ها', 'gavel'],
  document: ['سند', 'اسناد', 'files'],
  knowledge: ['بسته دانش', 'دانش', 'network']
}
export const pages = {
  dashboard: ['نمای کلی', 'layout-dashboard'],
  assistant: ['دستیار پروژه','messages-square'],
  ...Object.fromEntries(Object.entries(kinds).map(([key, [, name, iconName]]) => [key, [name, iconName]])),
  revisions: ['تاریخچه نسخه‌ها', 'history'],
  audit: ['رویدادها و سلامت', 'activity'],
  management: ['اعضا و سازمان‌ها', 'users'],
}
export const roles = { owner:'مالک', member:'عضو', admin:'مدیر', engineer:'مهندس', viewer:'مشاهده‌گر' }
export const statuses = {
  planned:'برنامه‌ریزی‌شده', active:'فعال', retired:'از رده خارج', valid:'معتبر',
  computed:'محاسبه‌شده', uncertain:'دارای عدم‌قطعیت', failed:'ناموفق',
  preliminary:'مقدماتی', unknown:'نامشخص', unverified:'تأییدنشده', validated:'اعتبارسنجی‌شده', disputed:'مورد اختلاف',
  proposed:'پیشنهادی', approved:'تصویب‌شده', rejected:'ردشده',
  trusted:'مورد اعتماد', generated:'تولیدشده',
}
export const fields = {
  site:'سایت',dome:'گنبد',weather:'اقلیم',section:'بخش گزارش',method:'روش',execution:'هویت اجرا',study:'مطالعه مرتبط (اختیاری)',
  area:'مساحت (m²)',shellArea:'سطح خالص (m²)',volume:'حجم مصالح (m³)',parameters:'پارامترها',material:'مصالح',
  units:'یکاها',latitude:'عرض جغرافیایی',longitude:'طول جغرافیایی',sourceId:'شناسه منبع',notes:'یادداشت',sources:'مراجع',
  base:'وضعیت پایه',insulated:'عایق پیشنهادی',series:'سری هواشناسی',summary:'خلاصه',predecessor:'پیش‌نیاز',
  projectName:'پروژه',sections:'بخش‌ها',format:'قالب',approval:'تصویب',baseline:'مبنای مقایسه',
  title:'عنوان', category:'دسته‌بندی', location:'موقعیت', identityReference:'شناسه مرجع فیزیکی', parent:'دارایی والد', lifecycle:'چرخه عمر',
  asset:'دارایی', modelType:'نوع مدل', model:'مدل', properties:'ویژگی‌ها', geometry:'مرجع هندسه',
  radius:'شعاع بیرونی (m)', innerRadius:'شعاع درونی (m)', height:'ارتفاع (m)', uncertainty:'عدم‌قطعیت (%)',
  thickness:'ضخامت افقی (m)', courseHeight:'ارتفاع هر رج (m)', courseCount:'تعداد رج‌ها',
  bagLength:'طول کل کیسه روی خط میانی (m)', courses:'اندازه‌های هر رج', assumptions:'فرض‌های برآورد',
  definition:'تعریف محاسبه', value:'حجم', unit:'یکا', formula:'فرمول', fingerprint:'اثر انگشت محاسبه',
  inputId:'شناسه ورودی', outputId:'شناسه خروجی', error:'خطا',
  target:'موضوع', source:'منبع', sourceRef:'نسخه منبع', packageRef:'هویت نسخه بسته دانش',
  purpose:'کاربرد منبع', locator:'نشانی یا محل منبع',
  classification:'طبقه‌بندی', content:'محتوا', confidence:'اطمینان (%)',
  contentHash:'هش محتوا', expectedHash:'هش مورد انتظار', evidence:'شاهد', calculation:'محاسبه',
  rationale:'استدلال', claim:'گزاره', origin:'منشأ', conflict:'تعارض با', generator:'نسخه مولد',
  status:'وضعیت', actor:'ثبت‌کننده', at:'زمان ثبت', reason:'دلیل تغییر', authority:'مرجع تصمیم',
  id:'شناسه پایدار', hash:'هش نسخه', previousHash:'هش نسخه قبل',
  ownerId:'شناسه مالک', actorId:'شناسه ثبت‌کننده', certified:'تأییدیه فنی',
}
export const categories = { field:'میدانی', reference:'مرجع', test:'آزمایش' }
export const definitions = {
  'cylinder-volume@1':'حجم استوانه · V1',
  'annulus-volume@1':'حجم پوسته استوانه‌ای · V1',
  'dome-courses@1':'رج‌چینی گنبد ابرخشت · V1',
  'cylinder-volume@2':'حجم استوانه · V2 با یکای صریح',
  'annulus-volume@2':'حجم پوسته استوانه‌ای · V2 با یکای صریح',
  'dome-courses@2':'رج‌چینی گنبد ابرخشت · V2 با یکای صریح'
}
export const formulaPreview = {
  'cylinder-volume@1':'V = π R² h',
  'annulus-volume@1':'V = π (R² − r²) h',
  'dome-courses@1':'V ≈ Σ π (Rᵢ² − rᵢ²) hᵢ',
  'cylinder-volume@2':'V = π R² h · m³',
  'annulus-volume@2':'V = π (R² − r²) h · m³',
  'dome-courses@2':'V = Σ π (rₒ² − rᵢ²) Δh · m³'
}
export const origins = { field:'میدانی', internal:'داخلی', external:'خارجی' }
export const sourcePurposes = { 'field-record':'ثبت میدانی', reference:'مرجع', 'knowledge-package':'بسته دانش' }
export const reviews = {
  evidence: { initial:'unknown', yes:'validated', no:'disputed', action:'اعتبارسنجی' },
  decision: { initial:'proposed', yes:'approved', no:'rejected', action:'بررسی تصمیم' },
  knowledge: { initial:'unknown', yes:'trusted', no:'disputed', action:'بررسی اعتبار' }
}
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[char])
export const num = n => Number(n).toLocaleString('fa-IR')
export const date = (iso, full = false) => new Date(iso).toLocaleString('fa-IR', {
  year: full ? 'numeric' : undefined, month:'short', day:'numeric', hour:'2-digit', minute:'2-digit',
})
export const icon = (name, size = 19) => `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><use href="/icons.svg#${name}"/></svg>`
export const brand = `<div class="brand"><img src="/brand.svg" width="43" height="43" alt=""><span>جریان<small dir="ltr">JARYAN</small></span></div>`
export const code = value => `<bdi class="code" dir="ltr">${esc(value)}</bdi>`
export function badge(status) {
  const tone = ['unknown','unverified','proposed','uncertain','preliminary'].includes(status) ? 'warn'
    : ['failed','rejected','disputed'].includes(status) ? 'bad'
    : ['planned','retired','generated'].includes(status) ? 'neutral' : 'good'
  return `<span class="badge ${tone}">${esc(statuses[status] ?? status)}</span>`
}
export const options = (choices, selected) => Object.entries(choices).map(([key,title]) =>
  `<option value="${esc(key)}" ${key === selected ? 'selected' : ''}>${esc(title)}</option>`).join('')
export const btn = (action, title, glyph, classes = 'secondary', data = '') =>
  `<button type="button" class="${classes}" data-action="${action}" ${data}>${glyph ? icon(glyph,18) : ''}${esc(title)}</button>`
export const tool = (action, title, glyph, data = '') => `<button type="button" class="tool" title="${esc(title)}" aria-label="${esc(title)}" data-action="${action}" ${data}>${icon(glyph)}</button>`
export const pointer = record => `data-id="${esc(record.id)}" data-version="${record.version}"`
export const version = n => `<span class="version" dir="ltr">v${n}</span>`
export const blank = (title, line, call = '', glyph = 'inbox') => `<div class="blank">${icon(glyph,32)}<h3>${esc(title)}</h3><p>${esc(line)}</p>${call}</div>`
export const hint = (message, tone = '') => `<p class="hint ${tone}">${icon('info',17)}<span>${esc(message)}</span></p>`
export const loading = `<div class="loading" role="status"><span class="spin"></span>در حال دریافت اطلاعات…</div>`
export const formError = `<p class="form-error" role="alert" tabindex="-1" hidden></p>`
export const dialogHead = (title, leading = '') => `<div class="dialog-head">${leading}<h2 id="dialog-title">${esc(title)}</h2>${tool('close','بستن','x')}</div>`
export const addRecord = (kind, label) => btn('create', label ?? `${kinds[kind][0]} جدید`, 'plus', 'primary', `data-kind="${kind}"`)
export const logoNote = '<span class="eyebrow" dir="ltr">SUPERADOBE &nbsp; / &nbsp; GEN. 02</span>'
export function describe(record) {
  return `${record.title} · ${record.code} · v${record.version}`
}
export function reference(ref, records) {
  const head = records.find(row => row.id === ref.id)
  return `<button type="button" class="ref" data-action="show" ${pointer(ref)}>${icon('link-2',16)}${head ? `<bdi>${esc(head.title)}</bdi> ${code(head.code)}` : code(ref.id)} ${version(ref.version)}${head && head.version !== ref.version ? '<small>نسخه پیشین</small>' : ''}</button>`
}
export function display(key, value, records) {
  if (value == null || value === '') return '<span class="muted">نامشخص</span>'
  if (key === 'attachment') return esc(value.name)
  if (key === 'sections') return value.map(section => `<details><summary>${esc(section.header)}</summary><pre dir="auto">${esc(section.lines.join('\n'))}</pre></details>`).join('')
  if (value && typeof value === 'object' && Object.hasOwn(value,'value') && Object.hasOwn(value,'unit')) {
    return value.value == null ? `<span class="muted">نامشخص · ${code(value.unit)}</span>` : code(`${value.value} ${value.unit}`)
  }
  if (key === 'properties') return `<div class="property-list">${Object.entries(value).map(([name,item]) =>
    `<div><bdi>${esc(name)}</bdi><bdi>${item === null ? 'نامشخص' : typeof item === 'boolean' ? item ? 'بله' : 'خیر' : esc(item)}</bdi></div>`).join('')}</div>`
  if (typeof value === 'object' && value.id && value.version && key !== 'properties') return reference(value,records)
  if (typeof value === 'object') return `<pre dir="ltr">${esc(JSON.stringify(value,null,2))}</pre>`
  if (key === 'status' || key === 'lifecycle') return badge(value)
  if (key === 'validationStatus') return badge(value)
  if (key === 'origin') return esc(origins[value])
  if (key === 'purpose') return esc(sourcePurposes[value] ?? value)
  if (key === 'classification') return esc(categories[value])
  if (key === 'at') return date(value,true)
  if (typeof value === 'boolean') return value ? 'دارد' : 'ندارد'
  if (key === 'content') return `<pre dir="auto">${esc(value)}</pre>`
  if (typeof value === 'number' || ['hash','previousHash','fingerprint','id','inputId','outputId','contentHash','expectedHash','definition','formula','unit','generator'].includes(key)) return code(value)
  return `<bdi>${esc(value)}</bdi>`
}
export const formEnd = (label = 'ذخیره') => `${formError}<div class="form-end">${btn('close','انصراف')}<button type="submit" class="primary">${esc(label)}</button></div>`
