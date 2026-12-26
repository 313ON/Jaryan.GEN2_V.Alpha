import { evaluate, mesh, wavefront, method } from '../src/domain/geometry.js'
import { code, describe, esc, hint, icon, num, options } from './ui.js'

const defaults = {
  unit:'m', diameter:7, height:4.2, wallHeight:0.6, thickness:0.4, rings:21, profile:'ellipse',
  openings:[{id:'door', azimuth:0, width:1.1, height:2.1, sill:0}],
}
const fmt = number => number.toLocaleString('fa-IR', {maximumFractionDigits:4})
const measure = (number, unit) => `<bdi dir="ltr">${fmt(number)} ${unit}</bdi>`
const input = (key, title, value, min='0.001', max=1000, step='any') =>
  `<label>${title}<input data-param="${key}" dir="ltr" type="number" value="${esc(value)}" min="${min}" max="${max}" step="${step}" required></label>`
const tool = (key, title, image, pressed) =>
  `<button type="button" class="tool" data-dome="${key}" aria-label="${title}" title="${title}" ${pressed == null ? '' : `aria-pressed="${pressed}"`}>${icon(image)}</button>`
const refKey = record => record ? record.id + '@' + record.version : ''
function targets(records, selected, empty) {
  const choices = { '':empty, ...Object.fromEntries(records.map(record => [refKey(record),describe(record)])) }
  if (selected && !Object.hasOwn(choices,refKey(selected))) choices[refKey(selected)] = 'نسخهٔ پیشین · انتخاب مجدد لازم است'
  return options(choices, refKey(selected))
}
function openingRow(opening) {
  return `<div class="dm-opening" data-opening="${esc(opening.id)}">
    ${input('azimuth','زاویه (°)',opening.azimuth,0,359.999999)}
    ${input('width','عرض (m)',opening.width)}
    ${input('sill','کف (m)',opening.sill,0)}
    ${input('height','ارتفاع (m)',opening.height)}
    ${tool('remove','حذف بازشو','trash-2')}</div>`
}
export function render({ records, record, canEdit }) {
  const data = record?.data
  const params = data?.parameters ?? defaults
  const assets = records.filter(item => item.kind === 'asset')
  const baselines = records.filter(item => item.kind === 'calculation' && item.data.definition.startsWith('dome-courses@') && item.status !== 'failed')
  return `<section class="dm-workspace">
    <div class="dm-layout">
      <fieldset class="dm-inputs" ${canEdit ? '' : 'disabled'}>
        <legend>هندسه و مصالح</legend>
        ${data ? '' : '<small>مقادیر پیشنهادی برای پیش‌نمایش است؛ ابعاد واقعی را وارد کنید.</small>'}
        <label>دارایی میزبان<select data-ref="asset" required>${targets(assets,data?.asset,assets.length ? 'دارایی را انتخاب کنید' : 'ابتدا یک دارایی بسازید')}</select></label>
        <div class="dm-dimensions">
          ${input('diameter','قطر پایه (m)',params.diameter)}
          ${input('radius','شعاع پایه (m)',params.diameter / 2,0.0005,500)}
          ${input('height','ارتفاع کل (m)',params.height)}
          ${input('wallHeight','دیوار قائم (m)',params.wallHeight,0)}
          ${input('thickness','ضخامت افقی (m)',params.thickness)}
          ${input('rings','تعداد رج',params.rings,3,120,1)}
        </div>
        <label>نیمرخ<select data-profile>${options({ellipse:'ربع بیضی',parabola:'سهموی'},params.profile)}</select></label>
        <label>شرح مصالح<input data-material type="text" required maxlength="300" value="${esc(data?.material ?? 'کیسه و خاک متراکم')}" /></label>
        <details><summary>مشخصات مصالح و محاسبهٔ مبنا</summary>
          <label>منبع مصالح<select data-ref="materialRef">${targets(records.filter(item => item.kind === 'source'),data?.materialRef,'منبع ثبت نشده')}</select></label>
          <label>مترهٔ پیشین همین دارایی<select data-ref="calculation">${targets(baselines,data?.calculation,'بدون مقایسه')}</select></label>
          <small>نتیجهٔ پیوندی فقط برای مقایسه است.</small>
        </details>
      </fieldset>
      <div class="dm-model">
        <div class="dm-toolbar">
          <div>${tool('fit','جا دادن در نما (F)','maximize')}
            ${tool('camera','تغییر بین پرسپکتیو و موازی','box',false)}
            ${tool('pan','جابه‌جایی نما','hand',false)}
            ${tool('in','بزرگ‌نمایی','zoom-in') + tool('out','کوچک‌نمایی','zoom-out')}
          </div>
          <div>${tool('section','برش قائم در صفحهٔ XZ','slice',false)}
            ${tool('grid','شبکه و محورها','grid-3x3',true)}
            ${tool('measure','فاصلهٔ دو نقطه','ruler',false)}
            ${tool('export','صدور مدل کامل با فرمت OBJ','download')}
          </div>
        </div>
        <div class="dm-stage">
          <canvas class="dm-ground"></canvas>
          <canvas class="dm-canvas" tabindex="0" aria-label="مدل سه‌بعدی گنبد؛ کلیدهای جهت برای چرخش و شیفت برای جابه‌جایی"></canvas>
          <canvas class="dm-guides"></canvas>
          <b class="dm-tag" data-camera></b>
          <span class="dm-readout" data-distance></span>
        </div>
        <div class="dm-foot"><span data-status role="status">در حال محاسبه…</span>
          <span data-engine dir="ltr"></span></div>
        <small>کشیدن: چرخش · شیفت و کشیدن: جابه‌جایی · چرخ ماوس: بزرگ‌نمایی · کلیک: انتخاب رج</small>
        <div class="dm-inspector">
          <label>پوسته / رج<select data-ring></select></label>
          <div class="dm-tools">${tool('hide','نمایش یا پنهان‌سازی رج','eye-off',false)}
            ${tool('solo','فقط رج انتخابی','layers',false)}
            ${tool('all','نمایش همهٔ رج‌ها','eye')}</div>
          <div data-inspect></div>
        </div>
      </div>
    </div>
    <fieldset class="dm-openings" ${canEdit ? '' : 'disabled'}>
      <legend>ورودی و بازشوها</legend>
      <div data-openings>${params.openings.map(openingRow).join('')}</div>
      <button type="button" data-dome="add" class="link">${icon('plus',16)} افزودن بازشو</button>
      <small>کف صفر برای ورودی؛ عرض بر حسب طول کمان پایه و زاویه از محور +Y به سوی +X است. دهانه به سمت بالا باریک می‌شود.</small>
    </fieldset>
    <div class="dm-quantities" data-quantities></div>
    <div data-comparison></div>
    ${hint('برآورد مقدماتی هندسی با ضخامت افقی و رج‌های مخروطی؛ سطح خالص بدون کف و پیشانی بازشو، طول محور کیسه بدون پرت و وصله. پایداری سازه بررسی نشده است.')}
  </section>`
}
function results({shellArea, openingArea, volume, bagLength, courseHeight, interiorVolume}) {
  return [
    ['سطح خالص پوسته',shellArea,'m²'], ['حجم مصالح',volume,'m³'], ['طول کیسه',bagLength,'m'],
    ['سطح بازشوها',openingArea,'m²'], ['حجم داخل',interiorVolume,'m³'], ['ارتفاع هر رج',courseHeight,'m'],
  ].map(([name, value, unit]) => `<div><small>${name}</small><b>${measure(value, unit)}</b></div>`).join('')
}

