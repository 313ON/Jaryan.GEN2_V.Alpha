import { check, choice, digest, fields, pin, text } from './validation.mjs'
import { labKinds, localGrid, survey, xy } from './spatial.js'

function number(value, label, lower = -Infinity, upper = Infinity) {
  check(Number.isFinite(value) && value >= lower && value <= upper,
    'INVALID_MEASUREMENT', 'مقدار «' + label + '» عددی خارج از محدوده یا نامشخص است.')
  return value
}

function rows(items = [], keys, build, limit = 100) {
  check(Array.isArray(items) && items.length <= limit, 'INVALID_ROWS', 'شمار ردیف‌ها بیش از حد مجاز است.')
  const used = new Set()
  return items.map(item => {
    fields(item, ['id', ...keys])
    const id = text(item.id, 'شناسه ردیف', 64)
    check(!used.has(id), 'DUPLICATE_ROW', 'شناسهٔ تکراری: ' + id)
    used.add(id)
    return { id, ...build(item) }
  })
}

function location(value) {
  return { latitude:value.latitude, longitude:value.longitude,
    elevation:value.elevation == null ? null : number(value.elevation, 'تراز (m)') }
}

function originRef(resolve, ref) {
  return ref == null ? null : pin(resolve(ref, ['source'], 'source'))
}

export const siteType = {
  keys:['asset','source','latitude','longitude','elevation','boundary','markers'],
  build({data, resolve}) {
    const asset = pin(resolve(data.asset, ['asset'], 'asset'))
    const source = originRef(resolve, data.source)
    const grid = localGrid(xy(data))
    const boundary = data.boundary === undefined ? [] : data.boundary
    const measures = survey(xy(data), boundary)
    const markers = rows(data.markers, ['label','longitude','latitude','elevation','asset'], marker => {
      grid.project(xy(marker))
      const target = marker.asset == null ? null : pin(resolve(marker.asset, ['asset'], 'marker'))
      return { ...location(marker), label:text(marker.label, 'نام نشانه', 120), asset:target }
    })
    return { status:'preliminary', data:{
      asset, source, ...location(data), boundary, markers, ...measures,
      crs:'WGS84', method:'site-local-grid@1',
      units:{ coordinates:'°', elevation:'m', area:'m²', perimeter:'m' },
      assumptions:['شبکهٔ محلی کروی با شعاع ۶۳۷۱۰۰۸٫۸ متر و عرض مرجع مرکز سایت؛ صرفاً برآورد افقی تا شعاع ۱۰ کیلومتر.',
        'ترازهای ورودی نسبت به مبدأ ارتفاعی اعلامی منبع هستند؛ هیچ تراز یا عارضه‌ای برآورد نشده است.'],
    } }
  },
}

function date(value) {
  check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0,10) === value, 'INVALID_DATE', 'تاریخ مشاهده معتبر نیست.')
  return value
}

