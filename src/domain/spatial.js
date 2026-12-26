const radians = Math.PI / 180
const metresPerDegree = 6371008.8 * radians

function requireSpatial(ok, message) {
  if (!ok) throw Object.assign(new Error(message), { code:'INVALID_SPATIAL', status:422 })
}

export function point(position) {
  requireSpatial(Array.isArray(position) && position.length === 2 && position.every(Number.isFinite)
    && Math.abs(position[0]) <= 180 && Math.abs(position[1]) <= 90,
  'مختصات باید به ترتیب طول و عرض جغرافیایی بر حسب درجه باشد.')
  return position
}

export function localGrid(origin) {
  const [longitude, latitude] = point(origin)
  requireSpatial(Math.abs(latitude) < 85, 'شبکهٔ محلی برای عرض جغرافیایی ۸۵ درجه و بیشتر قابل استفاده نیست.')
  const horizontal = metresPerDegree * Math.cos(latitude * radians)
  return {
    project(position) {
      const [lon, lat] = point(position)
      const east = (lon - longitude) * horizontal
      const north = (lat - latitude) * metresPerDegree
      requireSpatial(Math.hypot(east, north) <= 10000, 'نقاط شبکه باید حداکثر ۱۰ کیلومتر با مرکز سایت فاصله داشته باشند.')
      return [east, north]
    },
    geographic([east, north]) {
      return point([longitude + east / horizontal, latitude + north / metresPerDegree])
    },
  }
}

export const xy = item => [item.longitude, item.latitude]
export const distance = (left, right) => Math.hypot(right[0] - left[0], right[1] - left[1])
const cross = ([ax, ay], [bx, by], [cx, cy]) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
const overlaps = (a, b, c, d) => Math.max(Math.min(a,b), Math.min(c,d)) <= Math.min(Math.max(a,b), Math.max(c,d))
function intersects(start, end, left, right) {
  return overlaps(start[0], end[0], left[0], right[0]) && overlaps(start[1], end[1], left[1], right[1])
    && cross(start,end,left) * cross(start,end,right) <= 0 && cross(left,right,start) * cross(left,right,end) <= 0
}

export function survey(origin, boundary) {
  const grid = localGrid(origin)
  requireSpatial(Array.isArray(boundary) && boundary.length <= 256, 'حداکثر ۲۵۶ رأس برای محدوده مجاز است.')
  if (!boundary.length) return { area:null, perimeter:null }
  requireSpatial(boundary.length >= 3, 'حداقل سه رأس برای محدوده لازم است.')
  const points = boundary.map(grid.project)
  let twiceArea = 0, perimeter = 0
  for (const [index,start] of points.entries()) {
    const next = (index + 1) % points.length
    const end = points[next]
    const after = points[(next + 1) % points.length]
    requireSpatial(distance(start, end) > 0 && !(cross(start, end, after) === 0 &&
      ((end[0] - start[0]) * (after[0] - end[0]) + (end[1] - start[1]) * (after[1] - end[1])) < 0),
    'رأس تکراری یا ضلع برگشتی در محدوده وجود دارد.')
    for (let other = index + 2; other < points.length; other++) {
      if (index === 0 && other === points.length - 1) continue
      requireSpatial(!intersects(start, end, points[other], points[(other + 1) % points.length]),
        'ضلع‌های محدوده نباید یکدیگر را قطع کنند.')
    }
    twiceArea += start[0] * end[1] - start[1] * end[0]
    perimeter += distance(start, end)
  }
  requireSpatial(Math.abs(twiceArea) > 1e-8, 'مساحت محدوده باید مثبت باشد.')
  return { area:Math.abs(twiceArea) / 2, perimeter }
}

