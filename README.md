# Amaken-eg

موقع عربي لاكتشاف أماكن التصوير وجلسات المصور إبراهيم مطر.

## الصفحات
- الصفحة الرئيسية.
- صفحة المصور: `/photographers/ibrahim-matar/`.
- صفحات الجلسات: `/sessions/<id>/`.
- الحجز عبر WhatsApp على الرقم `+201069216204`.

## الصور
ضع صورة الغلاف لكل جلسة في `public/images/sessions/<session-id>/cover.webp`.
المعرّفات: `mosheer`, `rehana`, `laura`, `panorama`, `plaza`, `qasr`, `villa`, `madinaty`, `maadi`, `wazir`.

## النشر
المشروع يستخدم Cloudflare Workers Static Assets. بعد ربط حساب Cloudflare يمكن النشر باستخدام `npx wrangler deploy`.

ملاحظة: الصور الأصلية غير مرفقة في النسخة الحالية، وبعض عناوين الأماكن تحتاج إلى تأكيد.