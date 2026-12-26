import test from 'node:test'
import assert from 'node:assert/strict'
import { boreholeType, siteType } from '../src/domain/site.mjs'
import { distance, exportSite, importSite, localGrid, survey } from '../src/domain/spatial.js'
import { digest, pin, resolver } from '../src/domain/validation.mjs'
import { preview, render } from '../public/site.js'

const asset = { id:'land', version:1, kind:'asset' }
const source = { id:'field', version:2, kind:'source' }
const report = { id:'lab', version:3, kind:'source' }
const origin = [51.42,35.72]
const grid = localGrid(origin)
const boundary = [[0,0],[100,0],[100,60],[0,60]].map(grid.geographic)
const land = {
  longitude:origin[0], latitude:origin[1], boundary, asset:pin(asset), source:pin(source), elevation:0,
  markers:[{ id:'A', label:'<نقطه>', longitude:51.4201, latitude:35.7202, asset:pin(asset), elevation:8 }],
}
function derive(type,data,heads) {
  const refs = resolver(heads,'target')
  return { ...type.build({ ...refs,data }), links:refs.links }
}
const site = { id:'site', kind:'site', version:4, ...derive(siteType,land,[asset,source]) }
const investigation = {
  site:pin(site), source:pin(source), depth:7.5, latitude:35.72015, longitude:51.42014,
  layers:[{ id:'L', top:1, bottom:3.5, soil:'رس' },{ id:'L2', top:4, bottom:7.5, soil:'ماسه' }],
  groundwater:[{ id:'G', date:'2024-02-29', depth:0 }], samples:[{ id:'S', depth:3 }],
  tests:[{ id:'T', sample:'S', method:'روش آزمایشگاه', kind:'moisture', value:180, unit:'%' },
    { id:'T2', sample:'S', method:'<الک>', kind:'grain', value:25, unit:'%', sieve:0.2, source:pin(report) }],
}
const log = data => derive(boreholeType,data,[site,source,report])

test('survey uses metre grid, excludes missing facts and rejects non-simple polygons and remote points', () => {
  assert.ok(Math.abs(site.data.area - 6000) < 1e-5)
  assert.ok(Math.abs(site.data.perimeter - 320) < 1e-5)
  assert.ok(Math.abs(distance(grid.project(boundary[0]),grid.project(boundary[1])) - 100) < 1e-6)
  assert.equal(site.data.elevation,0)
  assert.deepEqual(survey(origin,[]),{area:null,perimeter:null})
  assert.throws(() => survey(origin,[boundary[0],boundary[2],boundary[3],boundary[1]]),{code:'INVALID_SPATIAL'})
  assert.throws(() => grid.project([52,35]),{code:'INVALID_SPATIAL'})
  assert.throws(() => grid.project([51,null]),{code:'INVALID_SPATIAL'})
  assert.throws(() => derive(siteType,{...land,markers:[{...land.markers[0],asset:{...pin(asset),version:3}}]},[asset,source]),{code:'STALE_REF'})
})

test('GeoJSON round trip preserves coordinates, pins and supplied elevations and rejects ambiguous GIS formats', () => {
  const serialized = exportSite(site.data)
  const {asset:ignoredAsset,source:ignoredSource,...spatial} = land
  assert.deepEqual(importSite(serialized),spatial)
  assert.deepEqual(serialized.features[1].geometry.coordinates[0].at(-1),origin)
  assert.throws(() => importSite({...serialized,crs:'EPSG:3857'}),{code:'INVALID_SPATIAL'})
  assert.throws(() => importSite({type:'Polygon',coordinates:[boundary]}),{code:'INVALID_SPATIAL'})
  assert.throws(() => importSite({type:'Point',coordinates:[20,45,99]}),{code:'INVALID_SPATIAL'})
})

test('borehole retains unknown gaps, sample location, per-result report revision and replayable data', () => {
  const hole = log(investigation)
  assert.equal(hole.status,'unverified')
  assert.deepEqual(hole.data.thicknesses.map(item => item.value),[2.5,3.5])
  assert.deepEqual(hole.data.results,[{id:'T',status:'unverified',source:pin(source)},{id:'T2',status:'unverified',source:pin(report)}])
  assert.deepEqual(hole.links.map(pin),[pin(site),pin(source),pin(report)])
  const editable = Object.fromEntries(boreholeType.keys.map(key => [key,hole.data[key]]))
  assert.deepEqual(log(editable),hole)
  assert.throws(() => log({...investigation,tests:[{...investigation.tests[1],unit:'kPa'}]}),{code:'INVALID_UNIT'})
  assert.throws(() => log({...investigation,samples:[]}),{code:'MISSING_SAMPLE'})
  assert.throws(() => log({...investigation,groundwater:[{id:'G',date:'2025-02-29',depth:1}]}),{code:'INVALID_DATE'})
  assert.throws(() => log({...investigation,layers:[investigation.layers[0],{...investigation.layers[1],top:3}]}),{code:'OVERLAPPING_LAYER'})
  assert.throws(() => log({...investigation,tests:[{...investigation.tests[0],status:'validated'}]}),{code:'UNKNOWN_FIELD'})
})

test('Persian review and editor escape labels and show only boreholes pinned to displayed site revision', () => {
  const hole = { id:'bh', kind:'borehole', code:'BH-04', version:1,...log(investigation) }
  assert.match(preview(site,[hole]),/BH-04/)
  assert.doesNotMatch(preview({...site,version:5},[hole]),/BH-04/)
  assert.match(preview(site,[hole]),/&lt;نقطه&gt;/)
  assert.match(preview(hole),/&lt;الک&gt;/)
  assert.match(render({kind:'borehole',records:[source,report,site],record:hole,canEdit:true}),/lab@3/)
  assert.doesNotMatch(render({kind:'site',records:[asset],record:site,canEdit:false}),/data-import/)
})

test('lab file is carried by its borehole revision with an independently verifiable byte digest', () => {
  const bytes = Buffer.from('گزارش نمونه','utf8')
  const attachment = {name:'نتیجه.txt',base64:bytes.toString('base64')}
  const hole = log({...investigation,attachment})
  assert.equal(hole.data.attachmentHash,digest('گزارش نمونه'))
  assert.deepEqual(log(Object.fromEntries(boreholeType.keys.map(key => [key,hole.data[key]]))),hole)
  for (const change of [{name:'wrong.pdf'}, {name:'../a.csv'}, {base64:'!!!'}, {base64:'a'.repeat(163844)}]) {
    assert.throws(() => log({...investigation,attachment:{...attachment,...change}}),{code:'INVALID_FILE'})
  }
})
