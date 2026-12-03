---
name: WhatsApp pairing continuity
description: User requirement to preserve the service phone pairing across app updates and to distinguish reconnecting from unlinking.
---

«اعزل الواتس اب ولا تخليه يتأثر بأي تحديث أرفعه»: تحديث التطبيق أو إعادة تشغيله ليس إذنًا بحذف بيانات ربط رقم الخدمة.

**Why:** كرر المستخدم أن جلسة واتساب تضيع بعد رفع تحديثات، وطلب إصلاح غياب رمز QR وأخطاء الربط بدل مطالبته بربط الهاتف في كل تحديث.

**How to apply:** ميّز الإيقاف المؤقت والاستعادة عن فك الربط المتعمّد المؤكد. لا تعرض إعادة الاتصال وكأنها حذف وإعادة إنشاء للجلسة، ولا تعد باسترجاع بيانات أتلفها نشر سابق. الحفظ الدائم يمنع ضياع بيانات الربط، لكنه ليس وعدًا بعدم انقطاع النقل لحظيًا عند إعادة تشغيل الخادم أو بعد إلغاء الجهاز من الهاتف.

Do not use Baileys' `creds.registered` alone to decide whether a session is paired or a timeout should trigger reconnect.

**Why:** In the installed Baileys QR-login flow, successful pairing populates `creds.me` while `registered` may remain false. Relying on the flag used by link-code login silently skips restoring valid QR sessions.

**How to apply:** Recognize QR identity as well as link-code registration, and reconcile older metadata against the saved encrypted credentials without replacing them. Regression fixtures must include QR-shaped credentials with `me` populated and `registered: false`.

لا تنشئ نسخًا من المشروع أو الجلسة كل دقيقة بناءً على عبارة «كلون لنفسه» وحدها.

**Why:** المستخدم كرر العبارة دون تحديد المحتوى أو الوجهة؛ قد تتضمن النسخ بيانات طلاب أو مفاتيح وصول حساسة.

**How to apply:** اطلب تحديد نطاق النسخة ووجهتها ومدة الاحتفاظ قبل إضافة نسخ دوري، ولا ترفع بيانات جلسة واتساب إلى Git.
