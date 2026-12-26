import { check, pin, same, text } from './validation.mjs'
import { evaluate } from './geometry.js'

export const domeType = {
  keys:['asset', 'material', 'materialRef', 'calculation', 'parameters'],
  build({ data, resolve }) {
    const asset = resolve(data.asset, ['asset'], 'asset')
    const source = data.materialRef == null ? null : resolve(data.materialRef, ['source'], 'material')
    const run = data.calculation == null ? null : resolve(data.calculation, ['calculation'], 'baseline')
    if (run) {
      const model = resolve(run.data.model, ['model'])
      check(same(model.data.asset, asset) && run.data.definition.startsWith('dome-courses@') && run.status !== 'failed',
        'WRONG_BASELINE', 'مبنای مقایسه باید محاسبهٔ رج‌های همین بازنگری دارایی باشد.')
    }
    const { quantities } = evaluate(data.parameters)
    return {
      status:'preliminary',
      data:{
        asset:pin(asset), material:text(data.material, 'شرح مصالح', 300),
        materialRef:source ? pin(source) : null, calculation:run ? pin(run) : null,
        parameters:data.parameters, ...quantities,
        units:{ radius:'m', grossArea:'m²', shellArea:'m²', openingArea:'m²', volume:'m³', interiorVolume:'m³',
          bagLength:'m', courseHeight:'m', azimuth:'°' },
        assumptions:[
          'نیمرخ در مرز رج‌ها خطی شده است. حجم از تفاضل مخروط‌های ناقص با ضخامت افقی به دست می‌آید.',
          'عرض هر بازشو طول کمان در تراز پایه است. زاویهٔ بازشو تا نعل درگاه ثابت است.',
          'مساحت خالص فقط سطح خارجی جانبی است؛ حجم داخل تا سطح فرضی بازشوها محاسبه می‌شود.',
          'طول محور رج‌ها بدون پرت، وصله و تراکم برآورد شده است. محاسبهٔ پیوندی صرفاً مبنای مقایسه است.',
          'این مترهٔ مقدماتی ارزیابی پایداری یا مجوز اجرا نیست.',
        ],
        certified:false,
      },
    }
  },
}
