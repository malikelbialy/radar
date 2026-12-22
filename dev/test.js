#!/usr/bin/env node
// اختبارات RADAR كلها في أمر واحد:  node dev/test.js [--lab ../radar-lab] [--verbose]
// بيفشل (exit 1) لو: قاعدة بطّلت تمسك حاجة كانت بتمسكها، إصلاح كسر الكود، أو إنذارات كاذبة زادت.
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const K = require('../src/engine.js');
const argv = process.argv.slice(2), verbose = argv.includes('--verbose');
const labDir = argv.includes('--lab') ? path.resolve(argv[argv.indexOf('--lab') + 1]) : null;
const CACHE = path.join(__dirname, '.cache');
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✅ ' : '  ❌ ') + msg); if (!cond) failures++; };
const walk = (root, d = root) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === '.git' || e.name === 'node_modules' ? [] : e.isDirectory() ? walk(root, path.join(d, e.name)) : [path.relative(root, path.join(d, e.name)).split(path.sep).join('/')]);

function scanDir(root) {
  const files = walk(root);
  const texts = new Map(files.filter(f => K.shouldFetch(f, fs.statSync(path.join(root, f)).size)).map(f => [f, fs.readFileSync(path.join(root, f), 'utf8')]));
  const findings = [...K.scanPaths(files)];
  for (const [f, t] of texts) findings.push(...K.scanFile(f, t));
  return { files, texts, findings: K.crossCheck(findings, texts) };
}

// بيطبّق كل الإصلاحات ويتأكد إن الكود لسه بيتعمله parse، وإن الثغرات اللي اتصلحت مبتظهرش تاني
function fixCheck(name, root) {
  const { files, texts, findings } = scanDir(root);
  const withFix = findings.filter(f => f.fix);
  const { changes, skipped } = K.applyFixes(texts, withFix.map(f => f.fix.del ? { file: f.file, del: true } : { file: f.file, ...f.fix }));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'radar-'));
  for (const f of files) { const d = path.join(out, f); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(path.join(root, f), d); }
  let bad = 0;
  for (const [f, t] of changes) {
    const d = path.join(out, f);
    if (t === null) { fs.rmSync(d, { force: true }); continue; }
    fs.mkdirSync(path.dirname(d), { recursive: true }); fs.writeFileSync(d, t);
    let r = null;
    if (/\.c?js$/.test(f)) r = cp.spawnSync('node', ['--check', d], { encoding: 'utf8' });
    else if (/\.py$/.test(f)) r = cp.spawnSync('python3', ['-m', 'py_compile', d], { encoding: 'utf8' });
    else if (/\.json$/.test(f)) { try { JSON.parse(t); } catch (e) { r = { status: 1, stderr: e.message }; } }
    else if (/\.ya?ml$/.test(f)) r = cp.spawnSync('python3', ['-c', 'import sys\ntry:\n  import yaml\nexcept ImportError:\n  sys.exit(0)\nyaml.safe_load(open(sys.argv[1]))', d], { encoding: 'utf8' });
    if (r && r.status) { bad++; console.log(`     كسر: ${f}: ${(r.stderr || '').split('\n').slice(0, 3).join(' | ')}`); }
  }
  const after = scanDir(out).findings;
  const fixedKeys = new Set(withFix.map(f => f.rule + '|' + f.file));
  const back = after.filter(f => fixedKeys.has(f.rule + '|' + f.file) && withFix.filter(x => x.rule === f.rule && x.file === f.file).length >= findings.filter(x => x.rule === f.rule && x.file === f.file).length);
  fs.rmSync(out, { recursive: true, force: true });
  const pct = findings.length ? Math.round(withFix.length / findings.length * 100) : 100;
  ok(bad === 0, `${name}: الإصلاحات مكسرتش الكود (${changes.size} ملف اتعدّل، ${withFix.length}/${findings.length} ثغرة ليها إصلاح تلقائي = ${pct}%)`);
  ok(back.length === 0, `${name}: مفيش ثغرة اتصلحت ورجعت تظهر تاني${back.length ? ' — ' + back.map(f => f.rule + '@' + f.file + ':' + f.line).join(', ') : ''}`);
  if (skipped.length && verbose) console.log(`     ${skipped.length} إصلاح اتساب بسبب تداخل`);
  return { findings, withFix };
}

function fetchRaw(rel) {
  const dest = path.join(CACHE, 'corpus', rel);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return fs.readFileSync(dest, 'utf8');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const r = cp.spawnSync('curl', ['-sfL', '-m', '20', '-o', dest, 'https://raw.githubusercontent.com/' + rel]);
  return r.status === 0 ? fs.readFileSync(dest, 'utf8') : null;
}

