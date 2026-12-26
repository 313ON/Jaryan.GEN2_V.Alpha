import {esc,code,options,date,describe,reference,hint,icon,num} from './ui.js'
import {thermal,demoWeather,validateRows,climate} from '../src/domain/thermal.js'
import {weatherLabels,measure} from '../src/domain/briefing.js'

const key=row=>row?row.id+'@'+row.version:''
const pin=row=>row?{id:row.id,version:row.version}:null
const metric=(value,unit)=>code(measure(value,unit))
const input=(name,label,value,extra='')=>`<label>${label}<input dir="ltr" name="${name}" type="number" step="any" value="${esc(value)}" ${extra}></label>`
const selector=(name,title,choices,selected)=>`<label>${title}<select name="${name}">${options(choices,selected)}</select></label>`
function link(ctx,kind,title,optional=false) {
  const choices=Object.fromEntries(ctx.records.filter(row=>row.kind===kind).map(row=>[key(row),describe(row)+(row.context==='current'?'':' · نیاز به بررسی')]))
  const selected=key(ctx.record?.data[kind])
  if (selected && !choices[selected]) choices[selected]='نسخه قدیمی؛ مرجع جدید را انتخاب کنید'
  return selector(kind,title,{'':optional?'بدون پیوند':'انتخاب کنید',...choices},selected)
}
function results({area,base,insulated,solar}) {
  const row=(label,item)=>`<tr><th>${label}</th>${['resistance','u','heating','cooling','margin'].map(field=>`<td>${metric(item[field],'')}</td>`).join('')}</tr>`
  return `<div class="panel-title"><h2>مقایسه سناریو · سطح ${metric(area,'m²')}</h2><small>تابش افقی ${metric(solar,'W/m²')}</small></div>
    <div class="scroller"><table><thead><tr><th>پوسته</th><th>R · m²·K/W</th><th>U · W/(m²·K)</th><th>گرمایش W</th><th>سرمایش W</th><th>حاشیه ± W</th></tr></thead>
    <tbody>${row('پایه',base)}${row('با عایق',insulated)}</tbody></table></div>`
}
function chart(series,latitude) {
  const summary=climate(series.rows,latitude)
  const span=summary.high-summary.low||1
  const points=series.rows.map((row,index)=>[20+600*index/Math.max(series.rows.length-1,1),120-98*(row.temperature-summary.low)/span])
  const age=series.retrieved?Math.floor((Date.now()-Date.parse(series.retrieved))/60000):null
  return `<div class="panel-title"><h2>${weatherLabels[series.type]} · ${esc(series.provider)}</h2><small>${esc(series.station)} · ${age===null?'زمان دریافت ندارد':date(series.retrieved,true)+' · '+(age<0?'زمان نامعتبر':num(age)+' دقیقه پیش')}</small></div>
    <div class="weather-plot"><b>تغییر دمای نمونه‌ها به ترتیب زمان · °C</b>
      <svg viewBox="0 0 640 148" dir="ltr" role="img" aria-label="روند دمای نمونه‌های زمانی">
      <path d="M20 22H620 M20 71H620 M20 120H620" stroke="#cfdfda" stroke-dasharray="4 4"/>
      <polyline fill="none" stroke="#11695e" stroke-width="2.5" points="${points.map(pair=>pair.join(',')).join(' ')}"/>
      ${points.length<35?points.map(([left,top],index)=>`<circle cx="${left}" cy="${top}" r="4" fill="#a6522a"><title>${esc(series.rows[index].time)} · ${series.rows[index].temperature} °C</title></circle>`).join(''):''}</svg>
      <div dir="ltr" class="inline">${code(series.rows[0].time)}<span class="spacer"></span>${code(series.rows.at(-1).time)}</div></div>
    <div class="scroller"><table><thead><tr><th>فصل / ساعت نمونه</th><th>کمینه °C</th><th>میانگین °C</th><th>بیشینه °C</th><th>باد °</th><th>باران mm</th><th>تابش Wh/m²</th></tr></thead><tbody>
    ${summary.seasons.map(row=>`<tr><th>${row.season} / ${num(row.count)}</th>${['low','mean','high','direction','rain','solarWh'].map(field=>`<td>${metric(row[field],'')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <details class="climate-rows"><summary>جزئیات ${num(series.rows.length)} نمونه · UTC</summary><div class="scroller"><table><thead><tr><th>زمان</th><th>دما °C</th><th>رطوبت %</th><th>باد m/s</th><th>جهت °</th><th>باران mm</th><th>تابش W/m²</th></tr></thead>
      <tbody>${series.rows.map(row=>`<tr><td>${code(row.time)}</td>${['temperature','humidity','wind','direction','rain','solar'].map(field=>`<td>${metric(row[field],'')}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`
}

export function render(ctx) {
  const data=ctx.record?.data??{}
  if(ctx.kind==='energy') return `<section class="panel climate-form">
    <div class="study-fields">${link(ctx,'dome','نسخه گنبد')}${link(ctx,'source','منبع خواص مصالح')}${link(ctx,'weather','اقلیم · اختیاری',true)}
    <label hidden id="sample-wrap">زمان نمونه UTC<select name="time"></select></label>
    ${input('conductivity','رسانندگی پوسته W/(m·K)',data.conductivity)}
    ${input('insulation','ضخامت عایق m',data.insulation)}
    ${input('insulationK','رسانندگی عایق W/(m·K)',data.insulationK)}
    ${input('inside','دمای داخل °C',data.inside)}${input('outside','دمای خارج °C',data.outside)}
    ${input('azimuth','جهت ورودی از شمال °',data.azimuth)}
    ${input('uncertainty','عدم قطعیت فرضی ±٪',data.uncertainty,'placeholder="نامشخص"')}</div>
    <details><summary>روش و محدودیت‌ها</summary>${code('R = Σ d/λ ; U = 1/R ; Q = U·A·(Ti − To)')}
    <p>ضخامت افقی تقریب ضخامت مؤثر است. انتقال پایای یک‌بعدی فقط از سطح خالص پوسته؛ بدون کف، تهویه، بازشو، مقاومت سطحی و کسب خورشیدی. جهت و تابش در این محاسبه نقشی ندارند.</p></details>
    ${hint('برآورد مقدماتی انتقال حرارت؛ برای تعیین ظرفیت نهایی تجهیزات یا تأیید عملکرد ساختمان کافی نیست.','warn')}
    </section><div class="panel" data-climate-result aria-live="polite"></div>`
  const mode=data.series?.type??'demo'
  const rows=ctx.records.filter(row=>row.kind==='weather')
  return `<section class="panel climate-form"><div class="study-fields">${link(ctx,'site','موقعیت سایت')}
    ${selector('climate-type','نوع داده',weatherLabels,mode)}${link(ctx,'source','منبع گزارش ایستگاه',true)}</div>
    <div data-station hidden><div class="study-fields"><label>تهیه‌کننده<input name="provider" value="${esc(mode==='observation'?data.series.provider:'')}"></label>
      <label>شناسه ایستگاه<input name="station" value="${esc(mode==='observation'?data.series.station:'')}"></label></div>
      <label>مشاهدات ساعتی · هر سطر: زمان UTC، دما، رطوبت، سرعت باد، جهت، باران، تابش
        <small>یکا: °C، %، m/s، °، mm، W/m² · جداساز ویرگول انگلیسی · به‌جز زمان و دما، ستون نامشخص را خالی بگذارید.</small>
        <textarea dir="ltr" name="observations" placeholder="2026-03-01T00:00:00Z,18,55,2,180,0,0">${mode==='observation'?data.series.rows.map(row=>['time','temperature','humidity','wind','direction','rain','solar'].map(field=>row[field]??'').join(',')).join('\n'):''}</textarea>
      </label></div>
    <div data-provider hidden>${ctx.connected?`<button type="button" class="secondary" data-fetch>${icon('cloud-download')} ارسال مختصات سایت و دریافت از Open-Meteo</button>`:hint('ارائه‌دهنده متصل نیست. مشاهده محلی یا نمونه ساختگی در دسترس است.','warn')}</div>
    ${hint('جمع‌ها فقط ساعت‌های موجود را پوشش می‌دهند. نمونه‌های ناقص، متوسط اقلیم بلندمدت یا کل بارش فصل نیستند. داده مدل، مشاهده ایستگاهی نیست.')}
    </section><div class="panel" data-climate-result></div>
    ${rows.length?`<section class="panel"><div class="panel-title"><h2>مقایسه سری‌های ثبت‌شده</h2></div><div class="scroller"><table><thead><tr><th>اقلیم</th><th>سایت</th><th>مبنا</th><th>ساعت نمونه</th><th>میانگین °C</th><th>باران mm</th></tr></thead><tbody>
      ${rows.map(row=>`<tr><td>${reference(row,ctx.records)}</td><td>${reference(row.data.site,ctx.records)}</td><td>${weatherLabels[row.data.series.type]} · ${row.context==='current'?'جاری':'نیاز به بررسی'}</td><td>${num(row.data.summary.count)}</td><td>${metric(row.data.summary.mean,'')}</td><td>${metric(row.data.summary.rain,'')}</td></tr>`).join('')}
    </tbody></table></div></section>`:''}`
}
export function mount(root,ctx) {
  const get=name=>root.querySelector('[name="'+name+'"]')
  const value=name=>get(name).value.trim()
  const numeric=name=>value(name)===''?null:Number(value(name))
  const ref=name=>{
    const row=ctx.records.find(item=>key(item)===value(name))
    if(!row && value(name)) throw Error('مرجع قدیمی است؛ نسخهٔ جدید را انتخاب کنید.')
    return row
  }
  const output=root.querySelector('[data-climate-result]')
  const energy=ctx.kind==='energy'
  const previous=ctx.record?.data
  let cached=previous?.series, siteKey=key(previous?.site)
  const read=()=>{
    const source=pin(ref('source'))
    if(energy) {
      const dome=ref('dome'), weather=ref('weather')
      if(!dome) throw Error('یک گنبد ثبت‌شده را انتخاب کنید.')
      const sample=weather?.data.series.rows.find(row=>row.time===value('time'))
      if(weather && !sample) throw Error('زمان نمونه را انتخاب کنید.')
      get('outside').readOnly=!!weather
      if(sample) get('outside').value=sample.temperature
      const inputs={dome:pin(dome),weather:pin(weather),time:sample?.time??null,source}
      for(const field of ['conductivity','insulation','insulationK','inside','outside','azimuth','uncertainty']) inputs[field]=numeric(field)
      const area=dome.data.shellArea
      const estimates=thermal({...inputs,area,thickness:dome.data.parameters.thickness})
      output.innerHTML=(weather?.data.series.type==='demo'?hint('دمای نمایشی؛ برای پروژه واقعی استفاده نشود.','warn'):'')+
        results({area,...estimates,solar:sample?.solar})
      return inputs
    }
    const type=value('climate-type')
    const site=ref('site')
    let series
    if(type==='demo') series=demoWeather()
    else if(type==='observation') {
      const rows=value('observations').split(/\r?\n/).map(line=>{
        const parts=line.split(',').map(field=>field.trim())
        if(parts.length>7 || !/Z$/.test(parts[0]) || !Number.isFinite(Date.parse(parts[0]))) throw Error('زمان مشاهده باید UTC و با Z تمام شود.')
        return Object.fromEntries(['time','temperature','humidity','wind','direction','rain','solar'].map((field,index)=>
          [field,index===0?new Date(parts[0]).toISOString():parts[index]?Number(parts[index]):null]))
      })
      series={type,provider:value('provider'),station:value('station'),retrieved:new Date().toISOString(),rows:validateRows(rows)}
    } else {
      if(!cached || cached.type!==type || key(site)!==siteKey) throw Error('ابتدا برای همین سایت و نوع داده، دریافت را انجام دهید.')
      series=cached
    }
    output.innerHTML=chart(series,site?.data.latitude??0)
    return {site:pin(site),source,series}
  }
  function update(event) {
    try {
      if(energy && (!event || event.target===get('weather'))) {
        const weather=ref('weather')
        root.querySelector('#sample-wrap').hidden=!weather
        get('time').innerHTML=options(Object.fromEntries((weather?.data.series.rows??[]).map(row=>[row.time,row.time+' · '+row.temperature+' °C'])),previous?.time)
        get('outside').readOnly=!!weather
        if(event && !weather) get('outside').value=''
      }
      if(!energy) {
        const type=value('climate-type')
        root.querySelector('[data-station]').hidden=type!=='observation'
        root.querySelector('[data-provider]').hidden=['observation','demo'].includes(type)
      }
      read()
    } catch(error) { output.innerHTML=hint(error.message,'warn') }
  }
  const fetchButton=root.querySelector('[data-fetch]')
  if(fetchButton) fetchButton.onclick=async()=>{
    try {
      const site=ref('site')
      if(!site) throw Error('سایت را انتخاب کنید.')
      fetchButton.disabled=true
      output.innerHTML=hint('در حال دریافت…')
      cached=await ctx.request('/api/projects/'+ctx.project.id+'/weather',{...pin(site),type:value('climate-type')})
      siteKey=key(site)
      update()
    } catch(error) { output.innerHTML=hint(error.message,'warn') }
    finally { fetchButton.disabled=false }
  }
  root.addEventListener('input',update)
  ctx.read=()=>{
    const data=read()
    if(energy && !data.source) throw Error('منبع خواص مصالح را انتخاب کنید.')
    if(!energy && !data.site) throw Error('سایت را انتخاب کنید.')
    return data
  }
  update()
}
