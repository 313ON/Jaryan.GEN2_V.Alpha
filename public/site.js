import { badge, code, describe, esc, hint, icon, num, options, reference, version } from './ui.js'
import { distance, exportSite, importSite, labKinds, localGrid, survey, xy } from '../src/domain/spatial.js'

const format = value => Number.isFinite(value) ? num(value) : 'نامشخص'
const button = (action, label, glyph) => `<button type="button" class="secondary" data-geo="${action}">${glyph ? icon(glyph,16) : ''}${label}</button>`
const field = (key, label, value, type = 'number', extra = '') =>
  `<label>${label}<input data-field="${key}" value="${esc(value)}" type="${type}" ${type === 'number' ? 'step="any" dir="ltr"' : ''} ${extra}></label>`
const refKey = row => row ? row.id + '@' + row.version : ''
function pick(records, kind, key, label, value, required = false) {
  const choices = records.filter(row => row.kind === kind)
  const selected = refKey(value)
  const missing = selected && !choices.some(row => refKey(row) === selected)
  return `<label>${label}<select data-field="${key}" data-ref ${required ? 'required' : ''}>
    <option value="">${required ? choices.length ? 'انتخاب کنید' : 'ابتدا یک مرجع ثبت کنید' : 'ندارد'}</option>
    ${missing ? `<option value="${esc(selected)}" selected>نسخهٔ پیشین · ${esc(selected)} — بازبینی کنید</option>` : ''}
    ${options(Object.fromEntries(choices.map(row => [refKey(row),describe(row)])), selected)}</select></label>`
}
const coordinates = data => [
  field('latitude','عرض جغرافیایی (°)',data.latitude,'number','required min="-90" max="90"'),
  field('longitude','طول جغرافیایی (°)',data.longitude,'number','required min="-180" max="180"'),
  field('elevation','تراز ثبت‌شده (m)',data.elevation),
].join('')
const collections = {
  boundary:['رأس محدوده','رأس‌ها را به ترتیب دور زمین وارد کنید؛ حلقه خودکار بسته می‌شود.'],
  markers:['نشانه','موقعیت یک دارایی را به نسخهٔ آن پیوند دهید. ترازها باید مبدأ مشترک داشته باشند.'],
  layers:['لایه','از بالا به پایین؛ طبقه‌بندی را طبق منبع ثبت کنید.'],
  groundwater:['مشاهدهٔ آب','عمق از دهانه (m) و تاریخ میلادی مشاهده؛ نبود مشاهده به معنای خشکی نیست.'],
  samples:['نمونه','موقعیت افقی از گمانه گرفته می‌شود؛ عمق نمونه را به متر ثبت کنید.'],
  tests:['آزمایش','شناسهٔ نمونه را از فهرست بالا وارد کنید. گزارش اختصاصی را از منابع پیوند دهید؛ در غیر این صورت منبع گمانه مبناست.'],
}
const testChoices = Object.fromEntries(Object.entries(labKinds).map(([key,[label,unit]]) => [key, label + ' · ' + unit]))
function rowHTML(records, key, row = {}) {
  const short = (name, label) => field(name, label, row[name],'text','maxlength="180"')
  const depth = (name, label) => field(name,label + ' (m)',row[name],'number','min="0" required')
  let content = key === 'boundary' ? '' : field('id','شناسه',row.id,'text','maxlength="64" required')
  if (key === 'boundary') {
    content += field('longitude','طول (°)',row[0],'number','required') + field('latitude','عرض (°)',row[1],'number','required')
  } else if (key === 'markers') {
    content += short('label','نام نشانه') + coordinates(row) + pick(records,'asset','asset','دارایی',row.asset)
  } else if (key === 'layers') {
    content += depth('top','از عمق') + depth('bottom','تا عمق') + short('soil','شرح خاک') + short('classification','رده و روش')
  } else if (key === 'groundwater') {
    content += field('date','تاریخ',row.date,'date','required') + depth('depth','عمق آب')
  } else if (key === 'samples') {
    content += depth('depth','عمق نمونه') + short('description','نوع و شرح')
  } else {
    content += field('sample','شناسهٔ نمونه',row.sample,'text','required list="geo-sample-ids"') +
      `<label>آزمایش و یکا<select data-field="kind">${options(testChoices,row.kind ?? 'moisture')}</select></label>` +
      field('value','نتیجه',row.value,'number','required min="0"') +
      `<div data-sieve ${row.kind === 'grain' ? '' : 'hidden'}>${field('sieve','الک (mm)',row.sieve)}</div>` +
      short('method','روش و مرجع آزمون') + pick(records,'source','source','گزارش آزمایشگاه',row.source)
  }
  return `<div class="geo-row geo-${key}" data-row>${content}
    <button type="button" class="tool" aria-label="برداشتن ${collections[key][0]}" data-geo="remove">${icon('trash-2',17)}</button></div>`
}
function group(records, key, items = []) {
  const [title, help] = collections[key]
  return `<details class="geo-list" ${['layers','markers'].includes(key) || items.length ? 'open' : ''}>
    <summary>${title} <span class="count">${num(items.length)}</span></summary>
    <small>${help}</small><div data-list="${key}">${items.map(row => rowHTML(records,key,row)).join('')}</div>
    ${button('add-'+key,'افزودن '+title,'plus')}</details>`
}
function mapEditor(canEdit) {
  return `<div class="geo-map">
    <div class="geo-toolbar">
      <label>ابزار نقشه<select data-mode>${options({measure:'اندازه‌گیری فاصله',pan:'جابجایی دید',...(canEdit ? {boundary:'ترسیم محدوده',markers:'جانمایی نشانه'} : {})},'measure')}</select></label>
      ${button('zoom-in','بزرگ‌نمایی','zoom-in')}${button('zoom-out','کوچک‌نمایی','zoom-out')}
      ${button('fit','نمای کامل','maximize')+button('reset','پاک کردن اندازه','eraser')}
    </div>
    <div class="geo-canvas" tabindex="0" aria-label="نقشهٔ محلی؛ کلیدهای جهت برای جابجایی، مثبت و منفی برای بزرگ‌نمایی"></div>
    <div class="geo-legend"><span>◆ مبنا</span><span>● نشانه</span><span>⊕ گمانه و نمونه</span>
      <bdi>WGS84 · ° → m</bdi><span>شبکهٔ محلی آفلاین</span></div>
    <output data-measure></output><small data-summary></small><div data-holes></div>
    <div class="geo-toolbar">${button('export','خروجی GeoJSON','download')}
      ${canEdit ? `<label>ورود مختصات و جایگزینی پیش‌نویس نقشه<input data-import type="file" accept=".json,.geojson,application/geo+json"></label>` : ''}</div>
    <small>ورود: یک محدودهٔ بسته و نقاط دوبعدی؛ طول، سپس عرض. اگر مبنا در فایل نبود، از مبنای فرم یا اولین رأس / نقطه استفاده می‌شود.</small>
  </div>`
}

