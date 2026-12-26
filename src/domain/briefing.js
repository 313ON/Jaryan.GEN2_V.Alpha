export const formats={
  engineering:'گزارش مهندسی', inspection:'بازدید کارگاه', soil:'گزارش ژئوتکنیک', calculation:'گزارش محاسبات',
  material:'متره مصالح',daily:'گزارش روزانه',weekly:'پیشرفت هفتگی',meeting:'صورت‌جلسه',decisions:'دفتر تصمیم‌ها',
}
export const contextLabels={stale:'وابستگی قدیمی',unknown:'زمینه نامشخص',conflicting:'تعارض',current:'پیوندهای جاری'}
export const weatherLabels={current:'وضعیت فعلی مدل',forecast:'پیش‌بینی',historical:'گذشته مدل',observation:'مشاهده ایستگاه',demo:'داده ساختگی'}
const names={planned:'برنامه‌ریزی شده',active:'فعال',retired:'بازنشسته',valid:'ساختار معتبر',unknown:'نامشخص',unverified:'تأییدنشده',
  preliminary:'مقدماتی',validated:'اعتبارسنجی شده',disputed:'مورد اختلاف',computed:'محاسبه شده',uncertain:'دارای عدم قطعیت',
  failed:'ناموفق',proposed:'پیشنهادی',approved:'تصویب شده',rejected:'رد شده',generated:'تولید شده',trusted:'مورد اعتماد'}
export const statusName=key=>names[key]??key
export const measure=(value,unit='')=>Number.isFinite(value)?Number(value.toPrecision(6))+' '+unit:'نامشخص'
export function brief({kind,data}) {
  switch (kind) {
    case 'asset': return [data.category+' · '+data.location]
    case 'model': return [data.modelType, ...Object.entries(data.properties).map(([key,value])=>key+': '+(value??'نامشخص'))]
    case 'calculation': return [data.definition+' · '+(data.error||measure(data.value,data.unit)),data.formula,'برآورد اولیه، بدون گواهی فنی']
    case 'dome': return ['قطر '+measure(data.parameters.diameter,'m')+' · ارتفاع '+measure(data.parameters.height,'m')+' · '+data.parameters.rings+' رج',
      data.material+' · پوسته '+measure(data.shellArea,'m²')+' · حجم مصالح '+measure(data.volume,'m³')+' · طول کیسه '+measure(data.bagLength,'m')]
    case 'site': return ['WGS84 · '+data.latitude+' , '+data.longitude,'مساحت '+measure(data.area,'m²')+' · محیط '+measure(data.perimeter,'m')]
    case 'borehole': return ['عمق '+measure(data.depth,'m')+' · '+data.layers.length+' لایه · '+data.samples.length+' نمونه · '+data.tests.length+' آزمایش',
      ...data.layers.map(layer=>layer.soil+' · '+layer.top+' – '+layer.bottom+' m'),
      ...data.tests.map(test=>test.sample+' · '+test.kind+' · '+measure(test.value,test.unit)+' · '+test.method)]
    case 'weather': return [weatherLabels[data.series.type]+' · '+data.series.provider+' · '+data.series.station,
      data.series.rows[0].time+' — '+data.series.rows.at(-1).time,
      'میانگین '+measure(data.summary.mean,'°C')+' · باران '+measure(data.summary.rain,'mm')+' · تابش '+measure(data.summary.solarWh,'Wh/m²')]
    case 'energy': return [(data.demo?'اقلیم نمایشی · ':'')+'سطح '+measure(data.area,'m²')+' · اختلاف دما '+measure(data.inside-data.outside,'K'),
      'بدون عایق '+measure(data.base.watts,'W')+' · عایق پیشنهادی '+measure(data.insulated.watts,'W')+' · U = '+measure(data.insulated.u,'W/(m²·K)'),data.formula]
    case 'activity': return [data.wbs+' · '+data.start+' — '+data.finish+' · پیشرفت '+measure(data.progress,'%'),
      'نفرساعت برنامه '+measure(data.plannedManHours)+' · واقعی '+measure(data.actualManHours)+' · مانده '+measure(data.remainingEffort),
      ...(data.risks??[]).map(item=>'ریسک: '+item.description+' · '+item.state)]
    case 'decision': return [data.rationale]
    case 'knowledge': return [data.claim]
    case 'source': return [data.locator || data.origin,data.content.slice(0,300)]
    case 'evidence': return [data.source+' · اطمینان '+measure(data.confidence,'%'),data.content.slice(0,500)]
    case 'report': return [formats[data.format],data.notes]
    case 'document': return [data.generator]
    default: return ['نامشخص']
  }
}

export function attention(row) {
  const notes=[]
  if (row.context!=='current') notes.push(contextLabels[row.context]??'زمینه نامشخص')
  if (['disputed','failed','unknown','proposed','unverified'].includes(row.status)) notes.push(statusName(row.status))
  if (row.kind==='evidence' && !row.data.sourceRef) notes.push('منبع نسخه‌دار ثبت نشده')
  if (row.kind==='knowledge' && !row.data.packageRef) notes.push('بسته دانش نامشخص')
  if (row.kind==='dome' && !row.data.materialRef) notes.push('منبع مصالح نامشخص')
  if (row.kind==='energy' && row.data.uncertainty==null) notes.push('عدم قطعیت برآورد نشده')
  if (row.data.demo || row.data.series?.type==='demo') notes.push('مبنای نمایشی')
  return notes
}
