# خروجی PDF گزارش

گزارش ذخیره‌شده را از نسخهٔ مورد نظر صادر کنید. تاریخ شمسی از زمان UTC همان بازنگری به دست می‌آید و زمان اصلی ISO نیز روی سند درج می‌شود. گزارش برای بررسی است و تأیید فنی محسوب نمی‌شود. شناسه، شمارهٔ نسخه، وضعیت در زمان ثبت، فرض‌ها، ارجاع‌ها و اثر انگشت‌ها از گزارش بازسازی‌شده می‌آیند. این فایل یک نمایش از همان گزارش است؛ نسخهٔ متنی مبنای مقایسهٔ محتواست.

## Local runtime

The service passes only selected fields of the verified report revision to the local Python renderer over stdin. It receives a PDF buffer on stdout. No report files, web requests, package installations or credentials are needed. The renderer uses the installed PDF skill's fa_pdf helper and Vazirmatn fonts. Defaults:

- JARYAN_PDF_PYTHON: %LOCALAPPDATA%/Programs/GapGPT/resources/gap-runtime/python/python.exe
- JARYAN_PDF_SKILL: %USERPROFILE%/.gapcode/plugins/cache/gapgpt/pdf/26.1206.10004/skills/pdf

Set either environment variable to an absolute path before launching the service if the bundled runtime or plugin location changes. The Python runtime must include ReportLab, arabic_reshaper and python-bidi. The skill folder must contain scripts/fa_pdf.py and assets/fonts/Vazirmatn-Regular.ttf and Vazirmatn-Bold.ttf. A release ZIP includes the adapter and report.py but does not redistribute this optional runtime.

At most two exports execute simultaneously. A busy worker pool returns HTTP 503 pdf_busy. Missing dependencies, a timeout (20 seconds), malformed output or an oversized PDF (16 MiB) return HTTP 503 pdf_unavailable. Use the text export if the renderer is unavailable. Use fewer sections if the input exceeds the adapter's 1,500,000-byte limit.

The document uses A4 paper, Persian text shaping, local numerals for Persian prose, Latin identifiers, and a repeated draft footer. Formula symbols missing from Vazirmatn use text equivalents (pi, sum, delta, _o, _i); unsupported glyphs are shown as Unicode code points. Refer to the original text for exact notation. The printed hash identifies the registered text content, not the generated PDF bytes.

Visual acceptance on this workstation: generated a synthetic two-page meeting report with dome quantities, a borehole, a calculation, long input tokens, IDs and hashes. Both pages were rendered at 144 dpi via pypdfium2 and inspected after correcting unit direction and page breaks. A deliberately unavailable converter returned the expected 503.
