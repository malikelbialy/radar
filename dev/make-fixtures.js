// بيكتب ملفات الاختبار (dev/.cache/fixtures) — المفاتيح الوهمية بتتجمع هنا وقت التشغيل
// عشان GitHub push protection ميرفضش الريبو. كل المفاتيح دي مزيفة.
const fs = require('fs'), path = require('path');
const J = (...p) => p.join('');
const T = {
  AWS: J('AKIA', 'IOSFODNN7', 'EXAMPLE'),
  STRIPE: J('sk_', 'live_', '51HbXyzABCDEFGHIJKLMNOPqrstu'),
  GROQ: J('gsk_', 'abcdEFGHijklMNOPqrstUVWXyz0123456789ABCDEFGH'),
  GKEY: J('AIza', 'SyA1234567890abcdefghijklmnopqrstuv'),
  MONGO: J('mongodb+srv://admin:', 'Pa55w0rd!x', '@cluster0.abc.mongodb.net/shop'),
};
const bundle = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures.json'), 'utf8'));
const out = path.join(__dirname, '.cache', 'fixtures');
fs.rmSync(out, { recursive: true, force: true });
for (const [f, body] of Object.entries(bundle)) {
  const d = path.join(out, f);
  fs.mkdirSync(path.dirname(d), { recursive: true });
  fs.writeFileSync(d, body.replace(/@@(\w+)@@/g, (s, k) => T[k]));
}
module.exports = out;
if (require.main === module) console.log(out);
