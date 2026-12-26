import {canonical,check,choice,digest,pin,text} from './validation.mjs'
import {brief,formats,contextLabels,statusName} from './briefing.js'
import {periods} from './schedule.js'

const supported=['asset','model','calculation','source','evidence','decision','knowledge','dome','site','borehole','activity','weather','energy']
export const reportType={
  keys:['format','sources','notes'],
  build({data,resolve,projectId,projectName,at,code,title,id,version,context}) {
    const format=choice(data.format,Object.keys(formats))
    const notes=data.notes===''?'':text(data.notes,'یادداشت مسئول گزارش',8000,true)
    check(Array.isArray(data.sources) && data.sources.length>0 && data.sources.length<=100,'REPORT_SOURCES','۱ تا ۱۰۰ مرجع برای گزارش انتخاب کنید.')
    const records=data.sources.map(ref=>resolve(ref,supported,'section'))
    check(new Set(records.map(row=>row.id)).size===records.length,'DUPLICATE_SOURCE','مرجع تکراری در گزارش.')
    const generator='jaryan-review@1'
    const sections=records.map(row=>{
      const facts=brief(row)
      if (row.kind==='activity' && format==='weekly') {
        for (const week of periods([row.data],'week')) facts.push('هفته '+week.period+' · نفرساعت برنامه '+week.planned+' · واقعی '+(week.actual??'نامشخص'))
      }
      if (row.kind==='activity' && ['weekly','daily','inspection'].includes(format)) {
        for (const item of row.data.logs) facts.push(item.date+' · '+item.completed+' '+row.data.unit+' · '+item.note)
      }
      const assumptions=row.data.assumptions
      return {header:row.title+' · '+row.code+' / v'+row.version,lines:[
        statusName(row.status)+' · '+contextLabels[context(row)],...facts,
        ...(assumptions?(Array.isArray(assumptions)?assumptions:[assumptions]):[]),
        'مرجع: '+row.id+' / v'+row.version,
        'روش: '+(row.data.method??row.data.definition??'رکورد پروژه'),
        'اجرا: '+(row.data.execution?.id??row.data.fingerprint??'ندارد'),
        ...row.links.map(ref=>ref.type+': '+ref.id+' / v'+ref.version),
        'SHA-256: '+row.hash,
      ]}
    })
    const heading=[formats[format]+' · '+title,'پروژه: '+projectName,projectId,'سند: '+code+' / v'+version,id,
      'زمان تولید: '+at,'وضعیت: پیش‌نویس بدون تصویب · برای بررسی، بدون گواهی فنی',generator]
    const content=[...heading,...sections.flatMap(section=>['',section.header,...section.lines]),'','یادداشت مسئول گزارش:',notes||'ندارد'].join('\n')
    check(content.length<=200000,'REPORT_LIMIT','گزارش طولانی است. بخش‌های کمتری انتخاب کنید.')
    return {status:'generated',data:{format,notes,sources:records.map(pin),projectName,generator,content,
      contentHash:digest(content),sections,approval:'unapproved',fingerprint:digest(canonical({generator,heading,sections,notes}))}}
  },
}
