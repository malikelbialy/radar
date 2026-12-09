# RADAR 📡

أداة شخصية لحساب **malikelbialy** بتفحص ريبوهات GitHub ضد الثغرات الأمنية وتصلّحها وترفع الإصلاح على نفس الريبو.

**الرابط:** https://malikelbialy.github.io/radar/

## بتفحص إيه
- **أسرار مكشوفة:** مفاتيح AWS / Stripe / OpenAI / Groq / GitHub، توكنات بوتات، روابط داتابيز بباسورد، ملفات `.env` و keystore، ومفاتيح متخبية بـ base64 أو متقسمة.
- **ويب:** XSS (innerHTML، روابط `javascript:`)، eval، postMessage، Open Redirect، تخزين التوكن في localStorage.
- **باك إند:** SQL / NoSQL / Command Injection، SSRF، XXE، Path Traversal، Prototype Pollution، Mass Assignment، IDOR، ReDoS، jwt.decode، أبواب خلفية، CORS، Race Conditions.
- **Firebase:** قواعد Firestore / Realtime DB / Storage المفتوحة، تصعيد الصلاحيات (اليوزر يكتب role لنفسه)، قراءة داتا الناس.
- **Android / iOS / Flutter:** تخطي شهادات SSL، WebView، exported components، debuggable، ATS، Keychain، SharedPreferences.
- **المكتبات:** ثغرات معروفة (CVE) في npm و Pub و PyPI و Maven و Packagist و Go عن طريق قاعدة OSV المجانية.

## الإصلاح
الإصلاحات الآمنة بتتعلّم أوتوماتيك، والباقي بتختاره بنفسك بعد ما تشوف الفرق. قبل أي Commit بيتعمل branch احتياطي `radar-backup-…`.

## الخصوصية
- مفيش سيرفر: الصفحة بتكلم `api.github.com` و `api.osv.dev` بس (مقفولة بـ CSP).
- التوكن بيفضل في المتصفح بتاعك (sessionStorage، أو localStorage لو اخترت "افتكرني").
- الأداة بترفض أي توكن مش بتاع `malikelbialy`، ومبتلمسش غير الريبوهات اللي ليك صلاحية كتابة عليها.

ببلاش 100% — GitHub API + OSV + GitHub Pages.
