import { brand, logoNote, esc, icon, kinds, roles, statuses, fields, definitions, formulaPreview, categories, origins, options, reviews, describe, formError, formEnd, dialogHead, hint, btn, code, version } from './ui.js'

function input(name, label, value = '', attrs = '', optional = false) {
  return `<label>${esc(label)}<input name="${name}" value="${esc(value)}" ${optional ? '' : 'required'} ${attrs}></label>`
}
function area(name, label, value = '', attrs = '') {
  return `<label class="wide">${esc(label)}<textarea name="${name}" rows="4" required ${attrs}>${esc(value)}</textarea></label>`
}
const select = (name, label, values, current) => `<label>${esc(label)}<select name="${name}" required>${options(values,current)}</select></label>`
const password = (name, label, creating = false) => input(name,label,'',`type="password" dir="ltr" autocomplete="${creating ? 'new-password' : 'current-password'}" ${creating ? 'minlength="12"' : ''}`)
const email = (value = '', attr = '') => input('email','ایمیل',value,`dir="ltr" type="email" autocomplete="email" placeholder="name@example.com" ${attr}`)
const text = (name, label, value) => input(name,label,value,'maxlength="120"')
export function auth(isRegister = false) {
  return `<main class="auth">
    <section class="auth-box"><div>
      ${brand}
      <h1>${isRegister ? 'ساخت فضای کار' : 'ورود به فضای کار'}</h1>
      <p class="lead">${isRegister ? 'حساب، سازمان و نخستین پروژه‌تان را یکجا بسازید.' : 'برای دسترسی به پروژه‌ها، وارد حساب خود شوید.'}</p>
      <form data-form="${isRegister ? 'register' : 'login'}" class="auth-form">
        ${isRegister ? text('name','نام و نام خانوادگی') : ''}
        ${email()}
        ${password('password',isRegister ? 'گذرواژه (حداقل ۱۲ نویسه)' : 'گذرواژه',isRegister)}
        ${isRegister ? `<div class="form-grid">${text('organization','نام سازمان')}${text('project','نام پروژه')}</div>` : ''}
        ${formError}
        <button type="submit" class="primary">${isRegister ? 'ساخت حساب و پروژه' : 'ورود به جریان'}${icon('arrow-left',18)}</button>
      </form>
      <p class="switch-auth">${isRegister ? 'قبلاً ثبت‌نام کرده‌اید؟' : 'حساب ندارید؟'} ${btn(isRegister ? 'login' : 'register',isRegister ? 'وارد شوید' : 'ساخت حساب',null,'link')}</p>
      ${!isRegister ? `<div class="demo-link"><a href="/demo">${icon('flask-conical',17)}ورود به پروژه آزمایشی${icon('chevron-left',15)}</a><small>محیط جداگانه با داده‌های ساختگی</small></div>` : ''}
    </div></section>
    <section class="plate" aria-label="جریان، دوقلوی دیجیتال مهندسی">
      <div class="plate-meta">${logoNote}<span>دوقلوی دیجیتال مهندسی</span></div>
      <div class="plate-art"><img src="/dome.svg" alt="طرح شماتیک گنبد ابرخشت، با نمایش لایه‌ها و ابعاد">
      <h2>از یک لایه خاک، تا یک تصمیم مهندسی</h2>
      <p>مدل، محاسبه و شواهد هر دارایی را در کنار تاریخچه‌اش ببینید.</p></div>
      <div class="plate-meta"><span>نمای شماتیک · بدون مقیاس</span><span class="eyebrow" dir="ltr">FIG. 01 &nbsp; / &nbsp; EARTH DOME</span></div>
    </section>
  </main>`
}

