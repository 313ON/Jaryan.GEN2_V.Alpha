import { loading, pages, kinds, btn, blank, dialogHead, hint, formulaPreview } from './ui.js'
import { auth, editor, recordBody, reviewForm, adminForm, propertyRow, propertyValue, readProperties } from './forms.js'
import { shell, pageBody, details, comparison, graph, recordTable, filterBar } from './views.js'
import { studios } from './ui.js'
import { mountPage, confirmImpact, readStudio, downloadReport } from './workspace.js'

const app = document.querySelector('#app')
const modal = document.querySelector('#modal')
const notice = document.querySelector('#notice')
const state = { session:null, workspace:null, health:null, page:'dashboard', history:[], selected:null }
let serial = 0
let popupSerial = 0
let timer
let saving = false
let unmount

function announce(message) {
  notice.textContent = message
  notice.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => { notice.hidden = true },4500)
}
async function request(path, body) {
  const options = body ? { method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body) } : {}
  let response
  try { response = await fetch(path,{ ...options, cache:'no-store', signal:AbortSignal.timeout(30000) }) }
  catch {
    throw new Error(body ? 'اتصال قطع شد و نتیجه ثبت مشخص نیست. پیش از تکرار، وضعیت پروژه را بررسی کنید.' : 'ارتباط با سرویس برقرار نشد. وضعیت اجرا را بررسی کنید.')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok && path !== '/health') {
    if (response.status === 401 && state.session?.user && path !== '/api/password') {
      modal.close()
      state.session = state.workspace = null
      app.innerHTML = auth()
      announce('نشست شما پایان یافته است. دوباره وارد شوید.')
    }
    throw new Error(result?.error || 'سرویس نتوانست درخواست را انجام دهد.')
  }
  if (!result) throw new Error('پاسخ سرویس معتبر نیست.')
  return result
}
const projectPath = () => `/api/projects/${state.workspace.project.id}`
const recordPath = id => `${projectPath()}/records/${id}`
function render() {
  unmount?.()
  document.title = `${pages[state.page][0]} | جریان`
  app.innerHTML = shell(state,pageBody(state))
  unmount = mountPage(app,state,request,render,announce)
}
async function load(projectId = state.workspace?.project.id, page = state.page) {
  unmount?.()
  unmount = null
  if (projectId!==state.workspace?.project.id) state.focusId=undefined
  const tick = ++serial
  app.innerHTML = `<div class="splash">${loading}</div>`
  try {
    const [session,health] = await Promise.all([request('/api/session'), request('/health').catch(() => null)])
    if (tick !== serial) return
    state.session = session
    state.health = health
    if (!session.user) {
      state.workspace = null
      state.page = 'dashboard'
      document.title = 'ورود | جریان'
      app.innerHTML = auth()
      return
    }
    const project = session.projects.find(row => row.id === projectId) ?? session.projects[0]
    const workspace = project ? await request(`/api/projects/${project.id}`) : null
    if (tick !== serial) return
    state.workspace = workspace
    state.page = project ? page : 'management'
    render()
  } catch (error) {
    if (tick !== serial) return
    app.innerHTML = `<div class="splash">${blank('دریافت فضای کار ناموفق بود',error.message,btn('refresh','تلاش دوباره','refresh-cw'),'wifi-off')}</div>`
  }
}
function popup(body, wide = false) {
  popupSerial++
  modal.classList.toggle('large',wide)
  modal.innerHTML = body
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
  modal.querySelector('input:not([readonly]), textarea, select, [data-action="close"]')?.focus({preventScroll:true})
}
function showVersion(number) {
  const item = state.history.find(row => row.version === Number(number))
  if (!item) throw new Error('نسخه انتخاب‌شده پیدا نشد.')
  state.selected = item
  popup(details(state.history,item,state.workspace),true)
}
async function show(id, version) {
  popup(dialogHead('دریافت تاریخچه')+loading)
  const tick = popupSerial
  try {
    const { history } = await request(recordPath(id))
    if (tick !== popupSerial || !modal.open) return
    state.history = history
    showVersion(version)
  } catch (error) {
    if (tick === popupSerial && modal.open) popup(dialogHead('خطای دریافت')+hint(error.message,'warn'))
  }
}
function filter(root) {
  const query = root.querySelector('#query').value.trim().toLocaleLowerCase('fa')
  const status = root.querySelector('#status').value
  const kind = root.querySelector('#kind')?.value ?? state.page
  const heads = state.workspace.records
  const matches = heads.filter(row => (!kinds[kind] || row.kind === kind) && (!status || status === row.status)
    && (!query || JSON.stringify(row).toLocaleLowerCase('fa').includes(query)))
  root.querySelector('#results').innerHTML = recordTable(matches,heads)
}
function search() {
  const rows = state.workspace.records
  popup(`${dialogHead('جست‌وجو در پروژه')}${filterBar(rows)}<div id="results">${recordTable(rows,rows)}</div>`,true)
  modal.querySelector('#query').focus()
}
async function activate(button) {
  const { action,page,id,kind,version,task } = button.dataset
  switch (action) {
    case 'login': case 'register': app.innerHTML = auth(action === 'register'); break
    case 'logout': await request('/api/logout',{}); await load(null,'dashboard'); break
    case 'refresh': await load(); break
    case 'scenario': {
      button.disabled=true
      try {
        const result=await request(projectPath()+'/scenario',{})
        state.focusId=result.id
        await load(undefined,'dome')
      } finally { button.disabled=false }
      break
    }
    case 'menu': app.querySelector('.shell').classList.toggle('menu-open'); break
    case 'pdf': await downloadReport(recordPath(id),state.selected); break
    case 'studio':
    case 'go':
      modal.close()
      state.page = page ?? state.workspace.records.find(row=>row.id===id).kind
      state.focusId = id
      render()
      document.querySelector('#main').focus({preventScroll:true})
      window.scrollTo(0,0)
      break
    case 'search': search(); break
    case 'close': modal.close(); break
    case 'new':
      popup(`${dialogHead('ثبت مورد جدید')}<div class="picker">${Object.keys(kinds).map(key => btn('create',kinds[key][0],kinds[key][2],'secondary',`data-kind="${key}"`)).join('')}</div>`)
      break
    case 'create':
      if (studios[kind]) {
        modal.close()
        state.page=kind
        state.focusId=''
        render()
      } else popup(editor(kind,state.workspace.records))
      break
    case 'add-property':
      modal.querySelector('#properties').insertAdjacentHTML('beforeend',propertyRow())
      modal.querySelector('.property:last-child input').focus()
      break
    case 'remove-property': button.closest('.property').remove(); break
    case 'show': await show(id,version); break
    case 'version': showVersion(version); break
    case 'revise':
      if (studios[state.selected.kind]) {
        state.focusId=state.selected.id
        state.page=state.selected.kind
        modal.close()
        render()
      } else popup(editor(state.selected.kind,state.workspace.records,state.selected))
      break
    case 'review': popup(reviewForm(state.selected)); break
    case 'admin': popup(adminForm(task,state.session,state.workspace,id)); break
    case 'verify': {
      const area = modal.querySelector('#verified')
      area.innerHTML = loading
      button.disabled = true
      try {
        const output = await request(`${recordPath(id)}/verify?version=${version}`)
        area.innerHTML = hint(`${output.valid ? 'صحت نسخه تأیید شد' : 'صحت نسخه تأیید نشد'} · ${output.details}`,output.valid ? '' : 'warn')
      } catch (error) { area.innerHTML = hint(error.message,'warn') }
      finally { button.disabled = false }
      break
    }
  }
}
async function saveAdmin({ task,id,version,previous },data) {
  const paths = {
    profile:'/api/profile', password:'/api/password', organization:'/api/organizations',
    renameOrg:`/api/organizations/${id}/rename`, project:'/api/projects',
    renameProject:state.workspace && `${projectPath()}/rename`,
    member:state.workspace && `${projectPath()}/members`,
  }
  if (task === 'renameOrg' || task === 'renameProject') data.version = Number(version)
  if (task === 'member') data.previous = previous || null
  const result = await request(paths[task],data)
  modal.close()
  await load(task === 'project' ? result.id : undefined,task === 'project' ? 'dashboard' : 'management')
  announce('تغییرات ثبت شد.')
}
async function submit(form) {
  const data = Object.fromEntries(new FormData(form))
  const { form:action, id, version } = form.dataset
  if (action === 'register' || action === 'login') {
    await request(`/api/${action}`,data)
    await load(null,'dashboard')
    return
  }
  if (action === 'admin') return saveAdmin(form.dataset,data)
  if (action === 'studio') {
    const payload=readStudio(state,form)
    if (!confirmImpact(state.workspace.records,id,payload)) return
    const result=await request(id?recordPath(id):projectPath()+'/records',payload)
    state.focusId=result.id
    await load()
    announce('نسخه جدید ثبت شد و وضعیت وابستگی‌ها به‌روز شد.')
    return
  }
  if (form.dataset.kind === 'model') data.properties = readProperties(form)
  const payload=action==='record'?recordBody(form.dataset,data):{...data,version:Number(version)}
  if (!confirmImpact(state.workspace.records,id,payload)) return
  const record=await request(action==='record'?(id?recordPath(id):projectPath()+'/records'):recordPath(id)+'/review',payload)
  modal.close()
  const pid = state.workspace.project.id
  await load()
  if (state.workspace?.project.id === pid && app.querySelector('#main')) await show(record.id,record.version)
}