export function render({kind, records, record, canEdit}) {
  const data = record?.data ?? {}
  const site = kind === 'site'
  const main = site
    ? pick(records,'asset','asset','دارایی سایت',data.asset,true) + pick(records,'source','source','منبع برداشت',data.source)
    : pick(records,'site','site','سایت',data.site,true) + pick(records,'source','source','منبع بررسی و گزارش پیوست',data.source,true) +
      pick(records,'evidence','evidence','شاهد مرتبط با سایت',data.evidence) +
      field('depth','عمق نهایی (m)',data.depth,'number','required min="0"') + field('observed','تاریخ حفاری (میلادی)',data.observed,'date')
  const keys = site ? ['boundary','markers'] : ['layers','groundwater','samples','tests']
  return `<section class="geo-work">
    <fieldset class="geo-main" ${canEdit ? '' : 'disabled'}><legend>${site ? 'مبنای شبکهٔ محلی' : 'ثبت گمانهٔ قائم'}</legend>
      ${main}${coordinates(data)}</fieldset>
    ${site ? mapEditor(canEdit) : hint('نتایج آزمایش تأییدنشده‌اند. انتخاب منبع و ثبت روش برای ردیابی ضروری است؛ این گزارش مجوز طراحی پی نیست.')}
    ${site ? '' : `<fieldset class="geo-attachment"><legend>پیوست گزارش آزمایشگاه</legend>
      <div class="inline"><span data-file-label></span>${button('file-download','دریافت فایل','download')}
      ${canEdit ? button('file-clear','حذف از پیش‌نویس','x') : ''}</div>
      ${canEdit ? '<label>گزارش جایگزین · PDF یا متن UTF-8 · حداکثر ۱۲۰ کیلوبایت<input type="file" accept=".pdf,.csv,.txt" data-file></label>' : ''}
    </fieldset>`}
    <p class="form-error" role="alert" data-geo-error hidden></p>
    <fieldset class="geo-series" ${canEdit ? '' : 'disabled'}>${keys.map(key => group(records,key,data[key])).join('')}</fieldset>
    ${site ? hint('شعاع پوشش ۱۰ کیلومتر؛ مساحت و فاصله تقریبی و افقی‌اند. تراز و شیب فقط از نقاط دارای داده خوانده می‌شوند.') :
      '<datalist id="geo-sample-ids"></datalist><div data-profile></div>'}
  </section>`
}