const encodeRef = ref => ref ? `${ref.id}@${ref.version}` : ''
function decodeRef(value) {
  if (!value || value === 'none') return null
  const [id,versionNumber] = value.split('@')
  return { id, version:Number(versionNumber) }
}
function referenceField(key, allowed, records, current, required = true) {
  const possible = records.filter(record => allowed.includes(record.kind))
  const selected = encodeRef(current)
  const stale = current && !possible.some(record => encodeRef(record) === selected)
  const message = stale ? 'پیوند قدیمی است؛ نسخه جاری را انتخاب کنید' : possible.length ? 'انتخاب کنید' : `ابتدا ${allowed.map(kind => kinds[kind][0]).join(' یا ')} بسازید`
  return `<label class="wide">${fields[key]}${required ? '' : ' (اختیاری)'}
    <select name="${key}" ${required || stale ? 'required' : ''}>
    ${stale ? '<option disabled selected value="">پیوند قبلی به‌روز نیست؛ دوباره انتخاب کنید</option>' : ''}
    <option value="${required ? '' : 'none'}">${required ? message : 'بدون پیوند'}</option>
    ${options(Object.fromEntries(possible.map(item => [encodeRef(item),describe(item)])),selected)}</select>
    ${stale ? '<small>تغییر یا حذف این پیوند در نسخه جدید ثبت می‌شود.</small>' : ''}</label>`
}
export function propertyValue(type, value = '') {
  if (type === 'null') return '<input disabled value="نامشخص" aria-label="مقدار">'
  if (type === 'boolean') return `<select aria-label="مقدار">${options({true:'بله',false:'خیر'},String(value))}</select>`
  return `<input aria-label="مقدار" required maxlength="500" placeholder="مقدار" ${type === 'number' ? 'type="number" step="any" dir="ltr"' : 'dir="auto"'} value="${esc(value)}">`
}
export function propertyRow(name = '', value = undefined) {
  const type = value === null ? 'null' : value === undefined ? 'number' : typeof value
  return `<div class="property">
    <input required aria-label="نام و واحد ویژگی" maxlength="100" placeholder="نام و واحد" dir="auto" value="${esc(name)}">
    <select aria-label="نوع مقدار" class="property-type">${options({number:'عدد',string:'متن',boolean:'منطقی',null:'نامشخص'},type)}</select>
    <span class="property-value">${propertyValue(type,value)}</span>
    <button type="button" class="tool" data-action="remove-property" aria-label="حذف ویژگی">${icon('minus',17)}</button>
  </div>`
}
export function readProperties(form) {
  const result = Object.create(null)
  for (const row of form.querySelectorAll('.property')) {
    const name = row.querySelector('input').value.trim()
    const type = row.querySelector('.property-type').value
    const value = row.querySelector('.property-value').firstElementChild.value
    if (!name || Object.hasOwn(result,name)) throw new Error('نام هر ویژگی باید مشخص و یکتا باشد.')
    result[name] = type === 'number' ? Number(value) : type === 'null' ? null : type === 'boolean' ? value === 'true' : value
  }
  if (!Object.keys(result).length) throw new Error('حداقل یک ویژگی مهندسی ثبت کنید.')
  return result
}
function payloadFields(kind, records, data) {
  const ref = (key, allowed, required = true) => referenceField(key,allowed,records,data[key],required)
  const string = (key, optional = false) => input(key,fields[key],data[key],'dir="auto"',optional)
  const measure = (key, percent = false) => input(key,fields[key],data[key],`dir="ltr" type="number" step="any" ${percent ? 'min="0" max="100" placeholder="نامشخص"' : 'min="0" max="1000000"'}`,percent)
  switch (kind) {
    case 'asset':
      return `${string('category')}${string('location')}${select('lifecycle',fields.lifecycle,Object.fromEntries(['planned','active','retired'].map(key => [key,statuses[key]])),data.lifecycle)}${ref('parent',['asset'],false)}`
    case 'model':
      return `${ref('asset',['asset'])}${string('modelType')}${input('geometry','مرجع هندسه (اختیاری)',data.geometry,'dir="auto"',true)}
        <fieldset class="wide"><legend>ویژگی‌های مهندسی</legend>
          <small>یکا را در نام ویژگی بنویسید؛ برای مثال: ارتفاع (m)</small>
          <div id="properties">${data.properties ? Object.entries(data.properties).map(([name,value]) => propertyRow(name,value)).join('') : propertyRow()}</div>
          ${btn('add-property','افزودن ویژگی','plus','link')}</fieldset>`
    case 'calculation': {
      const definition = data.definition ?? 'cylinder-volume@1'
      const specific = (method,body) => `<fieldset class="wide form-grid method-inputs" data-method="${method}" ${definition === method ? '' : 'hidden disabled'}>${body}</fieldset>`
      return `${ref('model',['model'])}${select('definition',fields.definition,definitions,data.definition)}
        <div class="equation" dir="ltr" id="formula">${formulaPreview[definition]}</div>
        ${measure('radius')}${measure('height')}
        ${specific('annulus-volume@1',measure('innerRadius'))}
        ${specific('dome-courses@1',`${measure('thickness')}${measure('courseHeight')}
          <small class="wide">شعاع را در پای گنبد وارد کنید. برآورد بر مبنای نیم‌بیضی دورانی در میانه هر رج است و بازشوها را لحاظ نمی‌کند. حداکثر ۵۰۰ رج.</small>`)}
        ${measure('uncertainty',true)}${hint('برآورد هندسی اولیه است و تأیید فنی یا سازه‌ای محسوب نمی‌شود. خالی گذاشتن عدم‌قطعیت یعنی مقدار آن مشخص نیست.')}`
    }
    case 'evidence':
      return `${ref('target',['asset','model','calculation'])}${string('source')}${select('classification',fields.classification,categories,data.classification)}
        ${area('content','متن شاهد، عیناً از منبع',data.content,'dir="auto"')}${measure('confidence',true)}
        ${input('expectedHash','هش تطبیقی SHA-256 (اختیاری)',data.expectedHash ?? '','dir="ltr" pattern="[a-fA-F0-9]{64}"',true)}
        ${hint('هش متن ورودی هنگام ثبت محاسبه می‌شود. اعتبارسنجی منبع، مرحله‌ای جداگانه است.')}`
    case 'decision':
      return `${ref('target',['asset','model'])}${ref('calculation',['calculation'])}${ref('evidence',['evidence'])}
        ${area('rationale',fields.rationale,data.rationale)}${hint('موضوع، شاهد و محاسبه باید به یک زنجیره مهندسی و نسخه‌های سازگار تعلق داشته باشند.')}`
    case 'knowledge':
      return `${select('origin',fields.origin,origins,data.origin ?? 'external')}${string('source')}${area('claim','متن گزاره',data.claim,'dir="auto"')}
        ${ref('evidence',['evidence'],false)}${ref('conflict',['knowledge'],false)}
        ${hint('گزاره جدید تا بررسی شواهد و رفع تعارض‌ها نامشخص می‌ماند. برای ورود از بیرون، منشأ خارجی را انتخاب کنید.')}`
    case 'document':
      return `${ref('source',Object.keys(kinds).filter(key => key !== 'document'))}${hint('متن سند از نسخه انتخابی تولید می‌شود. برای استفاده از تغییرات بعدی منبع، نسخه تازه‌ای از سند بسازید.')}`
  }
}
export function editor(kind, records, previous) {
  const label = previous ? `نسخه جدید · ${previous.code}` : `ثبت ${kinds[kind][0]}`
  return `${dialogHead(label,icon(kinds[kind][2],23))}<form data-form="record" data-kind="${kind}" data-id="${esc(previous?.id)}" data-version="${previous?.version || 0}" class="padded">
    <div class="form-grid">
      ${input('title','عنوان',previous?.title,'maxlength="180"')}
      ${input('code','کد یکتا',previous?.code,`dir="ltr" maxlength="40" pattern="[A-Z][A-Z0-9._\\-]{1,39}" placeholder="AS-001" title="۲ تا ۴۰ نویسه با شروع حرف بزرگ لاتین" ${previous ? 'readonly' : ''}`)}
      ${payloadFields(kind,records.filter(row => row.id !== previous?.id),previous?.data ?? {})}
      ${previous && reviews[kind] ? hint('نسخه جدید باید تغییر معنادار داشته باشد و دوباره بررسی شود. وضعیت نسخه قبلی در تاریخچه باقی می‌ماند.','warn') : ''}
      ${area('reason',previous ? 'دلیل تغییر' : 'دلیل ثبت','','maxlength="1000"')}
    </div>
    ${formEnd(kind === 'calculation' ? 'اجرا و ثبت' : kind === 'document' ? 'تولید سند' : previous ? 'ثبت نسخه جدید' : 'ثبت')}
  </form>`
}
export function recordBody({kind,version:current}, values) {
  const { title, code:identifier, reason, ...data } = values
  for (const key of ['parent','asset','model','target','calculation','evidence','conflict',...(kind === 'document' ? ['source'] : [])]) {
    if (Object.hasOwn(data,key)) data[key] = decodeRef(data[key])
  }
  for (const key of ['radius','innerRadius','height','thickness','courseHeight','uncertainty','confidence']) {
    if (Object.hasOwn(data,key)) data[key] = data[key] === '' ? null : Number(data[key])
  }
  if (data.expectedHash === '') delete data.expectedHash
  return { title, reason, data, ...(Number(current) ? { version:Number(current) } : { kind, code:identifier }) }
}
export function reviewForm(record) {
  const policy = reviews[record.kind]
  return `${dialogHead(policy.action)}<form class="padded" data-form="review" data-id="${record.id}" data-version="${record.version}">
    <p>${esc(record.title)} ${code(record.code)} ${version(record.version)}</p>
    ${select('status','نتیجه بررسی',{'':'انتخاب کنید',[policy.yes]:statuses[policy.yes],[policy.no]:statuses[policy.no]})}
    ${area('reason','مبنای بررسی و تصمیم شما')}${formEnd('ثبت نتیجه بررسی')}</form>`
}
export function adminForm(action, session, workspace, id) {
  const organization = session.organizations.find(row => row.id === id)
  const member = workspace?.members.find(row => row.id === id)
  const project = workspace?.project
  const owners = session.organizations.filter(row => row.role === 'owner')
  const names = { profile:'ویرایش حساب', password:'تغییر گذرواژه', organization:'سازمان جدید', renameOrg:'ویرایش نام سازمان', project:'پروژه جدید', renameProject:'ویرایش نام پروژه', member:member ? 'تغییر دسترسی عضو' : 'افزودن عضو' }
  let body
  switch (action) {
    case 'profile': body = text('name','نام و نام خانوادگی',session.user.name); break
    case 'password': body = password('currentPassword','گذرواژه کنونی')+password('password','گذرواژه جدید (حداقل ۱۲ نویسه)',true); break
    case 'organization': case 'renameOrg': body = text('name','نام سازمان',organization?.name); break
    case 'project': body = select('orgId','سازمان',Object.fromEntries(owners.map(row => [row.id,row.name])),id || project?.orgId)+text('name','نام پروژه'); break
    case 'renameProject': body = text('name','نام پروژه',project.name); break
    case 'member':
      body = email(member?.email,member ? 'readonly' : '')+select('role','سطح دسترسی',{ viewer:roles.viewer, engineer:roles.engineer, admin:roles.admin, ...(member ? { remove:'حذف از پروژه' } : {}) },member?.role)
        +hint('ایمیل باید متعلق به یک حساب ثبت‌شده باشد. افزودن به پروژه، عضویت سازمان را نیز برقرار می‌کند.')
  }
  return `${dialogHead(names[action])}<form class="padded" data-form="admin" data-task="${action}" data-id="${esc(id)}" data-version="${organization?.version ?? project?.version ?? 0}" data-previous="${member?.role ?? ''}">${body}${formEnd()}</form>`
}