export function exportSite(data) {
  const feature = (type, coordinates, properties) => ({ type:'Feature', geometry:{ type, coordinates }, properties })
  const features = [feature('Point', xy(data), { role:'origin', elevationM:data.elevation ?? null })]
  if (data.boundary.length) {
    const boundary = [...data.boundary]
    const grid = localGrid(xy(data))
    const points = boundary.map(grid.project)
    if (points.reduce((area, position, index) =>
      area + cross([0,0], position, points[(index+1)%points.length]), 0) < 0) boundary.reverse()
    features.push(feature('Polygon', [[...boundary, boundary[0]]], { role:'boundary' }))
  }
  for (const marker of data.markers) {
    features.push(feature('Point', xy(marker), {
      role:'marker', id:marker.id, name:marker.label, elevationM:marker.elevation ?? null, asset:marker.asset ?? null,
    }))
  }
  return { type:'FeatureCollection', features }
}

export function importSite(json, fallbackOrigin) {
  const features = json?.type === 'FeatureCollection' ? json.features : [json]
  requireSpatial(Array.isArray(features) && features.length > 0 && features.length <= 102 && !json?.crs,
    'یک مجموعه GeoJSON با مختصات WGS84 و حداکثر ۱۰۰ نقطهٔ نشانه انتخاب کنید.')
  let origin, elevation = null, boundary = []
  const markers = []
  for (const feature of features) {
    const geometry = feature?.type === 'Feature' ? feature.geometry : feature
    requireSpatial(!feature?.crs && !geometry?.crs, 'تبدیل دستگاه مختصات فایل پیش از ورود الزامی است.')
    if (geometry?.type === 'Polygon') {
      const rings = geometry.coordinates
      requireSpatial(!boundary.length && Array.isArray(rings) && rings.length === 1 && Array.isArray(rings[0])
        && rings[0].length >= 4 && rings[0].length <= 257 &&
        distance(point(rings[0][0]), point(rings[0].at(-1))) === 0,
      'یک چندضلعی بسته، بدون حفره و با حداکثر ۲۵۶ رأس پشتیبانی می‌شود.')
      boundary = rings[0].slice(0,-1)
    } else {
      requireSpatial(geometry?.type === 'Point', 'فقط هندسهٔ دوبعدی Point یا Polygon قابل ورود است.')
      const position = point(geometry.coordinates)
      const props = feature.properties ?? {}
      requireSpatial(props.elevationM == null || Number.isFinite(props.elevationM), 'تراز باید عددی و بر حسب متر باشد.')
      if (props.role === 'origin') {
        requireSpatial(!origin, 'فقط یک نقطهٔ مبنا مجاز است.')
        origin = position
        elevation = props.elevationM ?? null
      } else {
        const id = String(props.id ?? feature.id ?? 'M' + (markers.length + 1))
        markers.push({ id, label:String(props.name ?? id), longitude:position[0], latitude:position[1],
          elevation:props.elevationM ?? null, asset:props.asset ?? null })
      }
    }
  }
  origin ??= fallbackOrigin ?? boundary[0] ?? xy(markers[0])
  survey(origin, boundary)
  requireSpatial(markers.length <= 100 && new Set(markers.map(marker => marker.id)).size === markers.length,
    'شناسهٔ نشانه‌ها باید یکتا و شمارشان حداکثر ۱۰۰ باشد.')
  const grid = localGrid(origin)
  for (const marker of markers) grid.project(xy(marker))
  return { longitude:origin[0], latitude:origin[1], elevation, boundary, markers }
}

export const labKinds = {
  grain:['دانه‌بندی · درصد عبوری','%'], liquid:['حد روانی','%'], plastic:['حد خمیری','%'],
  moisture:['رطوبت وزنی','%'], density:['چگالی','kg/m³'], dryDensity:['چگالی خشک','kg/m³'],
  compaction:['درصد تراکم','%'], optimum:['رطوبت بهینه','%'], shear:['مقاومت برشی','kPa'],
  compression:['مقاومت فشاری','kPa'], friction:['زاویه اصطکاک','°'], cohesion:['چسبندگی','kPa'],
  bearing:['فشار ثبت‌شده در آزمایش بارگذاری','kPa'], spt:['تعداد ضربات SPT','blows'],
}
