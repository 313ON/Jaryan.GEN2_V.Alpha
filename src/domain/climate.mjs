import {check,choice,fields,pin,text,canonical} from './validation.mjs'
import {thermal,validateRows,climate,weatherUnits,demoWeather} from './thermal.js'

export const weatherType = {
  keys:['site','source','series'],
  build({data,resolve}) {
    const site=resolve(data.site,['site'],'site')
    const series=data.series
    fields(series,['provider','station','retrieved','type','rows','grid'])
    const type=choice(series.type,['observation','historical','forecast','current','demo'])
    const source=data.source ? pin(resolve(data.source,['source'],'source')) : null
    if (type==='demo') check(canonical(series)===canonical(demoWeather()),'DEMO_CHANGED','نمونهٔ آموزشی قابل تغییر نیست.')
    else {
      const instant=Date.parse(series.retrieved)
      check(Number.isFinite(instant) && new Date(instant).toISOString()===series.retrieved,'INVALID_TIME','زمان دریافت معتبر نیست.')
      if (type==='observation') check(source,'MISSING_SOURCE','برای مشاهدات ایستگاهی منبع ثبت کنید.')
      else {
        fields(series.grid,['latitude','longitude'])
        check(series.provider==='Open-Meteo' && Number.isFinite(series.grid.latitude) && Math.abs(series.grid.latitude)<=90 &&
          Number.isFinite(series.grid.longitude) && Math.abs(series.grid.longitude)<=180,'PROVIDER','محدودهٔ داده مشخص نیست.')
      }
    }
    const rows=validateRows(series.rows)
    check(type!=='observation' || rows.at(-1).time<=series.retrieved,'INVALID_TIME','زمان مشاهده بعد از دریافت است.')
    return {status:'unverified',data:{site:pin(site),source,series:{...series,provider:text(series.provider,'تهیه‌کننده'),
      station:text(series.station,'ایستگاه یا مدل'),rows},units:weatherUnits,summary:climate(rows,site.data.latitude),
      method:'hourly-sample@1',assumptions:['فقط ساعت‌های موجود، بدون درون‌یابی؛ فصل هواشناسی بر حسب نیمکره؛ تابش میانگین هر ساعت بر سطح افقی است.']}}
  },
}

export const energyType = {
  keys:['dome','weather','source','conductivity','insulation','insulationK','inside','outside','azimuth','uncertainty','time'],
  build({data,resolve}) {
    const dome=resolve(data.dome,['dome'],'dome')
    const weather=data.weather ? resolve(data.weather,['weather'],'weather') : null
    const source=resolve(data.source,['source'],'source')
    const sample=weather?.data.series.rows.find(row=>row.time===data.time)
    check(weather ? sample && data.outside===sample.temperature : data.time===null,'WEATHER_MISMATCH','دما و زمان باید با نسخهٔ اقلیم یکی باشند.')
    const area=dome.data.shellArea, thickness=dome.data.parameters.thickness
    const results=thermal({...data,area,thickness})
    return {status:'preliminary',data:{...data, dome:pin(dome),weather:weather?pin(weather):null,source:pin(source),
      demo:weather?.data.series.type==='demo', area,thickness,solar:sample?.solar??null,...results,method:'shell-conduction@1',
      units:{area:'m²',thickness:'m',conductivity:'W/(m·K)',insulation:'m',insulationK:'W/(m·K)',inside:'°C',outside:'°C',
        azimuth:'°',resistance:'m²·K/W',u:'W/(m²·K)',watts:'W',heating:'W',cooling:'W',margin:'W',uncertainty:'%',solar:'W/m²'},
      formula:'R = d/λ + dᵢ/λᵢ ; U = 1/R ; Q = U A (Ti − To)',
      assumptions:['انتقال پایای یک‌بعدی از سطح خالص پوسته؛ ضخامت افقی مدل تقریب ضخامت مؤثر است.',
        'بدون مقاومت سطحی، پل حرارتی، کف، تهویه، بازشو، جرم حرارتی یا کسب خورشیدی. جهت و تابش افقی صرفاً اطلاعات زمینه‌ای هستند.',
        'حاشیه خطا از درصد فرضی کاربر است. این برآورد ظرفیت تأسیسات یا ارزیابی مصوب ساختمان نیست.']}}
  },
}
