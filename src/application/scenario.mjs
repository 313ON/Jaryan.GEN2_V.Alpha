import { access, fail, forbidden } from './common.mjs'
import { save } from './engineering.mjs'
import { demoWeather } from '../domain/thermal.js'
import { pin } from '../domain/validation.mjs'

const codes = ['ASSET','SRC','DOME','SITE','BH','WX','ENERGY','START','WORK','REPORT'].map(name => 'DEMO-' + name)

export async function scenario(repo, user, pid) {
  if (user?.email !== 'demo@jaryan.invalid') forbidden()
  await repo.lockProject(pid)
  await access(repo,user,pid,'admin')
  const heads = await repo.heads(pid)
  if (heads.some(row => codes.includes(row.code) ||
    (row.kind === 'activity' && ['demo.1','demo.2'].includes(row.data.wbs.toLowerCase())))) {
    fail(409,'scenario_exists','کدهای سناریوی آموزشی قبلاً استفاده شده‌اند. سوابق موجود حفظ شدند.')
  }
  const create = (kind, code, title, data) => save(repo,user,pid,{
    kind, code:'DEMO-' + code, title:'آموزشی · ' + title, data,
    reason:'سناریوی نمایشی با داده‌های ساختگی؛ فاقد اعتبار برای طراحی و اجرا',
  })
  const asset = await create('asset','ASSET','پناهگاه خاکی',{
    category:'گنبد ابرخشت آزمایشی',location:'قطعهٔ فرضی شماره یک', lifecycle:'planned',
  })
  const source = await create('source','SRC','دفترچهٔ فرضیات سناریو',{
    origin:'internal', purpose:'field-record', locator:'Jaryan DEMO / 01',
    content:'تمام مختصات، ابعاد، ترازها، لایه‌ها، آزمایش‌ها، اقلیم و کارکردها داده‌های ساختگی هستند. ' +
      'رسانندگی فرضی خاک ۰٫۸ و عایق ۰٫۰۴ وات بر متر کلوین است. این مقادیر مبنای فنی یا نرخ مرجع نیستند.',
  })
  const dome = await create('dome','DOME','پوسته با ورودی و نورگیر',{
    asset:pin(asset), material:'خاک متراکم فرضی در کیسه', materialRef:pin(source),
    parameters:{unit:'m',diameter:7,height:4.5,wallHeight:1,thickness:0.38,rings:24,profile:'ellipse',openings:[
      {id:'door',azimuth:0,width:1.3,height:2.1,sill:0},
      {id:'window',azimuth:105,width:0.85,height:0.7,sill:1.15},
    ]},
  })
  const site = await create('site','SITE','محدوده و برداشت فرضی',{
    asset:pin(asset),source:pin(source),latitude:32.61,longitude:54.11,elevation:100,
    boundary:[[54.1093,32.6096],[54.11065,32.6096],[54.1106,32.6104],[54.1094,32.6105]],
    markers:[
      {id:'M1',label:'کارگاه',latitude:32.6098,longitude:54.1096,elevation:99.55,asset:pin(asset)},
      {id:'M2',label:'انبار خاک',latitude:32.6103,longitude:54.1103,elevation:100.7},
    ],
  })
  const hole = await create('borehole','BH','برش خاک و نمونه‌ها',{
    site:pin(site),source:pin(source),latitude:32.60977,longitude:54.11035,elevation:99.85,depth:10,
    observed:'2025-01-05', groundwater:[{id:'G1',date:'2025-01-06',depth:6.4}],
    layers:[
      {id:'L1',top:0,bottom:1.6,soil:'خاک سطحی'},
      {id:'L2',top:1.6,bottom:5.5,soil:'رس سیلتی'},
      {id:'L3',top:5.5,bottom:10,soil:'ماسه و شن'},
    ],
    samples:[{id:'S1',depth:2.4,description:'دستی'},{id:'S2',depth:7,description:'مغزه'}],
    tests:[
      {id:'T1',sample:'S1',kind:'moisture',value:17,unit:'%',method:'خشک‌کردن آزمایشی'},
      {id:'T2',sample:'S2',kind:'moisture',value:23,unit:'%',method:'خشک‌کردن آزمایشی'},
      {id:'T3',sample:'S2',kind:'grain',value:51,unit:'%',sieve:0.425,method:'الک آزمایشی'},
    ],
  })
  const weather = await create('weather','WX','داده‌های ساختگی اقلیم',{
    site:pin(site),source:pin(source),series:demoWeather(),
  })
  const sample = weather.data.series.rows[0]
  const energy = await create('energy','ENERGY','اثر عایق بر انتقال گرما',{
    dome:pin(dome), weather:pin(weather), source:pin(source), conductivity:0.8, insulation:0.05, insulationK:0.04,
    inside:20, outside:sample.temperature, time:sample.time, azimuth:0, uncertainty:null,
  })
  const start = await create('activity','START','تحویل کارگاه',{
    target:pin(asset), source:pin(source), wbs:'DEMO.1', milestone:true, start:'2025-01-14', finish:'2025-01-14',
    actualStart:'2025-01-14', actualFinish:'2025-01-14',
  })
  const work = await create('activity','WORK','رج‌چینی پوسته',{
    target:pin(dome), weather:pin(weather), source:pin(source), wbs:'DEMO.2', metric:'bagLength',
    predecessors:[pin(start)], start:'2025-01-15', finish:'2025-01-30',
    crew:4, hours:8, weekdays:[0,1,2,3,4,6], trade:'اجرای ابرخشت', shift:'روز',
    material:'خاک متراکم فرضی', materialQuantity:dome.data.volume, materialUnit:'m³', procurement:'ordered',
    logs:[
      {id:'D1',date:'2025-01-15',hours:[8,8,8,8],completed:25,note:'آغاز رج‌چینی فرضی'},
      {id:'D2',date:'2025-01-16',hours:[7,7,7,7],completed:21,note:'تحویل نمونهٔ آزمایشی'},
    ],
    constraints:'بازبینی شرایط جوی پیش از شروع کار',
    risks:[{id:'R1',description:'تأخیر در تحویل مصالح',owner:'مسئول فرضی تدارکات',state:'open'}],
  })
  await create('report','REPORT','نشست مرور سناریوی ساختگی',{
    format:'meeting', sources:[asset,source,dome,site,hole,weather,energy,start,work].map(pin),
    notes:'فقط برای آموزش: قطر گنبد را تغییر دهید و اثر آن بر انرژی، متره، فعالیت و گزارش را بررسی کنید.',
  })
  return {id:dome.id}
}