document.addEventListener('click',event => {
  const button = event.target.closest('button[data-action]')
  if (!button || saving) return
  activate(button).catch(error => announce(error.message))
})
document.addEventListener('submit',async event => {
  event.preventDefault()
  if (saving) return
  const form = event.target
  if (!form.dataset.form || !form.querySelector('[type="submit"]')) return
  const errorBox = form.querySelector('.form-error')
  const button = form.querySelector('[type="submit"]')
  const previous = button.innerHTML
  errorBox.hidden = true
  saving = true
  button.disabled = true
  button.textContent = 'در حال ثبت…'
  try { await submit(form) }
  catch (error) {
    errorBox.textContent = error.message
    errorBox.hidden = false
    errorBox.focus()
  } finally {
    saving = false
    button.disabled = false
    button.innerHTML = previous
  }
})
modal.addEventListener('cancel',event => { if (saving) event.preventDefault() })
modal.addEventListener('close',() => {
  if (!modal.open) {
    popupSerial++
    modal.replaceChildren()
    state.history = []
    state.selected = null
  }
})
document.addEventListener('input',event => {
  const element = event.target
  if (element.name === 'code') element.value = element.value.toUpperCase()
  if (element.id === 'query') filter(element.closest('dialog,main'))
})
document.addEventListener('change',event => {
  const element = event.target
  const { id,value,name } = element
  if (element.classList.contains('property-type')) element.nextElementSibling.innerHTML = propertyValue(value)
  if (id === 'kind' || id === 'status') filter(element.closest('dialog,main'))
  if (id === 'project') load(value,'dashboard')
  if (id === 'focus') {
    app.querySelector('#graph').outerHTML = graph(state.workspace.records,value)
    app.querySelector('#focus').focus({preventScroll:true})
  }
  if (id === 'compare') {
    const other = state.history.find(row => row.version === Number(value))
    modal.querySelector('.diff').innerHTML = comparison(state.selected,other,state.workspace.records)
  }
  if (name === 'definition') {
    for (const group of element.form.querySelectorAll('[data-method]')) {
      group.disabled = group.hidden = group.dataset.method !== value
    }
    modal.querySelector('#formula').textContent = formulaPreview[value]
  }
})
document.addEventListener('keydown',event => {
  if (modal.open || saving) return
  if ((event.ctrlKey || event.metaKey) && event.code === 'KeyK' && state.workspace) {
    event.preventDefault()
    search()
  }
  if (event.key === 'Escape') app.querySelector('.shell')?.classList.remove('menu-open')
})
load()
