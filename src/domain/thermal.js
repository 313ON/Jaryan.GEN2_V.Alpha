export const weatherUnits = {temperature:'°C', humidity:'%', wind:'m/s', direction:'°', rain:'mm', solar:'W/m²'}

function requireValue(condition, message) {
  if (!condition) throw Object.assign(new Error(message), {status:422, code:'INVALID_CLIMATE'})
}

export function thermal({area, thickness, conductivity, inside, outside, insulation, insulationK, azimuth, uncertainty}) {
  for (const [value,label] of [[area,'مساحت'],[thickness,'ضخامت'],[conductivity,'رسانندگی'],[insulationK,'رسانندگی عایق']]) {
    requireValue(Number.isFinite(value) && value > 0, label+' باید عدد مثبت باشد.')
  }
  requireValue(Number.isFinite(insulation) && insulation >= 0, 'ضخامت عایق نمی‌تواند منفی باشد.')
  requireValue([inside,outside].every(value=>Number.isFinite(value) && value >= -273.15), 'دمای معتبر وارد کنید.')
  requireValue(Number.isFinite(azimuth) && azimuth >= 0 && azimuth < 360, 'جهت باید بین صفر و کمتر از ۳۶۰ درجه باشد.')
  requireValue(uncertainty === null || Number.isFinite(uncertainty) && uncertainty >= 0 && uncertainty <= 100, 'عدم قطعیت باید درصد یا نامشخص باشد.')
  const scenario = depth => {
    const resistance = thickness / conductivity + depth / insulationK
    const u = 1 / resistance
    const watts = area * (inside - outside) / resistance
    const margin = uncertainty === null ? null : Math.abs(watts) * uncertainty / 100
    requireValue(resistance > 0 && u > 0 && [resistance,u,watts,margin ?? 0].every(Number.isFinite), 'نتیجه خارج از دامنه محاسبه است.')
    return { resistance, u, watts, heating:Math.max(0,watts), cooling:Math.max(0,-watts), margin }
  }
  return {base:scenario(0), insulated:scenario(insulation)}
}

const bounds = {temperature:[-273.15,1000], humidity:[0,100], wind:[0,1000], direction:[0,360], rain:[0,100000], solar:[0,10000]}
export function validateRows(rows) {
  requireValue(Array.isArray(rows) && rows.length > 0 && rows.length <= 744, 'بین ۱ و ۷۴۴ ردیف ساعتی وارد کنید.')
  let previous = -Infinity
  return rows.map(row=>{
    requireValue(row && typeof row === 'object' && !Array.isArray(row) &&
      Object.keys(row).every(key=>key==='time' || Object.hasOwn(bounds,key)), 'ستون‌های اقلیمی معتبر نیستند.')
    const stamp = Date.parse(row.time)
    requireValue(typeof row.time === 'string' && Number.isFinite(stamp) && new Date(stamp).toISOString() === row.time &&
      stamp >= previous + 3600000, 'زمان‌ها باید به صورت UTC، صعودی و با فاصله حداقل یک ساعت باشند.')
    previous = stamp
    const output = {time:row.time}
    for (const [key,[min,max]] of Object.entries(bounds)) {
      const value = row[key] ?? null
      requireValue(value === null || Number.isFinite(value) && value >= min && value <= max, 'مقدار اقلیمی نامعتبر: '+key)
      output[key] = value
    }
    requireValue(output.temperature !== null, 'دمای هر ردیف الزامی است.')
    return output
  })
}

export function climate(rows, latitude) {
  const groups = new Map()
  for (const row of rows) {
    const month = new Date(row.time).getUTCMonth()
    const season = ['زمستان','بهار','تابستان','پاییز'][Math.floor(((month+1+(latitude<0?6:0))%12)/3)]
    if (!groups.has(season)) groups.set(season,[])
    groups.get(season).push(row)
  }
  const summarize = subset => {
    const values = key=>subset.map(row=>row[key]).filter(Number.isFinite)
    const sum = items=>items.reduce((total,value)=>total+value,0)
    const total = key=>values(key).length===subset.length ? sum(values(key)) : null
    const temperatures=values('temperature')
    const directions=values('direction')
    const east=sum(directions.map(value=>Math.sin(value*Math.PI/180)))
    const north=sum(directions.map(value=>Math.cos(value*Math.PI/180)))
    return {
      count:subset.length, low:Math.min(...temperatures), high:Math.max(...temperatures),
      mean:sum(temperatures)/subset.length, rain:total('rain'),
      solarWh:total('solar'), direction:Math.hypot(east,north)<1e-8 ? null : (Math.atan2(east,north)*180/Math.PI+360)%360,
    }
  }
  return {...summarize(rows), seasons:[...groups].map(([season,subset])=>({season,...summarize(subset)}))}
}

export function demoWeather() {
  return {provider:'Jaryan DEMO', type:'demo', station:'DEMO-01', retrieved:null,
    rows:[4,7,14,20,26,34,38,35,30,21,12,5].map((temperature,index)=>({
      time:new Date(Date.UTC(2025,index,15,12)).toISOString(), temperature, humidity:55-2*index,
      wind:2+index%3, direction:30*index, rain:index%4===0?1.2:0, solar:300+temperature*12,
    }))}
}