const offlineGrid = {
  background({scale,baseX,baseY}) {
    const step = 2 ** Math.ceil(Math.log2(42 / scale))
    const spacing = scale * step
    const lines = []
    for (let offset = baseX % spacing; offset < 640; offset += spacing) lines.push(`M${offset} 0v360`)
    for (let offset = baseY % spacing; offset < 360; offset += spacing) lines.push(`M0 ${offset}h640`)
    return { step, spacing, svg:`<rect width="640" height="360" fill="#f3f6f1"/>
      <path d="${lines.join('')}" stroke="#dce5df"/><path d="M${baseX} 0v360 M0 ${baseY}h640" stroke="#aec6be"/>` }
  },
}

function mapView(data, holes, view, provider = offlineGrid) {
  const grid = localGrid(xy(data))
  const border = data.boundary.map(grid.project)
  const positions = [[0,0], ...data.markers.map(item => grid.project(xy(item))), ...holes.map(hole => grid.project(xy(hole.data)))]
  const extent = Math.max(25, ...[...border,...positions].map(([east,north]) => Math.max(Math.abs(east)*.52, Math.abs(north))))
  const scale = view.scale ??= 136 / extent
  const screen = ([east,north]) => [320 + (east-view.east)*scale, 180 - (north-view.north)*scale]
  const [baseX,baseY] = screen([0,0])
  const {step,spacing,svg} = provider.background({scale,baseX,baseY})
  const items = [{label:'مبنا', ...data},...data.markers,...holes.map(hole => ({ label:hole.code, ...hole.data }))]
  const pins = positions.map((position,index) => {
    const [east,north] = screen(position)
    const hole = index > data.markers.length
    const item = items[index]
    return `<g transform="translate(${east} ${north})"><title>${esc(item.label)} · ${esc(xy(item).join(', '))}</title>
      ${index === 0 ? '<path d="M0 -8L8 0L0 8L-8 0Z" fill="#14534d"/>' : hole ?
        '<circle r="7" fill="#fff" stroke="#14534d" stroke-width="2"/><path d="M-5 0h10M0 -5v10" stroke="#14534d" stroke-width="2"/>' :
        '<circle r="6" fill="#b9632e" stroke="#fff" stroke-width="2"/>'}
      <text y="${index % 2 === 0 ? -13 : 22}" text-anchor="middle">${esc(item.label.slice(0,18))}</text>
    </g>`
  })
  const slopes = positions.flatMap((position,index) => {
    const rise = items[index].elevation
    const span = distance(position,[0,0])
    if (!span || !Number.isFinite(data.elevation) || !Number.isFinite(rise)) return []
    const grade = (rise-data.elevation) / span * 100
    const [east,north] = screen(position)
    return [`<path d="M${baseX} ${baseY}L${east} ${north}" stroke="#b9632e" stroke-dasharray="4 4"/>
      <text x="${(east+baseX)/2}" y="${(north+baseY)/2}" text-anchor="middle">${format(grade)}٪</text>`]
  })
  const measure = view.measure.map(screen)
  return `<svg class="geo-drawing" viewBox="0 0 640 360" dir="ltr" role="img" aria-label="محدوده و نقاط برداشت روی شبکهٔ محلی">
    ${svg}
    ${border.length ? `<polygon points="${border.map(screen).join(' ')}" fill="#348c7430" stroke="#237569" stroke-width="2"/>` : ''}
    ${border.map((position,index) => `<g transform="translate(${screen(position)})"><circle r="3" fill="#14534d"/><text x="6" y="-6">${num(index+1)}</text></g>`).join('')}
    ${slopes.join('')}${pins.join('')}
    ${measure.length ? `<polyline points="${measure.join(' ')}" fill="none" stroke="#7f4596" stroke-width="2"/>
      ${measure.map(([east,north]) => `<circle cx="${east}" cy="${north}" r="4" fill="#7f4596"/>`).join('')}` : ''}
    <path d="M22 337v6h${spacing}v-6" fill="none" stroke="#14534d" stroke-width="2"/>
    <text x="23" y="332">${+step.toPrecision(4)} m</text>
    <path d="M603 49l9 -24 9 24-9 -6Z" fill="#14534d"/><text x="612" y="20" text-anchor="middle">N</text>
  </svg>`
}

