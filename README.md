# معرض جلسات التصوير | Group Amaken

موقع ويب متجاوب باللغة العربية (RTL) لعرض نسخ صور جلسات التصوير المرتبطة مباشرة بحساب Google Drive.

## هيكل المشروع
- `index.html`: الصفحة الرئيسية للمعرض.
- `css/style.css`: تنسيقات التصميم المتجاوب والوضع الليلي ونافذة عرض الصور (Lightbox).
- `js/gallery.js`: بيانات جلسات التصوير من Google Drive وخاصية التصفية حسب المكان.

## خطوات النشر على GitHub Pages
1. قم بإنشاء مستودع جديد (Repository) على حسابك في GitHub.
2. ارفع الملفات الموجودة داخل هذا المجلد (`index.html` ومجلد `css` ومجلد `js`) إلى المستودع.
3. انتقل إلى **Settings** > **Pages** داخل المستودع، واختر فرع `main` ثم اضغط **Save**.
4. تأكد أن صلاحيات مشاركة مجلدات الصور على Google Drive مضبوطة على **"أي شخص لديه الرابط" (Anyone with the link)** لكي تظهر الصور للزوار.

## SEO (head tags, structured data, sitemap)

The site is a single-page app: `public/index.html` serves every route. To give each
page its own title, description, canonical URL, Open Graph tags and JSON-LD,
`worker/seo.js` rewrites the head of the page being requested and serves
`/sitemap.xml`. The routes come from `worker/seo-data.js`, generated from the
sessions and places in `public/assets/js/app.js`.

After changing sessions, places or photographers, regenerate the data file and
commit it with the change:

    node scripts/gen-seo-data.mjs

Pages are served for the routes listed in `run_worker_first` in `wrangler.jsonc`;
add any new page pattern there too.

## مستند البوت (دستور بوت الواتساب)

مستند البوت مش مكتوب بإيد. القسم ١ فيه (جدول الحقائق) بيتولّد من بيانات الموقع
نفسها، وباقي الأقسام (القواعد والرد والتحويل) هي اللي مسعد كتبها وبتفضل زي ما هي.

    node scripts/bot-doc.mjs              # يطبع القسم
    node scripts/bot-doc.mjs --json       # عدّاد + بصمة البيانات
    node scripts/bot-doc.mjs --routes     # لينكات كل صفحة منشورة (مكان/جلسة)
    node scripts/bot-doc.mjs --live       # يقارن الريبو بـ /api/places اللايف

المصدر: `public/assets/js/amaken-data.js` (الأماكن والجلسات والأسعار والأسماء
البديلة)، و`PLACE_FACTS` + `PLACE_INTROS` من `app.js` (المواعيد والأوصاف)،
و`PLACE_HOURS_SEED` من `worker/bookings.js` (مواعيد الحجز). نفس قواعد الموقع:
المكان المنشور `published===true` واللي ليه صور، والجلسة الحية اللي ليها صور.
أي مكان أو جلسة مخفية ما بتتكتبش.

بعد كل نشر: شغّل المولّد وحدّث بيه القسم ١ في المستند
(https://docs.google.com/document/d/14hQ2WpTBaC9EwgnEuLTdDtCR3x_qVNiiy9zQQTk80AQ/edit).
علامة إن القسم محدّث: سطر «بصمة البيانات» جوه القسم لازم يساوي
`node scripts/bot-doc.mjs --json | jq -r .fingerprint`.
