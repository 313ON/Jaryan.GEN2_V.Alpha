# جریان | Jaryan.Gen2 0.1.0

Local evaluation release for one trusted Windows workstation. Source directory: `E:\Jaryan\Jaryan SuperAdobe Platform\Jaryan.Gen2`. The sibling directories hold mutable data. Local evaluation does not establish capacity, code compliance, or suitability for construction.

## راه‌اندازی و استفاده

نشانی محلی: `http://127.0.0.1:4317/`. برای آشنایی با جریان کار «ورود به پروژه آزمایشی» را انتخاب کنید. محیط آزمایشی مشترک است و اطلاعات آن باقی می‌ماند. دادهٔ واقعی را در آن ثبت نکنید. برای پروژهٔ خصوصی «ساخت حساب» را انتخاب کنید. نخستین حساب هر سازمان مدیر نخستین پروژه است. برای افزودن همکار، او باید ابتدا در همین سامانه ثبت‌نام کند.

از دارایی شروع کنید، مدل را به نسخهٔ دارایی وصل کنید و محاسبه را اجرا کنید. شناسهٔ مرجع فیزیکی را فقط وقتی وارد کنید که یک مرجع رسمی پروژه دارید؛ مقدار خالی یا متفاوت، یکتایی فیزیکی را ثابت نمی‌کند. نسخه‌های محاسبهٔ V2 واحدهای متر و درصد را صریح می‌گیرند و مانند V1 مقدماتی‌اند. شاهد را به همان نسخهٔ دارایی، مدل یا محاسبه و نسخهٔ یک منبع پیوند دهید. برای دانش، نخست یک منبع با کاربرد «بسته دانش» ثبت کنید؛ اعتماد به گزاره به پیوند نسخهٔ آن بسته و یک شاهد اعتبارسنجی‌شده نیاز دارد. مدیر می‌تواند با ذکر دلیل شاهد را بررسی و تصمیم را تصویب کند. از جزئیات هر نسخه برای مقایسه، مشاهدهٔ منبع و بررسی صحت استفاده کنید. پیوند قدیمی را هنگام بازنگری دوباره انتخاب کنید. دادهٔ نامشخص، برآورد هندسی و بررسی نرم‌افزاری جای تأیید مهندسی را نمی‌گیرند.

## Operations (PowerShell, Node 22.23.2 as tested)

From the repository directory, run `npm.cmd start`; wait for the loopback URL. Use `npm.cmd stop` in another terminal under **the same Windows account**, or Ctrl+C in the original console. Wait for the stopped message before ejecting the SSD. The API and browser share one origin. Check `Invoke-RestMethod http://127.0.0.1:4317/health`. Use the exact IP, not localhost. Startup uses no network.

The delivered workspace is provisioned. Only on first installation: ensure the sibling folders 02_RUNTIME, 03_DATABASES, 04_TESTS, 06_RELEASES and 07_BACKUPS exist on the enrolled volume. Release ZIPs include runtime dependencies; for a source-only checkout run `npm.cmd ci` using the lockfile. Then run `npm.cmd run setup` once. Setup opens/creates local and demo independently and applies migrations. Never run setup to replace a missing working database. Startup refuses missing checkpoints. Updates: first stop and back up, preserve the old package and manifest, then run the new release against the existing checkpoint. Existing migration files are immutable. A checksum mismatch requires the matching release, not editing the database.

## Safety and recovery

1. Stop the service. Run `npm.cmd run backup` for the selected local store, or `npm.cmd run backup -- --demo` for the separate training store. The action requires the writer lock. Record the printed path, generation and checksum. Files in `..\07_BACKUPS` contain private project data and password hashes. Protect access and maintain an authorized independent copy: a sibling folder cannot survive device loss.
2. To recover, preserve all files of the affected store, including pending work. Run `npm.cmd run restore -- <filename.jaryan> recovered1` with a filename from 07_BACKUPS, no path. Restore refuses an existing directory. It checks scope, checksum, schema and constraints, then excludes sessions. For demo, only the name `demo` is valid; preserve the original demo directory separately before restoring into a vacant path. Do not cross scopes.
3. Set `$env:JARYAN_DATA_NAME = 'recovered1'` in that PowerShell session, run `npm.cmd start`, sign in again, confirm the project and verify a historical decision and document. Use this selection for each future startup or backup of the recovered data. Stop before switching. To return to the original, clear the variable in your shell only after confirming that store is intact.
4. If E: is missing, close the application, reconnect the same drive and verify `mountvol.exe E:\ /L` against `c6709007-c26d-4eea-adff-ce4582dd8458`. Do not provision a same-letter substitute. A physically lost volume requires a verified independent backup, new storage qualification and reviewed re-enrollment in src/config.mjs. For a pending write or checksum error, stop, retain both files, recover the last verified backup into a fresh directory and reconcile any work after the backup. The application never auto-promotes a pending write.
5. See `..\02_RUNTIME\service-YYYY-MM-DD.jsonl` and the startup console for errors. A write whose response was interrupted may have committed: reload history before resubmitting. Check the drive, free space, account and existing process before diagnosing a lock error. A second writer is not supported.

## Engineering and release

`npm.cmd test` runs isolated Node domain, HTTP and store tests under 04_TESTS. `npm.cmd run build` validates syntax and dependencies, creates a new ZIP, contents list and SHA-256 manifest under 06_RELEASES. Compare `Get-FileHash` of the ZIP with the manifest using a trusted copy. Extract only to a fresh Jaryan.Gen2 folder retaining the sibling layout. No runtime checkpoints or credentials are packaged.

See docs/architecture.md, docs/security.md, docs/api.md and docs/maturity-acceptance.md. The original delivery ZIP remains preserved in the sibling release directory. Git baseline commit `7ac92299095f2584da78525d1d8650cfa2081f4b` records the delivered source; the repository remains local with no remote. If Git on the host flags the sandbox owner's SID, use a per-invocation exception for this reviewed directory only: `git -c "safe.directory=E:/Jaryan/Jaryan SuperAdobe Platform/Jaryan.Gen2" status --short --branch`. No global trust settings are required.