console.log('\n1) ملفات الاختبار (fixtures)');
const fx = require('./make-fixtures.js');
const fxScan = fixCheck('fixtures', fx);
const MUST = ['aws-key', 'stripe-live', 'ai-key', 'db-url', 'jwt-secret', 'env-file', 'sql-injection', 'cmd-injection', 'eval', 'inner-html', 'fs-open-write', 'fs-test-mode', 'rtdb-open',
  'android-debuggable', 'ssl-proceed', 'trust-all', 'webview-file', 'ats-off', 'dart-bad-cert', 'php-eval', 'php-xss', 'unsafe-deserialize', 'tls-off', 'cors-creds', 'nosql-injection', 'path-traversal',
  'gha-injection', 'ai-key-client', 'llm-output-sink', 'gha-untrusted-output', 'intent-redirect', 'agent-autorun', 'mcp-tool-sink', 'fn-no-auth',
  'supabase-no-rls', 'supabase-open-policy', 'supabase-key-client', 'supabase-secret', 'ai-tool-sink'];
const fxRules = new Set(fxScan.findings.map(f => f.rule));
const missing = MUST.filter(r => !fxRules.has(r));
ok(!missing.length, `fixtures: كل القواعد الأساسية لسه بتمسك (${MUST.length - missing.length}/${MUST.length})${missing.length ? ' — ناقص: ' + missing.join(', ') : ''}`);

if (labDir) {
  console.log('\n2) المعمل (radar-lab)');
  const key = JSON.parse(fs.readFileSync(path.join(__dirname, 'lab-key.json'), 'utf8'));
  const { findings, texts } = scanDir(labDir);
  const miss = key.filter(([id, file]) => id === 'dep' ? !K.parseDeps(texts).length : id === 'race' ? !findings.some(f => f.file === file && f.rule === 'race-check') : !findings.some(f => f.file === file && f.rule === id));
  ok(!miss.length, `المعمل: ${key.length - miss.length}/${key.length} ثغرة مستخبية اتمسكت${miss.length ? ' — فاتت: ' + miss.map(m => m[0] + '@' + m[1]).join(', ') : ''}`);
  if (verbose) for (const [id, file, d] of key) console.log('     ', miss.some(m => m[0] === id && m[1] === file) ? '❌' : '✅', id, '—', d);
  fixCheck('المعمل', labDir);
}

console.log('\n3) مشاريع معروفة إنها فيها ثغرات (اختبار أعمى)');
const corpus = JSON.parse(fs.readFileSync(path.join(__dirname, 'corpus.json'), 'utf8'));
const vdir = path.join(CACHE, 'corpus');
let vHit = 0, vAll = 0, offline = 0;
for (const [rel, rules] of Object.entries(corpus.vulnerable)) {
  const t = fetchRaw(rel);
  if (t == null) { offline++; continue; }
  const got = new Set(K.scanFile(rel, t).map(f => f.rule));
  for (const r of rules) { vAll++; if (got.has(r)) vHit++; else console.log(`     فاتت: ${r} في ${rel}`); }
}
if (vAll) ok(vHit === vAll, `الاختبار الأعمى: ${vHit}/${vAll}`); else console.log('  ⚠️ مفيش نت — الاختبار الأعمى اتساب');

console.log('\n4) إنذارات كاذبة على مشاريع نضيفة ومشهورة');
let lines = 0, fps = [];
for (const rel of corpus.clean) {
  const t = fetchRaw(rel);
  if (t == null) { offline++; continue; }
  lines += t.split('\n').length;
  fps.push(...K.scanFile(rel.replace(/^([^/]+\/){3}/, ''), t).map(f => ({ ...f, rel })));
}
const serious = fps.filter(f => f.sev === 'critical' || f.sev === 'high');
ok(!serious.length, `مفيش إنذار كاذب حرج أو عالي في ${lines} سطر${serious.length ? ' — ' + serious.map(f => f.rule + '@' + f.rel + ':' + f.line).join(', ') : ''}`);
ok(fps.length <= 3, `إجمالي الإنذارات على الكود النضيف ${fps.length} (المسموح 3)${verbose ? ' — ' + fps.map(f => f.rule).join(', ') : ''}`);
if (vdir && !fs.existsSync(vdir)) console.log('  ⚠️ الكاش فاضي');

