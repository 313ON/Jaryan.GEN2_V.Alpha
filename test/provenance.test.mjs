import test from 'node:test'
import assert from 'node:assert/strict'
import {derive,digest,canonical,replay} from '../src/domain/index.mjs'

function write(kind,code,data,records=[],previous=null,review=null,legacyEvidence=false) {
  const identity={id:code.toLowerCase(),version:previous?previous.version+1:1,title:code,code,kind,
    actorId:'author',actor:'مهندس',reason:'ثبت منبع آزمایشی',at:'2026-01-01T00:00:00.000Z'}
  const record={...identity,...derive({...identity,data,records,previous,review,legacyEvidence})}
  return {...record,hash:digest(canonical(record))}
}
const ref=record=>({id:record.id,version:record.version})

test('source revisions preserve exact source bytes, identity, hash, and evidence provenance',()=>{
  const source=write('source','SRC-01',{origin:'external',purpose:'reference',locator:'آیین‌نامهٔ آزمایشی · بند ۱',content:'بند منبع\nبا حفظ بایت‌های متن'})
  assert.equal(source.status,'unverified')
  assert.equal(source.data.contentHash,digest(source.data.content))
  assert.equal(replay(source,[]),true)
  const target=write('asset','AS-01',{category:'پی',location:'سایت',lifecycle:'planned',parent:null})
  const proof=write('evidence','EV-01',{target:ref(target),source:'ارجاع آزمایشی',sourceRef:ref(source),classification:'reference',content:'خلاصهٔ شاهد',confidence:91},[source,target])
  assert.equal(proof.data.provenanceVersion,1)
  assert.deepEqual(proof.links,[
    {id:target.id,version:target.version,type:'target'},
    {id:source.id,version:source.version,type:'source'},
  ])
  const checked=write('evidence','EV-01',proof.data,[source,target,proof],proof,'validated')
  assert.equal(replay(checked,[source,target,proof],proof),true)
  const unlinked=write('evidence','EV-02',{target:ref(target),source:'ارجاع بدون پیوند',sourceRef:null,classification:'reference',content:'خلاصهٔ شاهد',confidence:91},[source,target])
  assert.throws(()=>write('evidence','EV-02',unlinked.data,[source,target,unlinked],unlinked,'validated'),{code:'MISSING_SOURCE'})
  const oldTemplate=write('evidence','EV-03',{target:ref(target),source:'دفتر قدیمی',classification:'field',content:'شاهد قدیمی',confidence:90},[target])
  const {provenanceVersion,...oldData}=oldTemplate.data
  const {hash:ignoredHash,...oldBody}=oldTemplate
  const oldUnknown={...oldBody,data:oldData,hash:digest(canonical({...oldBody,data:oldData}))}
  const oldChecked=write('evidence','EV-03',oldData,[target,oldUnknown],oldUnknown,'validated',true)
  assert.equal(replay(oldChecked,[target,oldUnknown],oldUnknown),true)
  assert.throws(()=>write('source','SRC-02',{origin:'external',purpose:'reference',content:'محتوای خراب',expectedHash:'0'.repeat(64)}),{code:'HASH_MISMATCH'})
})
