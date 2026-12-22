# سجل تحديثات RADAR

## 2026.12.22
- **مراجعة عميقة للمنطق والصلاحيات** بمنهج [Strix](https://github.com/usestrix/strix): 13 دليل مراجعة، ومراجعة تانية بتحاول تكدّب كل نتيجة، ورفض أي نتيجة دليلها مش موجود في الكود. شغالة على Groq المجاني في حدود 8,000 توكن في الدقيقة، والمفاتيح بتتغطى قبل الإرسال.
- شيلنا `llama-3.3-70b-versatile` و `llama-3.1-8b-instant` لأن Groq وقفهم في 16 أغسطس 2026، واللي كان مختارهم بيتحوّل للبديل لوحده. وضفنا `qwen/qwen3.8-27b`.
- رسالة حد Groq بقت بتفرّق بين حد الدقيقة وحد اليوم.
- رسايل Groq من فحص قديم مبقتش تظهر على ثغرات فحص جديد.

## 2026.12.19
- **Supabase من غير RLS** (`supabase-no-rls`): أي `create table` في schema public ومفيش `enable row level security` ليه — RADAR بيدوّر في كل الـ migrations مش الملف بس، وبيفرّق بين أسماء الجداول المتشابهة. مع إصلاح تلقائي بيضيف سطر تفعيل RLS في نفس الـ migration.
- **Policies مفتوحة في Supabase** (`supabase-open-policy`): update / delete / all شرطها `true` أو `auth.uid() is not null` أو `auth.role() = 'authenticated'` — يعني أي يوزر مسجّل يعدّل صفوف غيره. الإصلاح بيربط الشرط بعمود صاحب الصف لو مكتوب في `with check` أو في policy تانية.
- **مفتاح service_role بتاع Supabase في التطبيق** (`supabase-key-client` و `supabase-secret`): dart-define و BuildConfig و `VITE_` / `NEXT_PUBLIC_`، ومفاتيح `sb_secret_` الجديدة، و JWT القديم لما الدور جواه `service_role` (الـ anon key مبيتمسكش).
- **أدوات وكلاء الـ AI** (`ai-tool-sink`): Vercel AI SDK و LangChain و OpenAI Agents و PydanticAI — باراميتر بيكتبه الموديل بيوصل لـ `readFile` أو `exec` حتى لو عن طريق دالة مساعدة، مع إصلاح بيتأكد إن الملف جوه الفولدر المسموح.
- **أوامر بتشتغل لوحدها أول ما الريبو يتفتح** (`agent-autorun`): Hooks في `.claude/settings.json` و Cursor، و Tasks بـ `runOn: folderOpen` في VS Code، و install scripts بتشغّل سكريبت مستخبي — زي ديدان npm بتاعة 2026.
- **أدوات MCP** (`mcp-tool-sink`) بتنفذ أوامر أو بتفتح ملفات بمدخلات الموديل، و **Cloud Functions (onCall)** (`fn-no-auth`) بتكتب في الداتا من غير ما تتأكد مين بينادي — مع إصلاح تلقائي للاتنين.
- مفاتيح جديدة: xAI و Hugging Face و Replicate و Perplexity و Cerebras و Tavily، و Paymob / Moyasar / Tap (live).
- SQL Injection في Python بقى بيمسك f-string فيه دالة زي `{str(user_id)}` (كان فايت في Damn Vulnerable LLM Agent).
- المعمل زاد 4 ثغرات صعبة: جدول صرف فلوس البائعين من غير RLS وجنبه جدول اسمه شبهه عليه RLS، و policy تعديل الإعلانات بـ `auth.role()`، ومفتاح service_role جوه تطبيق Flutter لرفع الصور، ووكيل دعم بـ AI SDK أداة الإيصالات فيه بتقرا `../../.env`.
- النتايج: المعمل 40/40، والاختبار الأعمى 21/21، والإنذارات الكاذبة 2 (منخفضة) في حوالي 29,100 سطر (زودنا schema بتاع Supabase وأدوات LangChain و OpenAI Agents).

## 2026.12.11
- **مفتاح AI في المتصفح أو جوه التطبيق** (`ai-key-client`): `dangerouslyAllowBrowser` في OpenAI / Anthropic / Groq SDK، ومتغيرات `VITE_` / `NEXT_PUBLIC_` / `EXPO_PUBLIC_` لمفاتيح AI، و `String.fromEnvironment` و `flutter_dotenv` و `BuildConfig` في Flutter و Android — كلها بتحط المفتاح في الـ bundle أو الـ APK.
- **رد الـ AI بيتنفذ مباشرة** (`llm-output-sink`): RADAR بقى بيتابع رد الموديل (`choices[0]` و `content[0].text` و `response.text()` …) من متغير للتاني، ولو وصل لـ SQL أو `exec` / `subprocess` أو `eval` أو `innerHTML` أو `fetch` بيقول — يعني Prompt Injection بيبقى SQL Injection أو تنفيذ أوامر. شغال على JS/TS و Python.
- **GitHub Actions: artifact أو output جاي من PR جوه run** (`gha-untrusted-output`): `workflow_run` و `steps.*.outputs` و `github.head_ref`. وكمان سطور زي `--body` مبقتش بتتحسب تعليق غلط.
- **إصلاح تلقائي لحقن GitHub Actions**: أي `${{ }}` مش موثوق في run أو github-script بيتنقل لـ `env:` ويتقري كـ `"$TITLE"` (والإصلاح ده بقى شغال لقاعدة `gha-injection` القديمة كمان).
- **Intent Redirection في Android** (`intent-redirect`): Intent متاخد من `getParcelableExtra` / `getParcelable` / `parseUri` وبيتفتح بـ `startActivity` من غير فحص، مع إصلاح تلقائي (Kotlin و Java) بيتأكد إنه رايح لتطبيقك ويشيل صلاحيات الـ URI.
- `generic-secret` بطّل يمسك قيم عرض زي `[REDACTED]` وأسماء فيها `PLACEHOLDER`.
- المعمل زاد 4 ثغرات صعبة (مساعد تسوق بـ Groq في المتصفح، بحث ذكي الموديل بيكتب فيه SQL، workflow معاينة بيحقن عنوان PR، شاشة إشعارات بتفتح أي Intent)، والإصلاحات بقت تتراجع بـ YAML parser كمان.
- النتايج: المعمل 32/32، والاختبار الأعمى 18/18 (زودنا OVAA)، والإنذارات الكاذبة 2 (منخفضة) في حوالي 17,600 سطر (زودنا SDK بتاع OpenAI و Anthropic و workflows بتاعة actions/checkout).

## 2026.12.10
- أول نسخة: فحص الويب و Android و iOS و Flutter و Firebase والباك إند والأسرار المكشوفة، وفحص المكتبات من OSV.
- طبقة الثغرات المستخبية، واتبنت بعد ما المعمل `radar-lab` كشف إن النسخة الأولى مسكت 3 بس من 28: مفاتيح base64 متقسمة، و SQL على كذا سطر، وأبواب خلفية، و `==` مع `undefined`، وتصعيد صلاحيات في Firestore، و SSRF، و XXE، و ReDoS، و Prototype Pollution، و IDOR، و Race Condition.
- إصلاحات ثابتة لحوالي 75% من الثغرات، ومن غير ما الكود يتكسر (اتأكدنا بـ node --check و py_compile بعد كل إصلاح).
- إصلاح اختياري بـ Groq بمفتاح المستخدم المجاني.
- النتايج: المعمل 28/28، والاختبار الأعمى على مشاريع معروفة إن فيها ثغرات 17/17، والإنذارات الكاذبة 2 (منخفضة) في حوالي 9,000 سطر من مشاريع مشهورة.