function attachment(file) {
  if (file == null) return {}
  fields(file, ['name','base64'])
  const name = text(file.name, 'نام گزارش', 120)
  check(!/[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/u.test(name) && /\.(pdf|txt|csv)$/i.test(name),
    'INVALID_FILE', 'نام و پسوند فایل گزارش معتبر نیست.')
  const {base64} = file
  check(typeof base64 === 'string' && base64.length > 0 && base64.length <= 160 * 1024,
    'INVALID_FILE', 'حداکثر اندازهٔ گزارش پیوست ۱۲۰ کیلوبایت است.')
  const bytes = Buffer.from(base64,'base64')
  check(bytes.toString('base64') === base64, 'INVALID_FILE', 'محتوای فایل پیوست نامعتبر است.')
  if (/\.pdf$/i.test(name)) {
    check(bytes.subarray(0,5).toString('latin1') === '%PDF-', 'INVALID_FILE', 'سرآیند فایل PDF معتبر نیست.')
  } else {
    check(!bytes.includes(0) && Buffer.from(bytes.toString('utf8')).equals(bytes), 'INVALID_FILE',
      'گزارش متنی باید با کدگذاری UTF-8 ذخیره شود.')
  }
  return { attachment:{name,base64}, attachmentHash:digest(bytes) }
}

export const boreholeType = {
  keys:['site','source','evidence','latitude','longitude','elevation','depth','observed','layers','groundwater','samples','tests','attachment'],
  build({data,resolve}) {
    const site = resolve(data.site, ['site'], 'site')
    localGrid(xy(site.data)).project(xy(data))
    const source = pin(resolve(data.source, ['source'], 'source'))
    const evidence = data.evidence == null ? null : resolve(data.evidence, ['evidence'], 'evidence')
    if (evidence) {
      const target = evidence.data.target
      check([site,site.data.asset].some(item => item.id === target.id && item.version === target.version),
        'UNRELATED_EVIDENCE', 'شاهد باید به همین نسخه از سایت یا دارایی آن مربوط باشد.')
    }
    const depth = number(data.depth, 'عمق نهایی (m)', Number.MIN_VALUE)
    const position = value => number(value, 'عمق از سطح زمین (m)', 0, depth)
    let end = 0
    const layers = rows(data.layers, ['top','bottom','soil','classification'], layer => {
      const top = position(layer.top), bottom = position(layer.bottom)
      check(bottom > top && top >= end, 'OVERLAPPING_LAYER', 'لایه‌ها را از بالا به پایین و بدون هم‌پوشانی وارد کنید.')
      end = bottom
      return { top, bottom, soil:text(layer.soil, 'شرح خاک', 200),
        classification:layer.classification ? text(layer.classification, 'طبقه‌بندی گزارش‌شده', 100) : null }
    })
    const groundwater = rows(data.groundwater, ['date','depth'], item => ({
      date:date(item.date), depth:position(item.depth),
    }))
    const samples = rows(data.samples, ['depth','description'], sample => ({
      depth:position(sample.depth), description:sample.description ? text(sample.description, 'شرح نمونه', 150) : null,
    }))
    const tests = rows(data.tests, ['sample','kind','value','unit','method','sieve','source'], test => {
      check(samples.some(sample => sample.id === test.sample), 'MISSING_SAMPLE', 'نمونهٔ آزمایش در این گمانه ثبت نشده است.')
      const kind = choice(test.kind, Object.keys(labKinds))
      const unit = labKinds[kind][1]
      check(test.unit === unit, 'INVALID_UNIT', 'یکای نتیجه باید ' + unit + ' باشد.')
      const value = number(test.value, 'نتیجه آزمایش', 0, kind === 'grain' ? 100 : Infinity)
      if (kind === 'spt') check(Number.isSafeInteger(value), 'INVALID_COUNT', 'تعداد ضربات باید عدد صحیح باشد.')
      check(kind === 'grain' || test.sieve == null, 'UNEXPECTED_SIEVE', 'اندازهٔ الک تنها برای دانه‌بندی مجاز است.')
      return { sample:test.sample, kind, value, unit, method:text(test.method, 'روش آزمایش', 180),
        sieve:kind === 'grain' ? number(test.sieve,'اندازهٔ الک (mm)', Number.MIN_VALUE) : null,
        source:originRef(resolve, test.source) }
    }, 200)
    return { status:'unverified', data:{
      site:pin(site), source, evidence:evidence ? pin(evidence) : null, ...location(data), depth,
      observed:data.observed == null ? null : date(data.observed), layers, groundwater, samples, tests,
      ...attachment(data.attachment),
      method:'borehole-log@1', units:{ depth:'m', elevation:'m', coordinates:'°', sieve:'mm' },
      thicknesses:layers.map(layer => ({ id:layer.id, value:layer.bottom-layer.top, unit:'m' })),
      results:tests.map(test => ({ id:test.id, source:test.source ?? source, status:'unverified' })),
      assumptions:['عمق‌ها از دهانهٔ گمانه رو به پایین هستند؛ فاصلهٔ ثبت‌نشده بین لایه‌ها نامشخص است.',
        'نتایج آزمایش عین ورودی با روش گزارش‌شده‌اند و برای تأیید پی یا ظرفیت باربری کافی نیستند.'],
    } }
  },
}