const freshView = () => ({ east:0, north:0, scale:null, measure:[] })
const siteHoles = (record, records) => record ? records.filter(row =>
  row.kind === 'borehole' && refKey(row.data.site) === refKey(record)) : []
const summary = data => `مساحت: ${format(data.area)} m² · محیط: ${format(data.perimeter)} m · طول و عرض: ${xy(data).join(', ')}°`
const swatches = ['#caad86','#d7bf9d','#aa8d66','#a48259','#c0ab91','#ddc8a6']
function profile(data, records, interactive) {
  if (!(data.depth > 0)) return hint('عمق نهایی گمانه را برای مشاهدهٔ مقطع وارد کنید.')
  let end = 0
  const rows = []
  const depthY = depth => depth * 310 / data.depth + 15
  for (const [index,layer] of data.layers.entries()) {
    if (!(Number.isFinite(layer.top) && layer.top >= end && layer.bottom <= data.depth && layer.bottom > layer.top)) {
      return hint('عمق و ترتیب لایه‌ها را بررسی کنید؛ مقطع معتبر در دسترس نیست.')
    }
    end = layer.bottom
    rows.push(`<rect x="55" y="${depthY(layer.top)}" width="74" height="${depthY(end)-depthY(layer.top)}"
      fill="${swatches[index % swatches.length]}" stroke="#725338"><title>${esc(layer.id + ' · ' + layer.soil)}</title></rect>`)
  }
  const readings = (items, water) => items.flatMap(item => {
    if (!Number.isFinite(item.depth) || item.depth < 0 || item.depth > data.depth) return []
    const location = depthY(item.depth)
    return [water ? `<path d="M48 ${location}h92" stroke="#137eb1" stroke-width="3"><title>${esc(item.date)} · ${item.depth} m</title></path>` :
      `<circle cx="121" cy="${location}" r="4" fill="#14534d"><title>${esc(item.id)} · ${item.depth} m</title></circle>`]
  }).join('')
  const doc = ref => {
    if (!ref) return 'نامشخص'
    if (interactive) return reference(ref,records)
    return code(ref.id) + ' ' + version(ref.version)
  }
  const tests = data.tests.filter(test => Number.isFinite(test.value) && test.value >= 0)
  const ranges = new Map()
  for (const test of tests) {
    const group = JSON.stringify([test.kind,test.sieve,test.method])
    ranges.set(group,Math.max(ranges.get(group) ?? 0, test.value))
  }
  const chart = tests.map(test => {
    const max = ranges.get(JSON.stringify([test.kind,test.sieve,test.method]))
    const [label,unit] = labKinds[test.kind]
    return `<tr><td>${esc(test.id)} · ${esc(test.sample)}</td>
      <td>${esc(label)} ${test.kind === 'grain' ? code(format(test.sieve) + ' mm') : ''}<small>${esc(test.method)}</small></td>
      <td>${code(format(test.value)+' '+unit)}<svg viewBox="0 0 100 5" class="geo-bar"><rect width="100" height="5" fill="#e1ece7"/>
        <rect width="${max ? 100 * (test.value / max) : 0}" height="5" fill="#237569"/></svg></td>
      <td>${doc(test.source ?? data.source)} ${badge('unverified')}</td></tr>`
  }).join('')
  return `<section class="geo-log"><div class="geo-cross">
    <svg viewBox="0 0 148 350" dir="ltr" role="img" aria-label="مقطع قائم گمانه از سطح زمین به متر">
      <rect x="55" y="15" width="74" height="310" fill="#edf1f1" stroke="#aebdbb"/>
      ${rows.join('')}${readings(data.groundwater,true)}${readings(data.samples,false)}
      ${Array.from({length:6},(_,index) => `<text text-anchor="end" x="48" y="${19+index*62}">${format(data.depth * (index/5))}</text>`).join('')}
      <text x="21" y="343">m</text></svg>
      <div><h3>مقطع و مشاهدات · ${format(data.depth)} متر</h3>
        <small>خاکستری: نامشخص · خط آبی: آب · نقطه: نمونه</small>
        ${data.layers.map(layer => `<p>${code(layer.id)} ${format(layer.top)} تا ${format(layer.bottom)} m · ${esc(layer.soil)} · ${esc(layer.classification || 'رده نامشخص')} · ضخامت ${format(layer.bottom-layer.top)} m</p>`).join('')}
        <small>آب زیرزمینی</small>${data.groundwater.map(item => `<p>${code(item.date)} · ${format(item.depth)} m</p>`).join('') || 'نامشخص'}
        <small>نمونه‌ها</small>${data.samples.map(item => `<p>${code(item.id)} · ${format(item.depth)} m · ${esc(item.description)}</p>`).join('') || 'ثبت نشده'}
      </div></div>
    ${chart ? `<h3>نتایج آزمایشگاه</h3><small>طول میله نسبت به بیشترین نتیجهٔ همین آزمایش با روش و الک یکسان است؛ حد مجاز نیست.</small>
      <div class="geo-results"><table><thead><tr><th>آزمون · نمونه</th><th>نوع · روش</th><th>نتیجه</th><th>منبع · وضعیت</th></tr></thead>
      <tbody>${chart}</tbody></table></div>` : hint('نتیجهٔ آزمایش ثبت نشده است.')}
  </section>`
}

