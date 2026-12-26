import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluate, mesh, wavefront } from '../src/domain/geometry.js'
import { domeType } from '../src/domain/dome.mjs'
import { resolver } from '../src/domain/validation.mjs'
import { preview, render } from '../public/dome.js'

const base = {unit:'m', diameter:6, height:4, wallHeight:2, thickness:0.35, rings:16, profile:'ellipse', openings:[]}
const door = {id:'door', azimuth:0, width:1.25, height:1.9, sill:0}
const close = (actual,expected,tolerance=1e-9) => assert.ok(Math.abs(actual-expected) < tolerance, actual + ' ≠ ' + expected)

test('annular frusta remove an exact partial-height radial opening across the azimuth seam', () => {
  const solid = evaluate(base)
  const open = evaluate({...base, openings:[door]})
  const { radius } = solid.quantities
  close(open.quantities.openingArea, door.width * door.height)
  close(solid.quantities.volume - open.quantities.volume,
    door.width * door.height * base.thickness * (1 - base.thickness / (2*radius)))
  close(open.quantities.bagLength,open.courses.reduce((sum,course) => sum + course.length,0))
  close(open.quantities.volume,open.courses.reduce((sum,course) => sum + course.volume,0))
  assert.equal(open.courses.length,base.rings)
  assert.equal(open.bands[0].spans.length,1)
  assert.ok(open.bands[0].spans[0][0] > 0)
  assert.ok(open.bands[0].spans[0][1] < 2*Math.PI)
  const rotated = evaluate({...base, openings:[{...door, azimuth:120}]})
  close(rotated.quantities.volume,open.quantities.volume)
  close(rotated.quantities.shellArea, open.quantities.shellArea)
})

test('an elliptical hemisphere and paraboloid converge to their known external volumes', () => {
  const radius = 3
  const size = {...base, wallHeight:0, height:radius, rings:120}
  const sphere = evaluate(size).quantities
  const parabola = evaluate({...size,profile:'parabola'}).quantities
  close(sphere.shellArea, 2*Math.PI*radius**2, 0.01)
  close(sphere.volume+sphere.interiorVolume, 2*Math.PI*radius**3/3, 0.02)
  close(parabola.volume+parabola.interiorVolume, Math.PI*radius**3/2, 0.01)
})

test('invalid dimensions, mixed units, overlapping cuts and solid crown penetrations fail before meshing', () => {
  for (const invalid of [
    {unit:'ft'}, {wallHeight:4}, {thickness:3}, {diameter:NaN}, {rings:1000}, {rings:3.5},
    {profile:'unknown'}, {height:null}, {openings:[{...door,height:3.9999}]},
    {openings:[door,{...door,id:'another',azimuth:359}]}, {openings:[{...door,sill:-1}]},
    {openings:[door,door]}, {openings:[{...door,width:Infinity}]}, {openings:[],foo:1},
  ]) assert.throws(() => evaluate({...base,...invalid}), {code:'INVALID_GEOMETRY'})
})

test('section and visibility affect displayed mesh only; OBJ retains complete ring groups and metric vertices', () => {
  const { bands } = evaluate({...base, openings:[door]})
  const section = mesh(bands,{section:true,hidden:new Set([2])})
  assert.ok(section.length > 0 && section.every(face => face.ring !== 2))
  assert.ok(section.every(face => face.points.every(point => point[1] < 1e-8)))
  const obj = wavefront(bands,'MODEL @1')
  assert.match(obj,/metres .* preliminary/)
  assert.match(obj,/^g ring_2$/m)
  assert.equal(obj.match(/^g ring_/gm).length,base.rings)
  assert.doesNotMatch(obj,/NaN|Infinity/)
  assert.match(obj,/^f 1 2 3 4$/m)
})

test('dome pins material and optional comparison run to the correct asset; report reconstructs from parameters', () => {
  const asset = {id:'asset',version:3}
  const materialRef = {id:'source',version:2}
  const calculation = {id:'run',version:5}
  const model = {id:'model',version:1}
  const records = [
    {...asset,kind:'asset'}, {...materialRef,kind:'source'}, {...model,kind:'model',data:{asset}},
    {...calculation,kind:'calculation',status:'computed',data:{model,definition:'dome-courses@2'}},
  ]
  const data = {asset,materialRef,calculation,parameters:base,material:'خاک <مرجع>'}
  const refs = resolver(records,'dome')
  const result = domeType.build({data,...refs})
  assert.deepEqual(refs.links.map(link => link.type), ['asset','material','baseline'])
  assert.equal(result.data.certified,false)
  assert.equal(result.status,'preliminary')
  assert.equal(result.data.units.shellArea,'m²')
  const record = {...result,code:'DO-1',version:2}
  assert.match(preview(record),/<polygon/)
  const html = render({record,records,canEdit:false})
  assert.match(html,/خاک &lt;مرجع&gt;/)
  assert.match(html,/dm-inputs" disabled/)
  assert.throws(() => domeType.build({data:{...data,materialRef:{...materialRef,version:1}}, ...resolver(records,'dome')}), {code:'STALE_REF'})
  const unrelated = records.map(item => item.kind === 'model' ? {...item,data:{asset:{...asset,version:1}}} : item)
  assert.throws(() => domeType.build({data,...resolver(unrelated,'dome')}), {code:'WRONG_BASELINE'})
})
