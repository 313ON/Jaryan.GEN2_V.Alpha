import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { formats } from '../domain/briefing.js'

const builder = fileURLToPath(new URL('./report.py', import.meta.url))
const unavailable = () => Object.assign(new Error('تولید PDF در دسترس نیست. مسیر محیط پایتون و افزونهٔ PDF را بررسی کنید یا خروجی متنی بگیرید.'),
  { status:503, code:'pdf_unavailable' })
let active = 0

export async function renderPdf(record) {
  if (record.kind !== 'report' || record.status !== 'generated' || record.data.approval !== 'unapproved') {
    throw Object.assign(new Error('بازنگری گزارش معتبر نیست.'), {status:409,code:'invalid_report'})
  }
  const binary = process.env.JARYAN_PDF_PYTHON || join(process.env.LOCALAPPDATA ?? '', 'Programs/GapGPT/resources/gap-runtime/python/python.exe')
  const skill = process.env.JARYAN_PDF_SKILL || join(homedir(), '.gapcode/plugins/cache/gapgpt/pdf/26.1206.10004/skills/pdf')
  if (!isAbsolute(binary) || !isAbsolute(skill)) throw unavailable()
  if (active >= 2) throw Object.assign(new Error('تولید گزارش در جریان است؛ کمی بعد دوباره تلاش کنید.'),{status:503,code:'pdf_busy'})
  const { projectId, id, version, title, code, at, actor, data } = record
  const { projectName, generator, format, contentHash, sections, notes } = data
  const input = Buffer.from(JSON.stringify({projectId,id,version,title,code,at,actor,projectName,generator,
    format:formats[format],contentHash,sections,notes}))
  if (input.length > 1500000) throw Object.assign(new Error('برای PDF تعداد کمتری بخش انتخاب کنید.'),{status:413,code:'pdf_size'})
  active++
  try {
    return await new Promise((resolve,reject) => {
      const child = execFile(binary, ['-I','-B','-X','utf8',builder,skill], {
        windowsHide:true, shell:false, timeout:20000, maxBuffer:16 * 1024 * 1024, encoding:'buffer',
      }, (error,bytes) => {
        if (error || bytes.subarray(0,5).toString() !== '%PDF-' || !bytes.subarray(-32).includes('%%EOF')) reject(unavailable())
        else resolve(bytes)
      })
      child.stdin.on('error', () => reject(unavailable()))
      child.stdin.end(input)
    })
  } catch {
    throw unavailable()
  } finally {
    active--
  }
}
