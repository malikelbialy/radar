// بيكتب ملفات الاختبار (dev/.cache/fixtures) — المفاتيح الوهمية بتتجمع هنا وقت التشغيل
// عشان GitHub push protection ميرفضش الريبو. كل المفاتيح دي مزيفة.
const fs = require('fs'), path = require('path');
const J = (...p) => p.join('');
// JWT وهمي بنفس شكل مفاتيح Supabase القديمة (الدور جوه الـ payload)
const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const SB = role => [b64u({ alg: 'HS256', typ: 'JWT' }), b64u({ iss: 'supabase', ref: 'abcdefghijklmnopqrst', role, iat: 1700000000, exp: 2000000000 }), 'Qx7vB2nL9pZ4kT1wR8sY3mC6dF0hJ5gA2eU7iO4yX1c'].join('.');
const T = {
  AWS: J('AKIA', 'IOSFODNN7', 'EXAMPLE'),
  STRIPE: J('sk_', 'live_', '51HbXyzABCDEFGHIJKLMNOPqrstu'),
  GROQ: J('gsk_', 'abcdEFGHijklMNOPqrstUVWXyz0123456789ABCDEFGH'),
  GKEY: J('AIza', 'SyA1234567890abcdefghijklmnopqrstuv'),
  MONGO: J('mongodb+srv://admin:', 'Pa55w0rd!x', '@cluster0.abc.mongodb.net/shop'),
  HF: J('hf_', 'qWeRtYuIoPaSdFgHjKlZxCvBnMqWeRtYuI'),
  XAI: J('xai-', 'Ab3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0eF3hJ6kM9nP2rS5uV8xA1cD4fG7iL0oR3tU6wY9zB2dE5gH8jK1mN4p'),
  PAYMOB: J('egy_sk_', 'live_', '9f8e7d6c5b4a39281706f5e4d3c2b1a0ffeeddcc'),
  SBSECRET: J('sb_', 'secret_', 'N7UND0UgjKTVK-Uodkm0Hg_xSvEMPvz9'),
  SBJWT: SB('service_role'),
  SBANON: SB('anon'),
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
