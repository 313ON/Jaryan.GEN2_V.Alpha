import test from 'node:test'
import assert from 'node:assert/strict'
import { editor, recordBody, reviewForm } from '../public/forms.js'

test('calculation form exposes versioned definitions and serializes V2 inputs with units', () => {
  const form = editor('calculation', [{ id:'model-1', version:3, kind:'model', title:'مدل', code:'MD-01' }])
  assert.match(form, /cylinder-volume@2/)
  assert.match(form, /annulus-volume@2/)
  assert.match(form, /dome-courses@2/)
  assert.match(form, /data-method="annulus-volume@2"/)
  const body = recordBody({ kind:'calculation', version:'0' }, {
    title:'پوسته', code:'CL-02', reason:'آزمون فرم', model:'model-1@3',
    definition:'annulus-volume@2', radius:'3', innerRadius:'2', height:'0.5', uncertainty:'4',
  })
  assert.deepEqual(body.data.model, { id:'model-1', version:3 })
  assert.deepEqual(body.data.radius, { value:3, unit:'m' })
  assert.deepEqual(body.data.innerRadius, { value:2, unit:'m' })
  assert.deepEqual(body.data.height, { value:0.5, unit:'m' })
  assert.deepEqual(body.data.uncertainty, { value:4, unit:'%' })

  const legacy = recordBody({ kind:'calculation', version:'0' }, {
    title:'استوانه', code:'CL-03', reason:'آزمون سازگاری', model:'model-1@3',
    definition:'cylinder-volume@1', radius:'3', height:'0.5', uncertainty:'0',
  })
  assert.equal(legacy.data.radius, 3)
  assert.equal(legacy.data.uncertainty, 0)
})

test('knowledge form pins only an identified package source and gates incomplete trust reviews', () => {
  const packageSource = { id:'pkg-1', version:2, kind:'source', title:'بسته', code:'PKG-01', data:{ purpose:'knowledge-package' } }
  const fieldSource = { id:'field-1', version:1, kind:'source', title:'میدانی', code:'SRC-01', data:{ purpose:'field-record' } }
  const form = editor('knowledge', [packageSource, fieldSource])
  assert.match(form, /name="packageRef"/)
  assert.match(form, /pkg-1@2/)
  assert.doesNotMatch(form, /field-1@1/)
  assert.match(editor('source', []), /knowledge-package/)

  const missing = reviewForm({ id:'knowledge-1', version:1, title:'گزاره', code:'KN-01', kind:'knowledge', data:{} })
  assert.match(missing, /بسته دانش نسخه‌دار/)
  assert.match(missing, /شاهد اعتبارسنجی‌شده/)
  assert.doesNotMatch(missing, /value="trusted"/)
  const linked = reviewForm({
    id:'knowledge-1', version:2, title:'گزاره', code:'KN-01', kind:'knowledge',
    data:{ packageRef:{ id:'pkg-1', version:2 }, evidence:{ id:'ev-1', version:1 } },
  })
  assert.match(linked, /value="trusted"/)
})
