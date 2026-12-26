import {randomBytes} from 'node:crypto'
import {register,issue} from './accounts.mjs'
import {save} from './engineering.mjs'

const pin=({id,version})=>({id,version})
const email='demo@jaryan.invalid'
export async function courseExample(repo,user,pid,dome) {
  if (user.email!==email || dome.code!=='DOM-01') throw Error('Expected the synthetic dome')
  const reason='برآورد آموزشی چیدمان رج‌ها با داده‌های ساختگی'
  const model=await save(repo,user,pid,{kind:'model',code:'MOD-02',title:'مقطع بیضوی گنبد',reason,data:{
    asset:pin(dome),modelType:'پوسته دورانی',geometry:'section-B / 01',
    properties:{'شعاع پایه (m)':3.5,'ارتفاع (m)':4.2,'ضخامت افقی (m)':0.4,'ارتفاع رج (m)':0.2}
  }})
  await save(repo,user,pid,{kind:'calculation',code:'CAL-02',title:'مترهٔ رج‌های گنبد',reason,data:{
    model:pin(model),definition:'dome-courses@1',radius:3.5,height:4.2,thickness:0.4,courseHeight:0.2,uncertainty:null
  }})
}
export async function demoSession(repo,token) {
  let account=await repo.findUser(email)
  if (!account) {
    const {user,pid}=await register(repo,{email,name:'مهندس نمونه',password:randomBytes(32).toString('hex'),
      organization:'استودیوی آزمایشی جریان',project:'اقامتگاه ابرخشت کویر'})
    account=user
    const create=(kind,code,title,data)=>save(repo,user,pid,{kind,code,title,data,reason:'ثبت نمونهٔ ساختگی برای آموزش'})
    const review=(record,status,reason)=>save(repo,user,pid,{version:record.version,status,reason},record.id,true)
    const compound=await create('asset','SITE-01','مجموعهٔ اقامتی کویر',{category:'محوطه',location:'سایت آزمایشی',lifecycle:'active',parent:null})
    const dome=await create('asset','DOM-01','گنبد مرکزی',{category:'گنبد ابرخشت',location:'بخش مرکزی',lifecycle:'planned',parent:pin(compound)})
    await courseExample(repo,user,pid,dome)
    const base=await create('asset','FND-01','پی حلقوی گنبد',{category:'پی',location:'تراز مبنا',lifecycle:'active',parent:pin(dome)})
    const model=await create('model','MOD-01','مدل هندسی پی حلقوی',{asset:pin(base),modelType:'حلقه استوانه‌ای',
      geometry:'section-A / 01',properties:{'شعاع بیرونی (m)':3.5,'شعاع داخلی (m)':3,'ارتفاع (m)':0.45}})
    const run=await create('calculation','CAL-01','برآورد حجم پی',{model:pin(model),definition:'annulus-volume@1',radius:3.5,innerRadius:3,height:0.45,uncertainty:4})
    const source=await create('source','SRC-01','دفتر میدانی ساختگی',{origin:'field',purpose:'field-record',locator:'دفتر میدانی · صفحهٔ ۱۲',
      content:'ثبت آزمایشی برای بخش ابعاد پی؛ داده‌ها ساختگی هستند.'})
    const evidence=await create('evidence','EV-01','برداشت ابعاد پی',{target:pin(model),source:'دفتر میدانی ساختگی، صفحه ۱۲',sourceRef:pin(source),classification:'field',
      content:'در داده‌های تمرینی ارتفاع پی ۴۵ سانتی‌متر و عرض حلقه ۵۰ سانتی‌متر است.',confidence:90})
    const checked=await review(evidence,'validated','ابعاد با برداشت آزمایشی مطابقت دارد.')
    const decision=await create('decision','DEC-01','مبنای برآورد اولیه',{target:pin(base),calculation:pin(run),evidence:pin(checked),
      rationale:'مدل حلقه برای برآورد اولیهٔ حجم مصالح به کار رود. این تصمیم مجوز اجرا نیست.'})
    const approved=await review(decision,'approved','صرفاً برای برآورد تمرینی')
    await create('document','DOC-01','گزارش تصمیم برآورد پی',{source:pin(approved)})
    const packageRecord=await create('source','PKG-01','بسته دانشی آزمایشی پیمانکار',{
      origin:'external',purpose:'knowledge-package',locator:'یادداشت آزمایشی · نسخهٔ ارائه‌شده',
      content:'ارتفاع اسمی پی ۴۵ سانتی‌متر است؛ این داده ساختگی است.',
    })
    await create('knowledge','KN-01','ابعاد ثبت‌شدهٔ پی',{origin:'external',source:'یادداشت آزمایشی پیمانکار',
      packageRef:pin(packageRecord),claim:'ارتفاع اسمی پی ۴۵ سانتی‌متر است.',evidence:pin(checked),conflict:null})
  }
  return issue(repo,{id:account.id,name:account.name,email},token,true)
}