export function preview(record,records = []) {
  if (record.kind === 'borehole') return profile(record.data,records,false) +
    (record.data.attachment ? `<small>پیوست: ${esc(record.data.attachment.name)} · SHA-256: ${code(record.data.attachmentHash)}</small>` : '')
  const holes = siteHoles(record,records)
  return `<div class="geo-review">${mapView(record.data,holes,freshView())}<p>${esc(summary(record.data))}</p>
    ${holes.map(row => code(row.code) + ' ' + version(row.version)).join(' · ')}</div>`
}

function readFields(group) {
  return Object.fromEntries([...group.querySelectorAll('[data-field]')].map(input => {
    let value = input.value.trim()
    if (input.hasAttribute('data-ref')) {
      const [id, rev] = value.split('@')
      value = id ? {id,version:Number(rev)} : null
    } else if (input.type === 'number') value = value === '' ? null : Number(value)
    else if (input.type === 'date') value = value || null
    return [input.dataset.field,value]
  }))
}
function readDraft(work) {
  const data = readFields(work.querySelector('.geo-main'))
  for (const list of work.querySelectorAll('[data-list]')) {
    data[list.dataset.list] = [...list.children].map(element => {
      const row = readFields(element)
      if (list.dataset.list === 'boundary') return xy(row)
      if (list.dataset.list === 'tests') {
        row.unit = labKinds[row.kind][1]
        if (row.kind !== 'grain') row.sieve = null
      }
      return row
    })
  }
  return data
}
function download(blob,name) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href),1000)
}
function saveAsGeoJSON(data, title) {
  survey(xy(data), data.boundary)
  const grid = localGrid(xy(data))
  for (const marker of data.markers) grid.project(xy(marker))
  const blob = new Blob([JSON.stringify(exportSite(data),null,2)],{type:'application/geo+json'})
  download(blob,title + '.geojson')
}
export function mount(root,ctx) {
  const work = root.querySelector('.geo-work')
  const query = selector => work.querySelector(selector)
  const canvas = query('.geo-canvas')
  const alert = query('[data-geo-error]')
  const site = ctx.kind === 'site'
  const holes = siteHoles(ctx.record,ctx.records)
  const view = freshView()
  let mapGrid
  let attachment = ctx.record?.data.attachment, reading = false
  const error = message => {
    alert.textContent = message
    alert.hidden = !message
  }
  const list = key => query(`[data-list="${key}"]`)
  const read = () => readDraft(work)
  ctx.read = () => {
    const data = read()
    if (reading) throw new Error('خواندن فایل گزارش هنوز تمام نشده است.')
    if (attachment) data.attachment = attachment
    if (site) survey(xy(data),data.boundary)
    return data
  }
  function refresh() {
    error('')
    const data = read()
    for (const group of work.querySelectorAll('[data-list]')) {
      group.parentElement.querySelector('.count').textContent = num(group.childElementCount)
    }
    if (!site) {
      query('#geo-sample-ids').innerHTML = data.samples.map(item => `<option value="${esc(item.id)}"></option>`).join('')
      query('[data-profile]').innerHTML = profile(data,ctx.records,true)
      return
    }
    mapGrid = null
    query('[data-summary]').textContent = ''
    query('[data-measure]').textContent = ''
    query('[data-holes]').innerHTML = ''
    if (data.latitude === null || data.longitude === null) {
      canvas.innerHTML = hint('مختصات مبنا را وارد یا فایل GeoJSON را انتخاب کنید.')
      return
    }
    try {
      const grid = localGrid(xy(data))
      const draftHoles = ctx.record && refKey(data.asset) === refKey(ctx.record.data.asset) &&
        data.latitude === ctx.record.data.latitude && data.longitude === ctx.record.data.longitude ? holes : []
      canvas.innerHTML = mapView(data,draftHoles,view)
      mapGrid = grid
      query('[data-holes]').innerHTML = draftHoles.map(hole =>
        `<div class="inline">${reference(hole,ctx.records)}<small>${num(hole.data.samples.length)} نمونه · عمق ${format(hole.data.depth)} m</small></div>`).join('')
      query('[data-measure]').textContent = view.measure.length === 2
        ? 'فاصلهٔ افقی: ' + format(distance(...view.measure)) + ' m'
        : view.measure.length === 1 ? 'نقطهٔ دوم را انتخاب کنید.' : ''
      query('[data-summary]').textContent = summary({...data,...survey(xy(data),data.boundary)})
    } catch (issue) {
      if (!mapGrid) canvas.innerHTML = hint('مختصات ناقص یا خارج از شبکه است.')
      error(issue.message)
    }
  }
  const changed = () => work.dispatchEvent(new Event('input',{bubbles:true}))
  function addRow(key, initial = {}) {
    const target = list(key)
    const id = key === 'boundary' ? null : key.slice(0,2).toUpperCase() + '-' + crypto.randomUUID().slice(0,8)
    target.parentElement.open = true
    target.insertAdjacentHTML('beforeend',rowHTML(ctx.records,key,key === 'boundary' ? initial : {id,...initial}))
    changed()
  }
  function zoom(factor) {
    if (!mapGrid) return
    view.scale = Math.min(100, Math.max(.01, view.scale * factor))
    refresh()
  }
  work.addEventListener('input',event => {
    const input = event.target
    if (input.dataset.field === 'kind') input.closest('[data-row]').querySelector('[data-sieve]').hidden = input.value !== 'grain'
    if (input.closest('.geo-main')) Object.assign(view,freshView())
    refresh()
  })
  work.addEventListener('click', event => {
    const action = event.target.closest('button[data-geo]')?.dataset.geo
    if (!action) return
    if (action === 'remove') {
      event.target.closest('[data-row]').remove()
      changed()
    } else if (action.startsWith('add-')) {
      const key = action.slice(4)
      addRow(key)
      list(key).lastElementChild.querySelector('input').focus()
    } else if (action === 'export') {
      try { saveAsGeoJSON(read(),ctx.record?.code ?? 'site') }
      catch (issue) { error(issue.message) }
    } else if (action === 'zoom-in' || action === 'zoom-out') zoom(action === 'zoom-in' ? 1.5 : 1 / 1.5)
    else if (action === 'fit' || action === 'reset') {
      if (action === 'fit') Object.assign(view,freshView())
      else view.measure = []
      refresh()
    }
  })
  refresh()
  if (!site) {
    const choose = query('[data-file]')
    const clear = query('[data-geo="file-clear"]')
    const get = query('[data-geo="file-download"]')
    function fileStatus() {
      query('[data-file-label]').textContent = reading ? 'در حال خواندن فایل…' : attachment?.name ?? 'بدون پیوست'
      get.hidden = reading || !attachment
      if (clear) clear.hidden = reading || !attachment
      if (choose) choose.disabled = reading
    }
    fileStatus()
    choose?.addEventListener('change',async () => {
      const file = choose.files[0]
      if (!file) return
      choose.value = ''
      reading = true
      fileStatus()
      try {
        if (file.size === 0 || file.size > 120 * 1024) throw new Error('یک فایل غیرخالی تا ۱۲۰ کیلوبایت انتخاب کنید.')
        const bytes = new Uint8Array(await file.arrayBuffer())
        let binary = ''
        for (const byte of bytes) binary += String.fromCharCode(byte)
        attachment = { name:file.name, base64:btoa(binary) }
        changed()
      } catch (issue) { error(issue.message) }
      finally { reading = false; fileStatus() }
    })
    clear?.addEventListener('click',() => {
      attachment = null
      fileStatus()
      changed()
    })
    get.addEventListener('click',() => {
      if (!attachment) return
      const bytes = Uint8Array.from(atob(attachment.base64),letter=>letter.charCodeAt(0))
      download(new Blob([bytes],{type:'application/octet-stream'}),attachment.name)
    })
    return
  }
  const mode = query('[data-mode]')
  let drag = null
  function coordinatesAt(event) {
    const svg = canvas.querySelector('svg.geo-drawing')
    const screen = new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse())
    return [(screen.x-320)/view.scale, (180-screen.y)/view.scale]
  }
  canvas.addEventListener('pointerdown', event => {
    if (!mapGrid || event.button !== 0) return
    const [east,north] = coordinatesAt(event)
    if (mode.value === 'pan') {
      canvas.setPointerCapture(event.pointerId)
      drag = { east:east+view.east, north:north+view.north }
      return
    }
    try {
      const at = [east+view.east, north+view.north]
      const position = mapGrid.geographic(at)
      mapGrid.project(position)
      if (mode.value === 'boundary' && ctx.canEdit) addRow('boundary',position)
      else if (mode.value === 'markers' && ctx.canEdit) addRow('markers',{
        longitude:position[0], latitude:position[1], label:'نشانه ' + num(list('markers').childElementCount + 1),
      })
      else {
        if (view.measure.length >= 2) view.measure = []
        view.measure.push(at)
        refresh()
      }
    } catch (issue) { error(issue.message) }
  })
  canvas.addEventListener('pointermove', event => {
    if (!drag) return
    const [east,north] = coordinatesAt(event)
    view.east = drag.east-east
    view.north = drag.north-north
    refresh()
  })
  canvas.addEventListener('lostpointercapture', () => { drag = null })
  canvas.addEventListener('keydown', event => {
    if (!mapGrid) return
    if (event.key === '+' || event.key === '-') return zoom(event.key === '+' ? 1.5 : 1/1.5)
    const move = {ArrowUp:[0,1],ArrowDown:[0,-1],ArrowRight:[1,0],ArrowLeft:[-1,0]}[event.key]
    if (!move) return
    event.preventDefault()
    view.east += move[0] * 40 / view.scale
    view.north += move[1] * 40 / view.scale
    refresh()
  })
  query('[data-import]')?.addEventListener('change', async event => {
    const file = event.target.files[0]
    if (!file) return
    event.target.value = ''
    try {
      if (file.size > 256 * 1024) throw new Error('اندازهٔ فایل باید حداکثر ۲۵۶ کیلوبایت باشد.')
      const origin = xy(read())
      const incoming = importSite(JSON.parse(await file.text()),origin.every(Number.isFinite) ? origin : null)
      for (const marker of incoming.markers) {
        if (marker.asset && !ctx.records.some(row => row.kind === 'asset' && refKey(row) === refKey(marker.asset))) {
          throw new Error('دارایی نسخه‌دار فایل در این پروژه یافت نشد.')
        }
      }
      for (const key of ['latitude','longitude','elevation']) {
        query(`.geo-main [data-field="${key}"]`).value = incoming[key] ?? ''
      }
      for (const key of ['boundary','markers']) {
        list(key).innerHTML = incoming[key].map(row => rowHTML(ctx.records,key,row)).join('')
      }
      Object.assign(view,freshView())
      changed()
    } catch (issue) {
      error(issue instanceof SyntaxError ? 'ساختار فایل GeoJSON معتبر نیست.' : issue.message)
    }
  })
}
