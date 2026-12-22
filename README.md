# RADAR 📡

أداة شخصية لحساب **malikelbialy**: بتفحص أي ريبو ليك على GitHub ضد الثغرات الأمنية، وبتصلّحها، وبترفع الإصلاح على نفس الريبو.

**افتحها من هنا:** https://malikelbialy.github.io/radar/

## بتمسك إيه
- **أسرار مكشوفة:** مفاتيح AWS و Stripe و Paymob و OpenAI و Groq و xAI و Hugging Face و GitHub، ومفاتيح Supabase السرية (service_role و sb_secret_)، وتوكنات البوتات، وروابط الداتابيز اللي فيها باسورد، وملفات `.env` و keystore، والمفاتيح المتخبية بـ base64 أو المتقسمة، والأسرار اللي ليها قيمة احتياطية في الكود.
- **ويب:** XSS (innerHTML، روابط `javascript:`)، و eval، و postMessage، وفحص origin ممكن يتخدع، و Open Redirect، والتوكنات اللي متخزنة في localStorage.
- **باك إند:** SQL و NoSQL و Command Injection (حتى لو الاستعلام متقسم على كذا سطر)، و SSRF، و XXE، و Path Traversal، و Prototype Pollution، و Mass Assignment، و IDOR، و ReDoS، واستخدام jwt.decode مكان verify، والأبواب الخلفية، ومقارنة المفاتيح بـ ==، و CORS، و Race Conditions.
- **Firebase:** القواعد المفتوحة، واليوزر اللي يقدر يكتب `role: "admin"` لنفسه، وقراءة داتا الناس التانية، والرفع على Storage من غير حد للحجم، و Cloud Functions (onCall) اللي مش بتتأكد مين بينادي.
- **Supabase:** جداول من غير Row Level Security (حتى لو RLS متفعّل في migration تانية بيتحسب صح)، و policies شرطها "أي حد مسجّل" بدل صاحب الصف، ومفتاح service_role جوه تطبيق Flutter أو متغير `VITE_` / `NEXT_PUBLIC_`.
- **Android و iOS و Flutter:** تخطي شهادات SSL (حتى لو بشرط)، و WebView اللي بيفتح روابط deep link، والمكوّنات اللي عليها exported، و Intent Redirection، و debuggable، و ATS، و Keychain، و SharedPreferences.
- **تطبيقات الـ AI:** مفاتيح OpenAI / Groq / Gemini اللي بتروح للمتصفح أو جوه التطبيق (`dangerouslyAllowBrowser` و `VITE_` و `NEXT_PUBLIC_` و dart-define)، ورد الموديل اللي بيوصل لـ SQL أو أوامر أو eval (Prompt Injection)، وأدوات MCP ووكلاء AI SDK / LangChain / Agents اللي بتنفذ أوامر أو بتفتح ملفات بباراميترات من الموديل.
- **أدوات المطوّر:** Hooks في Claude Code / Cursor و Tasks في VS Code و install scripts بتشغّل حاجة لوحدها أول ما الريبو يتفتح (زي ديدان npm).
- **GitHub Actions:** نصوص issues و PRs و artifacts و outputs جوه أوامر run، و pull_request_target.
- **المكتبات:** الثغرات المعروفة (CVE) في npm و Pub و PyPI و Maven و Packagist و Go، من قاعدة OSV المجانية اللي بتتحدّث لحظيًا.

## المراجعة العميقة
زرار **مراجعة عميقة** في التقرير بيدوّر على ثغرات المنطق: يوزر بيوصل لداتا غيره، عملية إدارية من غير صلاحية، تلاعب في سعر أو رصيد، وطلبين في نفس اللحظة.

- المنهج متلخّص من أدلة [Strix](https://github.com/usestrix/strix) (رخصة Apache 2.0، نسختها في `third_party/strix/LICENSE`) وشغال جوه الصفحة على Groq المجاني. ده مش برنامج Strix نفسه: مبيشغّلش الموقع ولا بينفّذ هجوم حقيقي، بيقرا الكود بس.
- كل نتيجة لازم معاها سطر موجود فعلًا في الكود، وبعدها مراجعة تانية بتحاول تكدّبها. اللي متأكدش بيظهر "محتاجة عينك" ومبيأثرش على الدرجة.
- الطلبات ماشية على قد 8,000 توكن في الدقيقة، فكل جزء بياخد دقيقة أو اتنين.

## الإصلاح
1. **إصلاحات ثابتة (من غير AI):** حوالي 75% من الثغرات ليها إصلاح جاهز. منها: نقل المفاتيح لمتغيرات بيئة، وتحويل SQL لـ Prepared Statements، وتحويل exec لـ execFile، وفحص للروابط ضد SSRF، و CORS بقايمة دومينات مسموحة، و jwt.verify، وتأمين قواعد Firebase، ورفع نسخ المكتبات… والإصلاحات المعلّم عليها "آمن" بتبقى متحددة لوحدها.
2. **Groq (اختياري):** الثغرات اللي مالهاش إصلاح ثابت، Groq يقترحلها إصلاح بمفتاحك المجاني. في الإصلاح بيتبعت 60 سطر حوالين الثغرة بس، وأي إصلاح بيبانلك قبل الرفع.
3. قبل أي Commit بيتعمل branch احتياطي اسمه `radar-backup-…`، فتقدر ترجع في ثانية.

## الخصوصية
- مفيش سيرفر. الصفحة بتكلم `api.github.com` و `api.osv.dev`، و `api.groq.com` لو فعّلته، وبس (ودي متقفلة بـ CSP).
- المراجعة العميقة بتبعت ملفات كاملة لـ Groq، بعد ما بتغطي المفاتيح اللي RADAR بيعرف شكلها، وبتوريك أسامي الملفات قبل ما تبدأ.
- التوكن بيفضل في متصفحك، ومبيشتغلش غير لحساب `malikelbialy` ومع الريبوهات اللي ليك صلاحية كتابة عليها.

## بيتطور لوحده
فيه مهمة مجدولة كل أسبوع:
- تدوّر على أنواع ثغرات جديدة.
- تزوّد ثغرات أصعب في المعمل `radar-lab`.
- تضيف قواعد وإصلاحات تمسكها.
- ومتعملش Push إلا لو كل الاختبارات نجحت. التغييرات بتتسجل في [CHANGELOG.md](CHANGELOG.md).

## للتطوير
```bash
# بعد أي تعديل في src/
python3 build.py
# كل الاختبارات: الملفات التجريبية + المعمل + الاختبار الأعمى + الإنذارات الكاذبة + البيلد
node dev/test.js --lab ../radar-lab
# اختبار الواجهة في متصفح حقيقي (محتاج playwright)
python3 dev/ui.py ../radar-lab
```