const dot = (point, vector) => point[0]*vector[0] + point[1]*vector[1] + point[2]*vector[2]
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
function projection({yaw, pitch, zoom, panX, panY, parallel}, {diameter,height}, width, viewportHeight) {
  const sine = Math.sin(yaw)
  const cosine = Math.cos(yaw)
  const right = [-cosine,sine,0]
  const up = [-sine*Math.sin(pitch),-cosine*Math.sin(pitch),Math.cos(pitch)]
  const eye = [sine*Math.cos(pitch),cosine*Math.cos(pitch),Math.sin(pitch)]
  const extent = Math.hypot(diameter, height)
  const scale = Math.min(width,viewportHeight) * zoom * 0.84 / extent
  const distance = extent * 3
  const pivot = height / 2
  const warp = parallel ? 0 : 1 / distance
  function project(point) {
    const depth = dot(point,eye) - pivot * eye[2]
    const divisor = 1 - depth * warp
    return [width/2 + panX + dot(point,right)*scale/divisor,
      viewportHeight/2 + panY - (dot(point,up) - pivot*up[2])*scale/divisor, depth, divisor]
  }
  return { project, right, up, eye, warp, scale, pivot, distance, panX, panY, width, viewportHeight }
}
function tint({points,surface,ring}, selected) {
  const [start,,end] = points
  const direction = Math.atan2(start[1] + end[1], start[0] + end[0])
  const light = surface === 'inner' ? 0.55 : surface === 'bottom' ? 0.45 : surface === 'edge' ? 0.95 :
    surface === 'top' ? 1 : 0.81 + Math.cos(direction - 2.35) * 0.16
  const palette = selected === ring ? [54, 197, 165] : ring % 2 ? [237,176,117] : [224,156,97]
  return palette.map(value => Math.round(value*light))
}
function painter(faces, project, selected, draw) {
  const projected = faces.map(face => {
    const points = face.points.map(project)
    return { face, points, depth:points.reduce((sum, point) => sum + point[2], 0) }
  })
  projected.sort((left, right) => left.depth - right.depth)
  for (const { face, points } of projected) draw(points, 'rgb(' + tint(face,selected).join(',') + ')')
}
export function preview(record) {
  const { parameters } = record.data
  const { bands } = evaluate(parameters)
  const { project } = projection({yaw:0.52, pitch:0.3, zoom:1, panX:0, panY:0, parallel:true}, parameters, 340, 240)
  const polygons = []
  painter(mesh(bands,{segments:24}).filter(face => face.surface === 'outer' || face.surface === 'edge'), project, 0, (points, fill) => {
    const coords = points.map(([left,top]) => left.toFixed(1) + ',' + top.toFixed(1)).join(' ')
    polygons.push(`<polygon fill="${fill}" stroke="${fill}" stroke-width="0.5" points="${coords}"/>`)
  })
  return `<figure class="dm-preview"><svg role="img" aria-label="نمای سه‌بعدی گنبد" viewBox="0 0 340 240">${polygons.join('')}</svg>
    <figcaption>${esc(record.code)} · v${record.version} · قطر ${measure(parameters.diameter,'m')} · ارتفاع ${measure(parameters.height,'m')} · ${num(parameters.rings)} رج</figcaption></figure>`
}

