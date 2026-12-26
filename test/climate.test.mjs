import test from 'node:test'
import assert from 'node:assert/strict'
import {thermal,climate,validateRows,demoWeather} from '../src/domain/thermal.js'
import {weatherAdapter} from '../src/infra/weather.mjs'
import {derive,replay} from '../src/domain/index.mjs'
import {pin} from '../src/domain/validation.mjs'

const inputs={area:100,thickness:0.4,conductivity:0.8,insulation:0.05,insulationK:0.05,inside:20,outside:5,azimuth:90,uncertainty:10}

test('Conduction balances are signed and independent of unmodelled gains; unknown uncertainty is preserved',()=>{
  const {base, insulated}=thermal(inputs)
  assert.equal(base.resistance,0.5)
  assert.equal(base.heating,3000)
  assert.equal(insulated.heating,1000)
  assert.equal(insulated.margin,100)
  const cooling=thermal({...inputs,outside:35,uncertainty:null})
  assert.equal(cooling.base.heating,0)
  assert.equal(cooling.base.cooling,3000)
  assert.equal(cooling.insulated.margin,null)
  for(const invalid of [{azimuth:360},{conductivity:0},{area:null},{outside:null},{inside:Infinity},{insulation:-1}]) {
    assert.throws(()=>thermal({...inputs,...invalid}),{code:'INVALID_CLIMATE'})
  }
})

test('Climate never fills missing precipitation or irradiance and averages wind across north',()=>{
  const rows=validateRows([{temperature:12,time:'2025-01-01T00:00:00.000Z',direction:350,rain:2},
    {temperature:18,time:'2025-01-01T01:00:00.000Z',direction:10}])
  const summary=climate(rows,35)
  assert.equal(summary.mean,15)
  assert.equal(summary.direction,0)
  assert.equal(summary.rain,null)
  assert.equal(summary.solarWh,null)
  assert.equal(climate(rows,-20).seasons[0].season,'تابستان')
  assert.throws(()=>validateRows([rows[0],rows[0]]))
  assert.throws(()=>validateRows([{...rows[0],humidity:101}]))
})

test('Versioned temperature is mandatory and replay detects changed area or an altered demo',()=>{
  const site={id:'site',version:1,kind:'site',data:{latitude:35}}
  const dome={id:'dome',version:2,kind:'dome',data:{parameters:{thickness:0.4},shellArea:100}}
  const source={id:'source',version:1,kind:'source'}
  const identity={version:1,actorId:'engineer',title:'محاسبه'}
  const request={...identity,kind:'weather',code:'WX-01',id:'weather',records:[site],data:{site:pin(site),series:demoWeather()}}
  const weather={...request,...derive(request)}
  const changed=demoWeather()
  changed.rows[0].temperature=33
  assert.throws(()=>derive({...request,data:{site:pin(site),series:changed}}),{code:'DEMO_CHANGED'})
  const {area,thickness,...settings}=inputs
  const data={...settings,dome:pin(dome),weather:pin(weather),time:weather.data.series.rows[0].time,source:pin(source),outside:4}
  const records=[site,dome,source,weather]
  const run={...identity,id:'energy',kind:'energy',code:'EN-01',records,data}
  const result={...run,...derive(run)}
  assert.equal(result.data.demo,true)
  assert.equal(replay(result,records),true)
  assert.equal(replay({...result,data:{...result.data,area:200}},records),false)
  assert.throws(()=>derive({...run,data:{...data,outside:0}}),{code:'WEATHER_MISMATCH'})
})

test('Weather adapter refuses wrong units, expires cache, isolates project and handles outages',async()=>{
  const site={id:'site',projectId:'project',version:1,data:{latitude:35,longitude:52}}
  const payload={latitude:35.1,longitude:52,utc_offset_seconds:0,
    current_units:{temperature_2m:'°C',relative_humidity_2m:'%',wind_speed_10m:'m/s',wind_direction_10m:'°'},
    current:{time:'2026-01-01T00:00',temperature_2m:0,relative_humidity_2m:40,wind_speed_10m:3,wind_direction_10m:270}}
  let calls=0, now=Date.parse('2026-01-01T00:00Z')
  const provider=weatherAdapter({enabled:true,clock:()=>now,load:async()=>{calls++;return {ok:true,json:async()=>payload}}})
  const series=await provider.retrieve(site,'current')
  assert.equal(series.rows[0].temperature,0)
  assert.equal(series.rows[0].solar,null)
  assert.equal(provider.matches('project',site,series),true)
  assert.ok(!provider.matches('elsewhere',site,series))
  await provider.retrieve(site,'current')
  assert.equal(calls,1)
  now+=15*60*1000
  assert.ok(!provider.matches('project',site,series))
  payload.current_units.wind_speed_10m='km/h'
  await assert.rejects(provider.retrieve(site,'current'),{status:502})
  await assert.rejects(weatherAdapter({enabled:false}).retrieve(site,'current'),{status:503})
  await assert.rejects(weatherAdapter({enabled:true,load:async()=>{throw Error()}}).retrieve(site,'forecast'),{status:502})
})
