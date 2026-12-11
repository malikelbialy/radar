# سجل تحديثات RADAR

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