function renderer(canvas) {
  const gl = canvas.getContext('webgl', {alpha:true,antialias:true})
  if (!gl) {
    const context = canvas.getContext('2d')
    return {
      name:'Canvas 3D',
      draw(view, faces, selected, ratio) {
        context.setTransform(ratio,0,0,ratio,0,0)
        context.clearRect(0,0,view.width,view.viewportHeight)
        painter(faces,view.project,selected,(points,fill) => {
          context.beginPath()
          for (const [left,top] of points) context.lineTo(left,top)
          context.closePath()
          context.fillStyle = context.strokeStyle = fill
          context.fill()
          context.stroke()
        })
      },
      dispose() {},
    }
  }
  const program = gl.createProgram()
  function compile(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error('خطا در راه‌اندازی نمای سه‌بعدی.')
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  compile(gl.VERTEX_SHADER, `
    attribute vec3 position;
    attribute vec3 tint;
    uniform mat3 axes;
    uniform vec4 lens;
    uniform vec2 pan;
    uniform float pivot;
    varying vec3 color;
    void main() {
      vec3 point = (position - vec3(0., 0., pivot)) * axes;
      float divisor = 1. - point.z * lens.z;
      gl_Position = vec4(point.xy * lens.xy + pan * divisor, -point.z / lens.w, divisor);
      color = tint;
    }`)
  compile(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying vec3 color;
    void main() { gl_FragColor = vec4(color, 1.); }`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('خطا در راه‌اندازی نمای سه‌بعدی.')
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  for (const [name, offset] of [['position',0],['tint',12]]) {
    const location = gl.getAttribLocation(program,name)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location,3,gl.FLOAT,false,24,offset)
  }
  const uniform = name => gl.getUniformLocation(program,name)
  gl.enable(gl.DEPTH_TEST)
  let lastFaces
  let lastSelection
  return {
    name:'WebGL',
    draw(view, faces, selected) {
      if (lastFaces !== faces || lastSelection !== selected) {
        const vertices = new Float32Array(faces.length * 36)
        let offset = 0
        for (const face of faces) {
          const color = tint(face, selected).map(value => value / 255)
          for (const index of [0,1,2,0,2,3]) {
            vertices.set(face.points[index],offset)
            vertices.set(color,offset+3)
            offset += 6
          }
        }
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
        lastFaces = faces
        lastSelection = selected
      }
      gl.viewport(0,0,canvas.width,canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniformMatrix3fv(uniform('axes'),false,[...view.right,...view.up,...view.eye])
      gl.uniform4f(uniform('lens'),2*view.scale/view.width,2*view.scale/view.viewportHeight,view.warp,view.distance)
      gl.uniform2f(uniform('pan'),2*view.panX/view.width,-2*view.panY/view.viewportHeight)
      gl.uniform1f(uniform('pivot'),view.pivot)
      gl.drawArrays(gl.TRIANGLES,0,faces.length * 6)
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    },
  }
}

function pick(faces, project, x, y) {
  let best = null
  for (const face of faces) {
    const projected = face.points.map(project)
    for (const indices of [[0,1,2],[0,2,3]]) {
      const [first, second, third] = indices.map(index => projected[index])
      const left = first[0] - third[0]
      const top = first[1] - third[1]
      const right = second[0] - third[0]
      const bottom = second[1] - third[1]
      const cross = left*bottom - top*right
      if (Math.abs(cross) < 1e-8) continue
      const alpha = ((x-third[0])*bottom - (y-third[1])*right) / cross
      const beta = ((y-third[1])*left - (x-third[0])*top) / cross
      if (alpha < 0 || beta < 0 || alpha+beta > 1) continue
      const weights = [alpha/first[3],beta/second[3],(1-alpha-beta)/third[3]]
      const sum = weights[0] + weights[1] + weights[2]
      const blend = get => weights.reduce((total,value,slot) => total + value*get(indices[slot]),0) / sum
      const depth = blend(index => projected[index][2])
      if (!best || depth > best.depth) {
        best = { ring:face.ring, depth, point:[0,1,2].map(axis => blend(index => face.points[index][axis])) }
      }
    }
  }
  return best
}

function guides(context, view, grid, points, params) {
  const {project,width,viewportHeight} = view
  context.clearRect(0,0,width,viewportHeight)
  function line(start,end,color,weight) {
    context.beginPath()
    context.moveTo(...start.slice(0,2))
    context.lineTo(...end.slice(0,2))
    context.lineWidth = weight
    context.strokeStyle = color
    context.stroke()
  }
  if (grid) {
    const step = 10 ** Math.floor(Math.log10(Math.max(params.diameter, params.height) / 3))
    const count = Math.min(24, Math.ceil(params.diameter / step))
    const edge = count * step
    for (let index = -count; index <= count; index++) {
      line(project([index*step,-edge,0]),project([index*step,edge,0]),'#354c4e',0.75)
      line(project([-edge,index*step,0]),project([edge,index*step,0]),'#354c4e',0.75)
    }
    context.font = '12px Consolas, monospace'
    context.fillStyle = '#b4cccb'
    context.textAlign = 'left'
    context.fillText('Grid: ' + step.toPrecision(1) + ' m',10,viewportHeight-11)
    for (const [index,color] of ['#f79d76','#80dcab','#8cc5f5'].entries()) {
      const origin = [width-50,viewportHeight-46]
      const end = [origin[0]+view.right[index]*29,origin[1]-view.up[index]*29]
      line(origin,end,color,2)
      context.fillStyle = color
      context.fillText('XYZ'[index],end[0]+3,end[1]-2)
    }
  }
  if (points.length === 2) line(project(points[0]),project(points[1]),'#fff4ab',2.5)
  for (const point of points) {
    const [x,y] = project(point)
    context.beginPath()
    context.arc(x,y,4,0,Math.PI*2)
    context.fillStyle = '#fff4ab'
    context.fill()
  }
}

function readInputs(find, all) {
  function ref(name) {
    const value = find('[data-ref="' + name + '"]').value
    if (!value) return null
    const [id, version] = value.split('@')
    return { id, version:Number(version) }
  }
  const numeric = container => Object.fromEntries([...container.querySelectorAll('[data-param]')]
    .filter(element => element.dataset.param !== 'radius')
    .map(element => [element.dataset.param,element.valueAsNumber]))
  const parameters = {
    unit:'m', ...numeric(find('.dm-dimensions')), profile:find('[data-profile]').value,
    openings:all('[data-opening]').map(row => ({id:row.dataset.opening,...numeric(row)})),
  }
  return { asset:ref('asset'), material:find('[data-material]').value.trim(), materialRef:ref('materialRef'),
    calculation:ref('calculation'), parameters }
}

export function mount(root, ctx) {
  const panel = root.querySelector('.dm-workspace')
  const find = selector => panel.querySelector(selector)
  const all = selector => [...panel.querySelectorAll(selector)]
  const button = key => find('[data-dome="' + key + '"]')
  const canvas = find('.dm-canvas')
  const output = renderer(canvas)
  const ground = find('.dm-ground').getContext('2d')
  const overlay = find('.dm-guides').getContext('2d')
  const abort = new AbortController()
  const listen = (element,event,fn,options={}) => element.addEventListener(event, fn, {signal:abort.signal,...options})
  const initial = {yaw:0.5,pitch:0.32,panX:0,panY:0,zoom:1}
  const camera = {...initial,parallel:false}
  const hidden = new Set()
  const modes = {section:false,grid:true,measure:false,solo:false,pan:false}
  let selection = 0
  let points = []
  let geometry
  let params
  let faces = []
  let view
  let frame = 0
  let update = 0
  let drag = null
  let draft = !ctx.record
  find('[data-engine]').textContent = output.name + ' / ' + method
  function draw() {
    frame = 0
    if (!geometry) return
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    const ratio = Math.min(2,window.devicePixelRatio || 1)
    for (const layer of [canvas,ground.canvas,overlay.canvas]) {
      if (layer.width !== Math.round(width*ratio) || layer.height !== Math.round(height*ratio)) {
        layer.width = Math.round(width*ratio)
        layer.height = Math.round(height*ratio)
      }
    }
    view = projection(camera,params,width,height)
    for (const context of [ground,overlay]) context.setTransform(ratio,0,0,ratio,0,0)
    guides(ground,view,modes.grid,[],params)
    output.draw(view,faces,selection,ratio)
    guides(overlay,view,false,points,params)
    find('[data-camera]').textContent = (camera.parallel ? 'موازی' : 'پرسپکتیو') + (modes.section ? ' · برش قائم' : '')
    find('[data-distance]').textContent = !modes.measure ? '' : points.length < 2 ?
      (points.length ? 'نقطهٔ دوم را انتخاب کنید' : 'نقطهٔ اول را انتخاب کنید') :
      'فاصلهٔ مستقیم روی مش: ' + fmt(Math.hypot(...points[0].map((value,index) => value - points[1][index]))) + ' m'
  }
  function redraw() {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function rebuild() {
    if (!geometry) return
    const single = selection && modes.solo
    const suppressed = single ? new Set(geometry.courses.map(course => course.index).filter(index => index !== selection)) : hidden
    faces = mesh(geometry.bands, { section:modes.section, hidden:suppressed, segments:output.name === 'WebGL' ? 72 : 32 })
    const course = geometry.courses[selection - 1]
    const select = find('[data-ring]')
    select.innerHTML = options({'0':'کل گنبد', ...Object.fromEntries(geometry.courses.map(item => [
      item.index, 'رج ' + num(item.index) + (hidden.has(item.index) ? ' · پنهان' : ''),
    ]))}, String(selection))
    button('hide').disabled = !course || modes.solo
    button('solo').disabled = !course
    button('hide').setAttribute('aria-pressed',String(hidden.has(selection)))
    for (const [key,enabled] of Object.entries(modes)) button(key).setAttribute('aria-pressed',String(enabled))
    button('camera').setAttribute('aria-pressed',String(camera.parallel))
    find('[data-inspect]').innerHTML = course ?
      `تراز ${measure(course.bottom,'m')} تا ${measure(course.top,'m')} · حجم ${measure(course.volume,'m³')} · طول ${measure(course.length,'m')} · سطح ${measure(course.area,'m²')}` :
      `${num(params.rings)} رج · ${num(params.openings.length)} بازشو · ${num(hidden.size)} رج پنهان`
    redraw()
  }
  function clear() {
    geometry = null
    faces = []
    points = []
    panel.classList.add('dm-off')
    find('[data-quantities]').replaceChildren()
    find('[data-comparison]').replaceChildren()
    ctx.previewImpact?.(null)
    find('[data-inspect]').replaceChildren()
    find('[data-ring]').replaceChildren()
    button('export').disabled = true
  }
  function calculate() {
    update = 0
    const data = readInputs(find,all)
    params = data.parameters
    const status = find('[data-status]')
    try {
      geometry = evaluate(params)
    } catch (error) {
      clear()
      status.textContent = 'ناموفق · ' + error.message
      return
    }
    panel.classList.remove('dm-off')
    button('export').disabled = false
    if (selection > params.rings) { selection = 0; modes.solo = false }
    for (const index of hidden) if (index > params.rings) hidden.delete(index)
    points = []
    const quantities = geometry.quantities
    ctx.previewImpact?.(draft ? {...quantities, parameters:params} : null)
    find('[data-quantities]').innerHTML = results(quantities)
    const baseline = ctx.records.find(item => refKey(item) === refKey(data.calculation))
    const model = baseline && ctx.records.find(item => refKey(item) === refKey(baseline.data.model))
    find('[data-comparison]').innerHTML = !data.calculation ? '' :
      !model || !data.asset || refKey(model.data.asset) !== refKey(data.asset) ? hint('محاسبهٔ مبنا را از همین بازنگری دارایی انتخاب کنید.') :
      `اختلاف حجم هندسی با ${code(baseline.code + ' v' + baseline.version)}: ${measure(quantities.volume-baseline.data.value,'m³')} · روش‌ها و ابعاد ممکن است متفاوت باشند.`
    status.textContent = draft ? 'محاسبه‌شده · پیش‌نمایش ذخیره‌نشده' : 'بازسازی هندسه · نسخهٔ ' + num(ctx.record.version)
    rebuild()
  }
  function changed() {
    draft = true
    clear()
    find('[data-status]').textContent = 'در حال محاسبه…'
    if (update) cancelAnimationFrame(update)
    update = requestAnimationFrame(calculate)
  }
  ctx.read = () => {
    const data = readInputs(find,all)
    evaluate(data.parameters)
    if (!data.asset || !data.material) throw Error('دارایی و شرح مصالح لازم است.')
    for (const ref of [data.asset,data.materialRef,data.calculation]) {
      if (ref && !ctx.records.some(item => refKey(item) === refKey(ref))) throw Error('ارجاع قدیمی است؛ نسخهٔ جدید مرجع را آگاهانه انتخاب کنید.')
    }
    return data
  }
  listen(panel,'input',event => {
    const field = event.target.dataset.param
    if (event.target.matches('[data-ring]')) return
    if (field === 'radius' || field === 'diameter') {
      const other = field === 'radius' ? 'diameter' : 'radius'
      const value = event.target.valueAsNumber
      find('[data-param="' + other + '"]').value = Number.isFinite(value) ? value*(field === 'radius' ? 2 : 0.5) : ''
    }
    changed()
  })
  listen(find('[data-ring]'),'change',event => {
    selection = Number(event.target.value)
    if (!selection) modes.solo = false
    rebuild()
  })
  function zoom(factor) {
    camera.zoom = clamp(camera.zoom * factor, 0.2, 15)
    redraw()
  }
  function download() {
    const name = draft ? 'jaryan-preview' : ctx.record.code + '-v' + ctx.record.version
    const identity = draft ? 'UNSAVED PREVIEW' : ctx.record.id + '@' + ctx.record.version + ' ' + ctx.record.hash
    const url = URL.createObjectURL(new Blob([wavefront(geometry.bands,identity)],{type:'text/plain'}))
    const link = document.createElement('a')
    link.download = name + '.obj'
    link.href = url
    link.click()
    setTimeout(() => URL.revokeObjectURL(url),10000)
  }
  listen(panel,'click',event => {
    const control = event.target.closest('[data-dome]')
    if (!control) return
    const key = control.dataset.dome
    if (key === 'add' || key === 'remove') {
      if (!ctx.canEdit) return
      if (key === 'add') {
        const rows = all('[data-opening]')
        if (rows.length >= 12) return
        find('[data-openings]').insertAdjacentHTML('beforeend',openingRow({
          id:crypto.randomUUID(), azimuth:(rows.length * 90) % 360, width:0.8, height:0.9, sill:1,
        }))
        find('[data-opening]:last-child input').focus()
      } else control.closest('[data-opening]').remove()
      button('add').disabled = all('[data-opening]').length >= 12
      changed()
      return
    }
    if (!geometry) return
    if (key === 'export') return download()
    if (key === 'in' || key === 'out') return zoom(key === 'in' ? 1.2 : 1/1.2)
    if (key === 'fit') Object.assign(camera, initial)
    if (key === 'camera') camera.parallel = !camera.parallel
    if (key === 'all') {
      modes.solo = false
      hidden.clear()
    }
    if (key === 'hide') hidden.has(selection) ? hidden.delete(selection) : hidden.add(selection)
    if (Object.hasOwn(modes,key)) modes[key] = !modes[key]
    if (key === 'measure' || key === 'section' || key === 'solo' || key === 'hide') points = []
    rebuild()
  })
  listen(canvas,'wheel',event => {
    event.preventDefault()
    zoom(event.deltaY < 0 ? 1.1 : 1/1.1)
  },{passive:false})
  listen(canvas,'pointerdown',event => {
    if (!event.isPrimary || event.button > 1) return
    canvas.setPointerCapture(event.pointerId)
    drag = {left:event.clientX,top:event.clientY,origin:{...camera},pan:event.shiftKey || modes.pan || event.button === 1,moved:false}
  })
  listen(canvas,'pointermove',event => {
    if (!drag || !event.isPrimary) return
    const dx = event.clientX - drag.left
    const dy = event.clientY - drag.top
    if (!drag.moved && Math.hypot(dx,dy) < 4) return
    drag.moved = true
    if (drag.pan) {
      camera.panX = drag.origin.panX + dx
      camera.panY = drag.origin.panY + dy
    } else {
      camera.yaw = drag.origin.yaw + dx * 0.009
      camera.pitch = clamp(drag.origin.pitch + dy * 0.009,-1.54,1.54)
    }
    redraw()
  })
  listen(canvas,'pointercancel',() => { drag = null })
  listen(canvas,'pointerup',event => {
    if (!event.isPrimary || !drag) return
    const moved = drag.moved
    drag = null
    if (moved || !geometry || !view) return
    const rect = canvas.getBoundingClientRect()
    const hit = pick(faces,view.project,event.clientX-rect.left,event.clientY-rect.top)
    if (modes.measure) {
      if (hit) points = points.length > 1 ? [hit.point] : [...points,hit.point]
    } else {
      selection = hit?.ring ?? 0
      if (!selection) modes.solo = false
    }
    rebuild()
  })
  listen(canvas,'keydown',event => {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','f','F','+','-','='].includes(event.key)) return
    event.preventDefault()
    const horizontal = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
    const vertical = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
    if (event.shiftKey) {
      camera.panX += 25*horizontal
      camera.panY += 25*vertical
    } else {
      camera.yaw += horizontal*0.12
      camera.pitch = clamp(camera.pitch + vertical*0.12,-1.54,1.54)
    }
    if (event.key.toLowerCase() === 'f') Object.assign(camera,initial)
    if (['+','-','='].includes(event.key)) zoom(event.key === '-' ? 1/1.2 : 1.2)
    redraw()
  })
  const observer = new ResizeObserver(redraw)
  observer.observe(canvas)
  calculate()
  return () => {
    abort.abort()
    observer.disconnect()
    cancelAnimationFrame(frame)
    cancelAnimationFrame(update)
    output.dispose()
  }
}