console.log('\n5) المراجعة العميقة (منهج Strix)');
{
  const D = require('../src/strix.js');
  const code = `const router = require('express').Router();
const STRIPE = 'sk_live_FAKEFAKEFAKEFAKE1234';
router.get('/:id/export', requireUser, async (req, res) => {
  const order = await Orders.findById(req.params.id);
  res.json(order);
});
router.post('/refund', requireUser, async (req, res) => {
  await wallet.add(req.user.id, req.body.amount);
  res.json({ ok: true });
});
module.exports = router;`;
  const texts = new Map([['server/routes/orders.js', code], ['server/app.js', "app.use('/orders', requireLogin, require('./routes/orders'));"], ['README.md', 'admin price']]);
  const p = D.plan(texts), pack = p.packs[0], msgs = D.huntMessages(pack);
  const sent = msgs.map(m => m.content).join('\n');
  ok(p.files.includes('server/routes/orders.js') && !p.files.includes('README.md'), 'بيختار ملفات المنطق ويسيب الباقي');
  ok(!sent.includes('FAKEFAKE') && sent.includes('4 |   const order'), 'المفاتيح بتتغطى قبل الإرسال وأرقام السطور سليمة');
  const item = (o) => ({ type: 'business', file: 'server/routes/orders.js', line: 7, evidence: 'await wallet.add(req.user.id, req.body.amount);', severity: 'critical', why_ar: 'أي يوزر يزود رصيده', attack_ar: 'يبعت amount كبير', fix_ar: 'احسب المبلغ من الطلب', ...o });
  const known = [{ rule: 'idor', file: 'server/routes/orders.js', line: 4 }];
  const found = D.parseHunt({ findings: [item({}), item({ evidence: 'db.dropEverything(req.body)' }), item({ type: 'idor', line: 4, evidence: 'const order = await Orders.findById(req.params.id);' }), item({ file: 'nope.js' }), item({ severity: 'huge' })] }, pack, texts, known);
  ok(found.length === 1 && found[0].line === 8, 'بيرفض الدليل المخترع والمكرر، ويصحح رقم السطر من الدليل');
  ok(D.parseHunt(null, pack, texts, []).length === 0 && D.parseHunt({ findings: 'x' }, pack, texts, []).length === 0, 'رد الموديل البايظ مبيوقعش حاجة');
  const clone = () => JSON.parse(JSON.stringify(found));
  ok(D.applyVerdicts({ verdicts: [{ n: 1, verdict: 'ruled_out', control: 'if (!isOwner) return;' }] }, pack, clone()).length === 1, 'الاستبعاد من غير سطر حماية حقيقي مبيتقبلش');
  ok(D.applyVerdicts({ verdicts: [{ n: 1, verdict: 'ruled_out', control: "router.post('/refund', requireUser," }] }, pack, clone()).length === 0, 'الاستبعاد بسطر موجود فعلًا بيتقبل');
  const v = D.applyVerdicts({ verdicts: [{ n: 1, verdict: 'confirmed', severity: 'high' }] }, pack, clone())[0];
  ok(v.sx.verdict === 'confirmed' && v.sev === 'high', 'المراجعة التانية بتأكد وبتنزّل الخطورة');
  let clock = 0; const pace = D.pacer(8000, () => clock);
  pace.spend(7000); clock = 10000;
  ok(pace.wait(500) === 0 && pace.wait(3000) === 50500 && (clock = 61000, pace.wait(7000)) === 0, 'مبيعديش 8000 توكن في الدقيقة');
  const big = new Map([['api/big.js', Array.from({ length: 6000 }, (_, i) => i % 40 ? `  total += price * qty${i}; // order` : '').join('\n')], ...texts]);
  const bp = D.plan(big, { maxRequests: 6 });
  ok(bp.packs.length <= 6 && bp.files.length >= 2 && bp.full < bp.total && bp.packs.every(k => D.estimate(D.huntMessages(k)) + 3600 <= 8000), 'الملف الكبير بيتقسم على قد الحد ومبياكلش كل الطلبات');
}

console.log('\n6) البيلد');
const b = cp.spawnSync('python3', [path.join(__dirname, '..', 'build.py')], { encoding: 'utf8' });
const html = b.status === 0 ? fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8') : '';
let parse = true;
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) { try { new Function(m[1]); } catch (e) { parse = false; console.log('     ', e.message); } }
ok(b.status === 0 && parse && html.length > 0, `index.html اتبنى والسكريبتات سليمة (${Math.round(html.length / 1024)} KB، ${K.RULES.length + K.FILE_RULES.length} قاعدة، نسخة ${K.VERSION})`);

console.log(failures ? `\n❌ ${failures} اختبار فشل — متعملش push` : '\n✅ كله تمام');
process.exitCode = failures ? 1 : 0;
