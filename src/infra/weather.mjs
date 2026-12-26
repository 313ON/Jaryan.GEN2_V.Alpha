import {validateRows,weatherUnits} from '../domain/thermal.js'
import {canonical} from '../domain/validation.mjs'
import {fail} from '../application/common.mjs'

const variables={temperature:'temperature_2m',humidity:'relative_humidity_2m',wind:'wind_speed_10m',
  direction:'wind_direction_10m',rain:'rain',solar:'shortwave_radiation'}

export function weatherAdapter({enabled=process.env.JARYAN_WEATHER==='open-meteo',load=fetch,clock=Date.now}={}) {
  const cache=new Map()
  const key=(site,type)=>[site.projectId,site.id,site.version,type].join('/')
  const fresh=entry=>entry && clock()-entry.created<900000
  return {
    enabled,
    matches(pid,site,series) {
      const entry=cache.get(key({...site,projectId:pid},series.type))
      return fresh(entry) && canonical(entry.series)===canonical(series)
    },
    async retrieve(site,type) {
      if (!enabled) fail(503,'not_connected','ارائه‌دهنده هواشناسی متصل نیست. از داده ثبت‌شده یا نمونه استفاده کنید.')
      if (!['current','forecast','historical'].includes(type)) fail(422,'mode','نوع دریافت نامعتبر است.')
      const id=key(site,type)
      const cached=cache.get(id)
      if (fresh(cached)) return cached.series
      const {latitude,longitude}=site.data
      const group=type==='current'?'current':'hourly'
      const variablesForStep=type==='current'?Object.entries(variables).filter(([field])=>!['rain','solar'].includes(field)):Object.entries(variables)
      const params=new URLSearchParams({latitude,longitude,[group]:variablesForStep.map(([,name])=>name).join(','),
        timezone:'GMT',wind_speed_unit:'ms',forecast_days:type==='historical'?0:3,past_days:type==='historical'?7:0})
      try {
        const response=await load('https://api.open-meteo.com/v1/forecast?'+params,{signal:AbortSignal.timeout(9000),redirect:'error'})
        if (!response.ok) throw Error()
        const payload=await response.json()
        const source=payload[group]
        const times=group==='current'?[source.time]:source.time
        if (!Array.isArray(times) || times.length>168 || payload.utc_offset_seconds!==0 ||
          !Number.isFinite(payload.latitude) || !Number.isFinite(payload.longitude) ||
          Math.abs(payload.latitude-latitude)>1 || Math.abs(payload.longitude-longitude)>1) throw Error()
        const now=clock()
        const rows=times.map((time,index)=>{
          if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(time)) throw Error()
          const stamp=Date.parse(time+'Z')
          if (type==='current' && Math.abs(stamp-now)>3600000) throw Error()
          const row={time:new Date(stamp).toISOString()}
          for (const [field,name] of variablesForStep) {
            if (payload[group+'_units'][name]!==weatherUnits[field]) throw Error()
            if (group!=='current' && (!Array.isArray(source[name]) || source[name].length!==times.length)) throw Error()
            row[field]=group==='current'?source[name]:source[name][index]
          }
          return row
        }).filter(row=>type==='current'|| (type==='forecast'?Date.parse(row.time)>now:Date.parse(row.time)<now))
        const series={provider:'Open-Meteo',type,station:'Best Match · model grid',retrieved:new Date(now).toISOString(),
          grid:{latitude:payload.latitude,longitude:payload.longitude},rows:validateRows(rows)}
        if (cache.size>=64) cache.delete(cache.keys().next().value)
        cache.set(id,{series,created:now})
        return series
      } catch { fail(502,'weather_outage','پاسخ معتبر دریافت نشد؛ دادهٔ ثبت‌شده تغییر نکرد.') }
    },
  }
}
