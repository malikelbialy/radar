{
  'use strict';
  const K = Kashef, D = DeepReview;
  const ruleById = id => D.ruleById(id) || K.ruleById(id);
  const CATS = { ...K.CATS, logic: 'منطق وصلاحيات' };
  const OWNER = 'malikelbialy';            // RADAR شغال للحساب ده بس
  const API = 'https://api.github.com';
  const OSV = 'https://api.osv.dev/v1';
  const MAX_FILES = 2500;
  const SEV_C = { critical: 'var(--red)', high: 'var(--high)', medium: 'var(--med)', low: 'var(--low)' };
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return sessionStorage.getItem(k) || localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v, keep) { try { (keep ? localStorage : sessionStorage).setItem(k, v); } catch (e) {} },
    del(k) { try { sessionStorage.removeItem(k); localStorage.removeItem(k); } catch (e) {} } };

  let token = null, me = null, S = null; // S = حالة الفحص الحالي
  const sevOn = { critical: true, high: true, medium: true, low: true };

  /* ---------- GitHub ---------- */
  class GhError extends Error { constructor(msg, status) { super(msg); this.status = status; } }
  async function gh(path, opt = {}) {
    let res;
    try {
      res = await fetch(API + path, { ...opt, headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', Authorization: 'Bearer ' + token, ...(opt.body ? { 'Content-Type': 'application/json' } : {}), ...(opt.headers || {}) } });
    } catch (e) { throw new GhError('مفيش اتصال بـ GitHub — اتأكد من النت وجرّب تاني.', 0); }
    if (res.ok) return opt.raw ? res : res.status === 204 ? null : res.json();
    let body = {}; try { body = await res.json(); } catch (e) {}
    const m = body.message || '';
    if (res.status === 401) throw new GhError('التوكن مش شغال أو انتهى — اعمل توكن جديد.', 401);
    if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') {
      const t = new Date(+res.headers.get('x-ratelimit-reset') * 1000);
      throw new GhError('وصلت للحد المسموح من طلبات GitHub. جرّب تاني الساعة ' + t.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' }) + '.', 403);
    }
    if (res.status === 403 || (res.status === 404 && opt.method && opt.method !== 'GET')) throw new GhError('التوكن معندوش صلاحية الكتابة على الريبو ده. فعّل Contents: Read and write في التوكن.' + (m ? ' (' + m + ')' : ''), 403);
    if (res.status === 404) throw new GhError('الريبو ده مش موجود أو التوكن مش شايفه.', 404);
    if (res.status === 409) throw new GhError('الريبو فاضي — مفيش كود نفحصه.', 409);
    if (res.status === 422 && /fast forward/i.test(m)) throw new GhError('حد رفع تعديلات على الـ branch بعد الفحص. افحص تاني الأول عشان منمسحش شغله.', 422);
    if (res.status === 422 && /protected/i.test(m)) throw new GhError('الـ branch ده محمي (Branch protection) ومينفعش الرفع المباشر عليه.', 422);
    throw new GhError('GitHub رجّع خطأ ' + res.status + (m ? ': ' + m : ''), res.status);
  }
  const enc = p => p.split('/').map(encodeURIComponent).join('/');
  async function blobText(owner, repo, sha) {
    const res = await gh(`/repos/${owner}/${repo}/git/blobs/${sha}`, { raw: true, headers: { Accept: 'application/vnd.github.raw' } });
    const buf = new Uint8Array(await res.arrayBuffer());
    for (let i = 0; i < Math.min(buf.length, 4000); i++) if (buf[i] === 0) return null; // ملف binary
    return new TextDecoder('utf-8').decode(buf);
  }
  async function pool(items, n, fn) {
    let i = 0;
    const run = async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } };
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, run));
  }

  /* ---------- الدخول ---------- */
  function show(id, on) { $(id).hidden = !on; }
  function showErr(id, msg) { $(id).textContent = msg; show(id, !!msg); }

  async function signIn(t, keep) {
    token = t;
    const u = await gh('/user');
    if (String(u.login).toLowerCase() !== OWNER) { token = null; throw new GhError('التوكن ده بتاع حساب ' + u.login + ' — RADAR شغال لحساب ' + OWNER + ' بس.', 403); }
    me = u;
    store.set('radar.t', t, keep);
    $('avatar').src = u.avatar_url + '&s=56';
    $('login').textContent = u.login;
    show('who', true); show('gate', false); show('scanBox', true);
    loadRepos();
  }
  $('gateForm').addEventListener('submit', async e => {
    e.preventDefault();
    const t = $('token').value.trim();
    if (!/^(gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}$/.test(t)) return showErr('gateErr', 'ده مش شكل توكن GitHub — لازم يبدأ بـ github_pat_ أو ghp_');
    showErr('gateErr', ''); $('gateBtn').disabled = true; $('gateBtn').textContent = 'بنتأكد من التوكن…';
    try { await signIn(t, $('remember').checked); $('token').value = ''; }
    catch (err) { showErr('gateErr', err.message); }
    finally { $('gateBtn').disabled = false; $('gateBtn').textContent = 'دخول'; }
  });
  $('logout').addEventListener('click', () => {
    Deep.stop(); store.del('radar.t'); token = null; me = null; S = null;
    ['who', 'scanBox', 'prog', 'report', 'dock'].forEach(id => show(id, false)); show('gate', true);
  });

  async function loadRepos() {
    try {
      const repos = await gh('/user/repos?per_page=100&sort=pushed&affiliation=owner,collaborator,organization_member');
      const mine = repos.filter(r => r.permissions?.push);
      $('repoList').innerHTML = mine.map(r => `<option value="https://github.com/${esc(r.full_name)}">`).join('');
      $('recent').innerHTML = mine.slice(0, 8).map(r => `<button class="chip" type="button" data-r="${esc(r.full_name)}"><span class="mono">${esc(r.name)}</span>${r.private ? ' · خاص' : ''}</button>`).join('');
    } catch (e) { /* القائمة مجرد اختصار */ }
  }
  $('recent').addEventListener('click', e => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    $('repo').value = 'https://github.com/' + b.dataset.r; $('branch').value = '';
    $('scanForm').requestSubmit();
  });

  /* ---------- التقدم ---------- */
  const STEPS = ['قراءة الريبو', 'تحميل الملفات', 'فحص الكود', 'فحص المكتبات'];
  function prog(i, note, frac) {
    $('steps').innerHTML = STEPS.map((s, k) => `<li class="${k < i ? 'done' : k === i ? 'run' : ''}"><span>${s}</span><span class="n mono">${k === i && note ? esc(note) : ''}</span></li>`).join('');
    $('meter').style.width = Math.round(((i + (frac || 0)) / STEPS.length) * 100) + '%';
  }

  /* ---------- الفحص ---------- */
  $('scanForm').addEventListener('submit', async e => {
    e.preventDefault();
    showErr('scanErr', '');
    const p = K.parseRepoInput($('repo').value);
    if (!p) return showErr('scanErr', 'اكتب لينك ريبو زي https://github.com/malikelbialy/cafe');
    if ($('branch').value.trim()) p.ref = $('branch').value.trim();
    $('scanBtn').disabled = true;
    show('report', false); show('dock', false); show('prog', true);
    const t0 = performance.now();
    try { await scan(p); S.ms = performance.now() - t0; render(); show('report', true); $('report').scrollIntoView({ block: 'start' }); }
    catch (err) { showErr('scanErr', err.message); }
    finally { show('prog', false); $('scanBtn').disabled = false; }
  });

  async function scan(p) {
    prog(0); Deep.stop(); AI.state.clear();
    const info = await gh(`/repos/${p.owner}/${p.repo}`);
    if (!info.permissions?.push) throw new GhError('ده مش ريبو ليك — RADAR بيفحص ويصلّح الريبوهات اللي عندك صلاحية تعدّل فيها بس.', 403);
    const ref = p.ref || info.default_branch;
    const commit = await gh(`/repos/${info.owner.login}/${info.name}/commits/${encodeURIComponent(ref)}`);
    let isBranch = false;
    try { await gh(`/repos/${info.owner.login}/${info.name}/branches/${encodeURIComponent(ref)}`); isBranch = true; } catch (e) { if (e.status !== 404) throw e; }
    const tree = await gh(`/repos/${info.owner.login}/${info.name}/git/trees/${commit.commit.tree.sha}?recursive=1`);
    const sub = p.sub ? p.sub.replace(/\/$/, '') + '/' : '';
    const blobs = tree.tree.filter(x => x.type === 'blob' && (!sub || x.path.startsWith(sub)));
    const paths = blobs.map(b => b.path);
    S = { owner: info.owner.login, repo: info.name, priv: info.private, ref, isBranch, sha: commit.sha, treeSha: commit.commit.tree.sha, sub,
      modes: new Map(blobs.map(b => [b.path, b.mode])), texts: new Map(), findings: [], notes: [], selected: new Set(), deps: [] };
    if (tree.truncated) S.notes.push('الريبو كبير جدًا وGitHub رجّع جزء من الملفات بس — افحص فولدر معيّن بلينك /tree/branch/folder.');

    let want = blobs.filter(b => K.shouldFetch(b.path, b.size || 0));
    want.sort((a, b) => (/(package|pubspec)/.test(b.path) - /(package|pubspec)/.test(a.path)) || a.size - b.size);
    if (want.length > MAX_FILES) { S.notes.push(`الريبو فيه ${want.length} ملف كود — اتفحص أول ${MAX_FILES} بس.`); want = want.slice(0, MAX_FILES); }
    let done = 0, failed = 0;
    prog(1, `0 / ${want.length}`, 0);
    await pool(want, 8, async b => {
      try { const t = await blobText(S.owner, S.repo, b.sha); if (t != null) S.texts.set(b.path, t); }
      catch (e) { if (e.status === 401 || e.status === 403) throw e; failed++; }
      done++;
      if (done % 5 === 0 || done === want.length) prog(1, `${done} / ${want.length}`, done / Math.max(1, want.length));
    });
    if (failed) S.notes.push(`${failed} ملف مقدرناش ننزّلهم واتسابوا.`);

    prog(2);
    S.findings.push(...K.scanPaths(paths));
    let n = 0;
    for (const [path, text] of S.texts) {
      S.findings.push(...K.scanFile(path, text));
      if (++n % 60 === 0) { prog(2, `${n} / ${S.texts.size}`, n / S.texts.size); await new Promise(r => setTimeout(r)); }
    }
    S.findings = K.crossCheck(S.findings, S.texts); // RLS اتفعّل في migration تانية مثلًا
    S.platforms = K.detectPlatforms(paths);
    S.fileCount = S.texts.size;

    if ($('osv').checked) {
      prog(3);
      try { await scanDeps(); }
      catch (e) { S.notes.push('فحص المكتبات مكملش (' + e.message + ') — باقي التقرير سليم.'); }
    }
    S.findings.forEach((f, i) => { f.i = i; if (f.fix?.safe) S.selected.add(i); });
    S.result = K.score(S.findings);
  }

  async function osvPost(path, body) {
    const r = await fetch(OSV + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('OSV ' + r.status);
    return r.json();
  }
  async function scanDeps() {
    const deps = K.parseDeps(S.texts);
    S.depCount = deps.length;
    if (!deps.length) return;
    const hits = [];
    for (let i = 0; i < deps.length; i += 500) {
      const chunk = deps.slice(i, i + 500);
      const r = await osvPost('/querybatch', { queries: chunk.map(d => ({ package: { name: d.name, ecosystem: d.eco }, version: d.version })) });
      (r.results || []).forEach((x, k) => { if (x.vulns?.length) hits.push({ dep: chunk[k], ids: x.vulns.map(v => v.id) }); });
      prog(3, `${Math.min(i + 500, deps.length)} / ${deps.length}`, Math.min(1, (i + 500) / deps.length) * 0.5);
    }
    const ids = [...new Set(hits.flatMap(h => h.ids))].slice(0, 150);
    const det = new Map();
    let got = 0;
    await pool(ids, 6, async id => {
      try { const r = await fetch(OSV + '/vulns/' + encodeURIComponent(id)); if (r.ok) det.set(id, await r.json()); } catch (e) {}
      prog(3, `${++got} / ${ids.length}`, 0.5 + got / ids.length / 2);
    });
    for (const h of hits) {
      const vulns = h.ids.map(id => det.get(id) || { id }).map(v => ({ id: v.id, summary: v.summary || '', sev: K.osvSeverity(v), fixed: v.affected ? K.fixedVersion(v, h.dep) : null }));
      const worst = K.SEV_ORDER.find(s => vulns.some(v => v.sev === s)) || 'medium';
      const fixedAll = vulns.map(v => v.fixed).filter(Boolean).sort(K.cmpVer).pop() || null;
      const fix = h.dep.direct && fixedAll ? K.depBumpFix(h.dep, fixedAll, S.texts.get(h.dep.manifest)) : null;
      S.findings.push({ rule: 'dep', cat: 'deps', sev: h.dep.direct ? worst : K.SEV_ORDER[Math.min(3, K.SEV_ORDER.indexOf(worst) + 1)],
        file: h.dep.manifest || h.dep.source, line: 0, test: false, snippet: [], dep: h.dep, vulns, fixedAll, fix });
    }
  }

  /* ---------- التقرير ---------- */
  const blobUrl = (f, line) => `https://github.com/${S.owner}/${S.repo}/blob/${S.sha}/${enc(f)}${line ? '#L' + line : ''}`;
  function visible() {
    const q = $('q').value.trim().toLowerCase(), cat = $('cat').value, hide = $('hideTests').checked;
    return S.findings.filter(f => sevOn[f.sev] && (!cat || f.cat === cat) && !(hide && f.test) &&
      (!q || f.file.toLowerCase().includes(q) || (ruleById(f.rule)?.title || f.dep?.name || '').toLowerCase().includes(q)));
  }
  function render() {
    const F = S.findings, { score, grade } = S.result;
    const cnt = s => F.filter(f => f.sev === s).length;
    $('grade').textContent = grade;
    $('scoreTxt').textContent = score + ' / 100';
    $('stamp').classList.toggle('good', grade === 'A' || grade === 'B');
    const crit = cnt('critical'), high = cnt('high');
    const N = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`;
    $('headline').textContent = !F.length ? 'مالقيناش ثغرات من اللي بندوّر عليها' :
      crit ? N(crit, 'ثغرة حرجة', 'ثغرتين حرجين', 'ثغرات حرجة', 'ثغرة حرجة') + ' محتاجة تتصلح النهارده'
      : high ? N(high, 'ثغرة', 'ثغرتين', 'ثغرات', 'ثغرة') + ' خطورتها عالية'
      : N(F.length, 'ملاحظة أمان واحدة', 'ملاحظتين أمان', 'ملاحظات أمان', 'ملاحظة أمان') + ' — مفيش حاجة حرجة';
    $('meta').innerHTML = [
      `<a href="https://github.com/${esc(S.owner)}/${esc(S.repo)}" target="_blank" rel="noopener noreferrer" class="mono">${esc(S.owner)}/${esc(S.repo)}</a>`,
      `<span class="mono">${esc(S.ref)}@${esc(S.sha.slice(0, 7))}</span>`,
      `<span>${S.fileCount} ملف اتفحص${S.depCount ? ` · ${S.depCount} مكتبة` : ''}</span>`,
      `<span>${(S.ms / 1000).toFixed(1)} ث</span>`].join('');
    $('counts').innerHTML = K.SEV_ORDER.map(s => `<div class="count" style="--c:${SEV_C[s]}"><b>${cnt(s)}</b><span>${K.SEV[s].label}</span></div>`).join('');
    $('plat').innerHTML = (S.platforms || []).map(p => `<span>${esc(p)}</span>`).join('');
    $('sevTogs').innerHTML = K.SEV_ORDER.map(s => `<button class="tog" type="button" data-s="${s}" aria-pressed="${sevOn[s]}" style="--c:${SEV_C[s]}"><i></i>${K.SEV[s].label} ${cnt(s)}</button>`).join('');
    const cats = [...new Set(F.map(f => f.cat))];
    $('cat').innerHTML = '<option value="">كل الأنواع</option>' + cats.map(c => `<option value="${c}">${esc(CATS[c])} (${F.filter(f => f.cat === c).length})</option>`).join('');
    const notes = [...S.notes];
    if (!S.isBranch) notes.push('ده مش branch (tag أو commit) — الإصلاح التلقائي مقفول، افحص branch عشان تقدر ترفع.');
    $('notes').innerHTML = notes.map(esc).join('<br>'); show('notes', notes.length > 0);
    show('tools', true);
    renderGroups(); updateDock();
  }

  function occHtml(f) {
    const r = ruleById(f.rule);
    const head = `<header><a href="${esc(blobUrl(f.file, f.line))}" target="_blank" rel="noopener noreferrer">${esc(f.file)}${f.line ? ':' + f.line : ''}</a>
      <span>${f.test ? '<span class="tag">ملف تست / أمثلة</span> ' : ''}${f.sx ? `<span class="tag ${f.sx.verdict === 'confirmed' ? 'sure' : ''}">${f.sx.verdict === 'confirmed' ? 'اتأكدت بمراجعة تانية' : 'محتاجة عينك'}</span> ` : ''}${r && f.sev !== r.sev ? `<span class="pill" style="--c:${SEV_C[f.sev]}">${K.SEV[f.sev].label}</span>` : ''}</span></header>`;
    const src = f.snippet.length ? `<pre class="src">${f.snippet.map(l => `<span class="${l.hit ? 'hit' : ''}"><em>${l.n}</em>${esc(l.t)}</span>`).join('')}</pre>` : '';
    return `<div class="occ" id="occ-${f.i}">${head}${src}${deepHtml(f)}${fixHtml(f)}${aiHtml(f)}</div>`;
  }
  function deepHtml(f) {
    if (!f.sx) return '';
    const row = (k, v) => v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '';
    return `<dl class="deep">${row('المشكلة', f.sx.why)}${row('المهاجم يعمل إيه', f.sx.attack)}${row('الحل', f.sx.fix)}${row('رأي المراجعة التانية', f.sx.note)}</dl>`;
  }
  function aiHtml(f) {
    if (f.fix || !S.isBranch || !f.line || f.rule === 'dep' || !S.texts.has(f.file)) return '';
    const st = AI.state.get(f.i);
    return `<div class="aibar"><button class="btn" type="button" data-ai="${f.i}" ${st?.busy ? 'aria-busy="true" disabled' : ''}>${st?.busy ? 'Groq بيكتب الإصلاح…' : 'اقترح إصلاح بـ Groq'}</button>${st?.msg ? `<span class="msg ${st.bad ? 'bad' : ''}">${esc(st.msg)}</span>` : ''}</div>`;
  }
  function fixHtml(f) {
    if (!f.fix || !S.isBranch) return '';
    const x = f.fix;
    const body = x.del ? `<pre class="del">- ${esc(f.file)} (هيتمسح)</pre>` : `<pre class="del">- ${esc(x.from.trim())}</pre><pre class="add">+ ${esc(x.to.trim())}</pre>`;
    return `<div class="diff"><label class="fixchk"><input type="checkbox" data-fix="${f.i}" ${S.selected.has(f.i) ? 'checked' : ''}> صلّحها${x.ai ? ' <span class="tag ai">Groq</span>' : ''}${x.safe ? '' : ' <span class="tag">راجعها</span>'}</label>${body}${x.note ? `<div class="note">${esc(x.note)}</div>` : ''}</div>`;
  }
  function depHtml(f) {
    const d = f.dep;
    return `<div class="occ"><header><span class="mono" dir="ltr">${esc(d.name)}@${esc(d.version)}</span>
      <span class="tag">${esc(d.eco)}${d.direct ? '' : ' · مكتبة فرعية'}</span>${f.fixedAll ? `<span>الحل: حدّث لـ <b class="mono">${esc(f.fixedAll)}</b> أو أحدث</span>` : '<span class="hint">مفيش نسخة مصلّحة لسه</span>'}</header>
      <ul class="vulns">${f.vulns.slice(0, 8).map(v => `<li><span class="pill" style="--c:${SEV_C[v.sev]}">${K.SEV[v.sev].label}</span><a class="mono" href="https://osv.dev/vulnerability/${encodeURIComponent(v.id)}" target="_blank" rel="noopener noreferrer">${esc(v.id)}</a><span dir="auto">${esc(v.summary)}</span></li>`).join('')}${f.vulns.length > 8 ? `<li class="hint">+ ${f.vulns.length - 8} ثغرة تانية</li>` : ''}</ul>
      ${fixHtml(f)}</div>`;
  }
  function renderGroups() {
    const list = visible();
    if (!S.findings.length) {
      $('groups').innerHTML = `<div class="empty"><h3>نضيف من القواعد اللي عندنا</h3><p class="hint">RADAR مالقاش أي نمط من ${K.RULES.length + K.FILE_RULES.length} قاعدة. ده مش ضمان إن الكود آمن 100% — ثغرات المنطق (مين يقدر يشوف إيه) جرّب عليها زرار المراجعة العميقة.</p></div>`;
      return;
    }
    if (!list.length) { $('groups').innerHTML = `<div class="empty"><h3>مفيش نتايج بالفلتر ده</h3><p class="hint">غيّر الخطورة أو النوع أو امسح البحث.</p></div>`; return; }
    const groups = new Map();
    for (const f of list) { const k = f.rule === 'dep' ? 'dep|' + f.dep.eco + f.dep.name : f.rule; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
    const arr = [...groups.values()].map(g => ({ g, sev: K.SEV_ORDER.find(s => g.some(f => f.sev === s)) }))
      .sort((a, b) => K.SEV[a.sev].rank - K.SEV[b.sev].rank || b.g.length - a.g.length);
    $('groups').innerHTML = arr.map(({ g, sev }, gi) => {
      const f0 = g[0];
      if (f0.rule === 'dep') {
        return `<details class="group" ${gi < 6 ? 'open' : ''}><summary><span class="pill" style="--c:${SEV_C[sev]}">${K.SEV[sev].label}</span><h3>مكتبة <span class="mono" dir="ltr">${esc(f0.dep.name)}</span> فيها ${f0.vulns.length} ثغرة معروفة</h3><span class="cnt">${esc(K.CATS.deps)}</span></summary>
          <div class="gbody">${g.map(depHtml).join('')}</div></details>`;
      }
      const r = ruleById(f0.rule);
      const shown = g.slice(0, 30);
      return `<details class="group" ${gi < 6 || f0.sx ? 'open' : ''}><summary><span class="pill" style="--c:${SEV_C[sev]}">${K.SEV[sev].label}</span><h3>${esc(r.title)}${f0.sx ? ' <span class="tag">مراجعة عميقة</span>' : ''}</h3><span class="cnt">${g.length}×</span></summary>
        <div class="gbody">${f0.sx ? '' : `<div class="explain"><div class="why"><b>ليه خطر</b>${esc(r.why)}</div><div class="how"><b>الحل</b>${esc(r.fix)}</div></div>`}
        ${shown.map(occHtml).join('')}${g.length > shown.length ? `<p class="hint more">+ ${g.length - shown.length} مكان تاني بنفس المشكلة — استخدم البحث تشوفهم.</p>` : ''}</div></details>`;
    }).join('');
  }

  $('sevTogs').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; sevOn[b.dataset.s] = !sevOn[b.dataset.s]; b.setAttribute('aria-pressed', sevOn[b.dataset.s]); renderGroups(); });
  let qT; $('q').addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(renderGroups, 150); });
  $('cat').addEventListener('change', renderGroups);
  $('hideTests').addEventListener('change', renderGroups);
  $('groups').addEventListener('change', e => {
    const c = e.target.closest('[data-fix]'); if (!c) return;
    const i = +c.dataset.fix; c.checked ? S.selected.add(i) : S.selected.delete(i); updateDock();
  });

  /* ---------- الإصلاح والرفع ---------- */
  const fixable = () => S.findings.filter(f => f.fix && S.isBranch);
  function updateDock() {
    const sel = fixable().filter(f => S.selected.has(f.i));
    show('dock', fixable().length > 0 || (!!AI.cfg() && aiCandidates().length > 0));
    $('dockN').textContent = sel.length;
    $('dockF').textContent = new Set(sel.map(f => f.file)).size;
    $('openFix').disabled = !sel.length;
    const left = aiCandidates().length;
    $('aiAll').hidden = !AI.cfg() || !left;
    if (!AI.running) $('aiAll').textContent = `صلّح الباقي بـ Groq (${left})`;
    $('aiBtn').textContent = AI.cfg() ? 'Groq ✓' : 'Groq';
  }
  function setAll(pred) { S.selected = new Set(fixable().filter(pred).map(f => f.i)); renderGroups(); updateDock(); }
  $('selSafe').addEventListener('click', () => setAll(f => f.fix.safe));
  $('selAll').addEventListener('click', () => setAll(() => true));
  $('selNone').addEventListener('click', () => setAll(() => false));

  function planChanges() {
    const sel = fixable().filter(f => S.selected.has(f.i));
    const fixes = sel.map(f => f.fix.del ? { file: f.file, del: true } : { file: f.file, ...f.fix });
    return { sel, ...K.applyFixes(S.texts, fixes) };
  }
  $('openFix').addEventListener('click', () => {
    const { sel, changes, skipped } = planChanges();
    const files = [...changes.keys()];
    $('fixBody').innerHTML = `<div class="warn">هيتعمل Commit مباشر على <b class="mono">${esc(S.ref)}</b> في <b class="mono">${esc(S.owner)}/${esc(S.repo)}</b>. قبلها RADAR هيعمل نسخة احتياطية في branch جديد، فتقدر ترجع في أي وقت.${sel.some(f => f.cat === 'secrets') ? '<br><b>مهم:</b> المفاتيح اللي اتكشفت لسه موجودة في تاريخ الـ commits — لازم تغيّرها من لوحة الخدمة.' : ''}</div>` +
      (skipped.length ? `<p class="hint">${skipped.length} إصلاح اتداخل مع إصلاح تاني في نفس السطر واتساب — افحص تاني بعد الرفع.</p>` : '') +
      files.map(p => {
        const v = changes.get(p);
        const items = sel.filter(f => f.file === p && !f.fix.del);
        const body = v === null ? `<pre class="del">الملف هيتمسح من الريبو</pre>` : p === '.gitignore' && !items.length ? `<pre class="add">${esc(v.split('\n').slice(-6).join('\n'))}</pre>` :
          items.map(f => `<pre class="del">- ${esc(f.fix.from.trim())}</pre><pre class="add">+ ${esc(f.fix.to.trim())}</pre>`).join('');
        return `<div class="fileblk"><h4>${esc(p)}</h4><div class="diff" style="border:0;padding:0">${body}</div></div>`;
      }).join('');
    $('commitMsg').value = `RADAR: إصلاح ${sel.length} ثغرة أمنية`;
    show('fixFoot', true); $('doFix').disabled = !files.length; $('doFix').textContent = 'ارفع على ' + S.ref;
    $('fixDlg').showModal();
  });
  $('cancelFix').addEventListener('click', () => $('fixDlg').close());

  function stamp() { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`; }
  $('doFix').addEventListener('click', async () => {
    const { changes } = planChanges();
    const btn = $('doFix'); btn.disabled = true; $('cancelFix').disabled = true;
    const base = `/repos/${S.owner}/${S.repo}`;
    const say = t => { btn.textContent = t; };
    try {
      say('بنتأكد إن الريبو متغيرش…');
      const head = await gh(`${base}/git/ref/heads/${enc(S.ref)}`);
      if (head.object.sha !== S.sha) throw new GhError('حد رفع تعديلات على الـ branch بعد الفحص. افحص تاني الأول عشان منمسحش شغله.', 409);
      say('بنعمل نسخة احتياطية…');
      const backup = 'radar-backup-' + stamp();
      await gh(`${base}/git/refs`, { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/' + backup, sha: S.sha }) });
      say('بنجهّز الملفات…');
      const tree = [...changes].map(([path, content]) => content === null
        ? { path, mode: S.modes.get(path) || '100644', type: 'blob', sha: null }
        : { path, mode: S.modes.get(path) || '100644', type: 'blob', content });
      const nt = await gh(`${base}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: S.treeSha, tree }) });
      const msg = $('commitMsg').value.trim() || 'RADAR: إصلاح ثغرات أمنية';
      const nc = await gh(`${base}/git/commits`, { method: 'POST', body: JSON.stringify({ message: msg + '\n\nنسخة احتياطية قبل الإصلاح: ' + backup, tree: nt.sha, parents: [S.sha] }) });
      say('بنرفع…');
      await gh(`${base}/git/refs/heads/${enc(S.ref)}`, { method: 'PATCH', body: JSON.stringify({ sha: nc.sha, force: false }) });
      $('fixBody').innerHTML = `<div class="okbox"><b>اترفع ✓</b><br>${changes.size} ملف اتعدّل في commit <a class="mono" href="https://github.com/${esc(S.owner)}/${esc(S.repo)}/commit/${esc(nc.sha)}" target="_blank" rel="noopener noreferrer">${esc(nc.sha.slice(0, 7))}</a>.<br>
        النسخة القديمة محفوظة في <a class="mono" href="https://github.com/${esc(S.owner)}/${esc(S.repo)}/tree/${esc(backup)}" target="_blank" rel="noopener noreferrer">${esc(backup)}</a> — لو حاجة باظت، اعمل منه Pull Request أو Revert للـ commit.</div>
        <p><button class="btn" type="button" id="rescan">افحص الريبو تاني</button></p>`;
      show('fixFoot', false);
      $('rescan').addEventListener('click', () => { $('fixDlg').close(); $('repo').value = `https://github.com/${S.owner}/${S.repo}`; $('branch').value = S.ref; $('scanForm').requestSubmit(); });
    } catch (err) {
      $('fixBody').insertAdjacentHTML('afterbegin', `<p class="err" role="alert">${esc(err.message)}</p>`);
    } finally { btn.disabled = false; btn.textContent = 'ارفع على ' + S.ref; $('cancelFix').disabled = false; }
  });
  $('fixDlg').addEventListener('close', () => { show('fixFoot', true); });

  /* ---------- إصلاح بـ Groq (اختياري — بمفتاح المستخدم المجاني) ---------- */
  const AI = {
    state: new Map(), running: false,
    cfg() { try { const c = JSON.parse(localStorage.getItem('radar.groq') || 'null'); if (!c || !c.key) return null; return { ...c, model: AI.RETIRED[c.model] || c.model }; } catch (e) { return null; } },
    RETIRED: { 'llama-3.3-70b-versatile': 'openai/gpt-oss-120b', 'llama-3.1-8b-instant': 'openai/gpt-oss-20b' }, // Groq وقفهم 16 أغسطس 2026
    save(c) { try { c ? localStorage.setItem('radar.groq', JSON.stringify(c)) : localStorage.removeItem('radar.groq'); } catch (e) {} },
  };
  const aiCandidates = () => S ? S.findings.filter(f => !f.fix && f.rule !== 'dep' && f.line && S.texts.has(f.file) && !AI.state.get(f.i)?.bad && S.isBranch) : [];
  function openAi() {
    const c = AI.cfg();
    $('aiKey').value = c?.key || ''; $('aiModel').value = c?.model || 'openai/gpt-oss-120b';
    showErr('aiErr', ''); $('aiDlg').showModal();
  }
  $('aiBtn').addEventListener('click', openAi);
  $('aiCancel').addEventListener('click', () => $('aiDlg').close());
  $('aiForget').addEventListener('click', () => { AI.save(null); $('aiKey').value = ''; $('aiDlg').close(); if (S) { renderGroups(); updateDock(); } });
  $('aiSave').addEventListener('click', () => {
    const key = $('aiKey').value.trim();
    if (!/^gsk_[A-Za-z0-9]{20,}$/.test(key)) return showErr('aiErr', 'ده مش شكل مفتاح Groq — لازم يبدأ بـ gsk_');
    AI.save({ key, model: $('aiModel').value }); $('aiDlg').close();
    if (S) { renderGroups(); updateDock(); }
  });

  class AiError extends Error { constructor(m, stop, extra) { super(m); this.stop = stop; Object.assign(this, extra); } }
  // Groq بيقول استنى قد إيه في الـ header أو في نص الرسالة، ولو الحد اليومي خلص مفيش فايدة من الانتظار
  async function limitError(r) {
    const t = await r.text().catch(() => '');
    if (/per day|\bTPD\b|\bRPD\b/i.test(t)) return new AiError('حد Groq المجاني بتاع النهارده خلص — كمّل بكرة.', true, { daily: true });
    const m = t.match(/try again in (?:(\d+)m)?([\d.]+)(ms|s)/i);
    const sec = +r.headers.get('retry-after') || (m ? (+m[1] || 0) * 60 + (m[3] === 'ms' ? m[2] / 1000 : +m[2]) : 60);
    return new AiError('وصلت لحد Groq المجاني — استنى دقيقة وجرّب تاني.', true, { retryMs: Math.min(120, sec + 1) * 1000 });
  }
  async function groqCall(messages, opt = {}) {
    const c = AI.cfg();
    if (!c) throw new AiError('ضيف مفتاح Groq الأول من زرار Groq فوق.', true);
    const body = { model: c.model, messages, temperature: 0.1, max_completion_tokens: opt.maxTokens || 4096, response_format: { type: 'json_object' } };
    if (/gpt-oss/.test(c.model)) body.reasoning_effort = opt.effort || 'low';
    const send = () => fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: opt.signal });
    let r;
    try { r = await send(); } catch (e) { if (e.name === 'AbortError') throw e; throw new AiError('مقدرناش نوصل لـ Groq — اتأكد من النت.', true); }
    if (r.status === 400) {
      const t = await r.text();
      if (/response_format|json_object|reasoning_effort/i.test(t)) { delete body.response_format; delete body.reasoning_effort; r = await send(); }
      else throw new AiError('Groq رفض الطلب: ' + t.slice(0, 160), false);
    }
    if (r.status === 401) throw new AiError('مفتاح Groq غلط أو اتلغى.', true);
    if (r.status === 429) throw await limitError(r);
    if (r.status === 404) throw new AiError('الموديل ده مش متاح على Groq دلوقتي — غيّره من زرار Groq.', true);
    if (r.status === 413) throw new AiError('الطلب أكبر من حد Groq المجاني للموديل ده — جرّب gpt-oss-120b.', false);
    if (!r.ok) throw new AiError('Groq رجّع خطأ ' + r.status, false);
    const j = await r.json();
    opt.onUsage?.(j.usage?.total_tokens);
    const txt = j.choices?.[0]?.message?.content || '';
    try { return JSON.parse(txt); } catch (e) { const m = txt.match(/\{[\s\S]*\}/); if (m) try { return JSON.parse(m[0]); } catch (e2) {} }
    throw new AiError('Groq رد بحاجة مش مفهومة — جرّب تاني أو غيّر الموديل.', false);
  }
  async function aiFix(f) {
    const r = ruleById(f.rule), text = S.texts.get(f.file);
    const crlf = /\r\n/.test(text);
    const lines = text.split('\n').map(l => l.replace(/\r$/, ''));
    const from = Math.max(1, f.line - 30), to = Math.min(lines.length, f.line + 30);
    const win = lines.slice(from - 1, to).map((l, k) => String(from + k).padStart(5) + ' | ' + l).join('\n');
    const messages = [
      { role: 'system', content: 'You are a senior application security engineer. You fix exactly one reported vulnerability with the smallest correct change that keeps the code working and in the same style. Never invent APIs, never add placeholder values, avoid new dependencies unless there is no alternative. Reply with a single JSON object only.' },
      { role: 'user', content: `File: ${f.file}\nVulnerability: ${r.title}\nWhy it is dangerous: ${f.sx ? f.sx.why + ' ' + f.sx.attack : r.why}\nRecommended fix: ${f.sx ? f.sx.fix : r.fix}\nFlagged line: ${f.line}\n\nCode (line numbers ${from}-${to}, format "N | code"):\n${win}\n\nReturn JSON with keys:\n- "start_line": first line number to replace (between ${from} and ${to})\n- "end_line": last line number to replace (>= start_line, <= ${to})\n- "replacement": the exact new source for those whole lines, without line numbers, keeping indentation\n- "explanation_ar": one short sentence in Egyptian Arabic describing the fix\nIf the code is already safe or you cannot fix it safely inside these lines, return {"start_line": 0, "explanation_ar": "<why>"}.` },
    ];
    const out = await groqCall(messages);
    const a = parseInt(out.start_line, 10), b = parseInt(out.end_line, 10);
    if (!a) throw new AiError(out.explanation_ar ? 'Groq: ' + out.explanation_ar : 'Groq مقدرش يصلّحها بأمان — صلّحها بإيدك.', false);
    if (!(a >= from && b >= a && b <= to) || typeof out.replacement !== 'string') throw new AiError('Groq رجّع سطور برّه الجزء المسموح — جرّب تاني.', false);
    const starts = [0];
    for (let k = 0; k < text.length; k++) if (text.charCodeAt(k) === 10) starts.push(k + 1);
    const s0 = starts[a - 1], e0 = (b < starts.length ? starts[b] - 1 : text.length) - (crlf && text[(b < starts.length ? starts[b] - 1 : text.length) - 1] === '\r' ? 1 : 0);
    const old = text.slice(s0, e0);
    const repl = out.replacement.replace(/^```\w*\n|\n```$/g, '').replace(/\r?\n$/, '').replace(/\r?\n/g, crlf ? '\r\n' : '\n');
    if (repl.trim() === old.trim()) throw new AiError('Groq مغيّرش حاجة — جرّب موديل تاني.', false);
    f.fix = { start: s0, end: e0, from: old, to: repl, safe: false, ai: true, note: 'Groq: ' + String(out.explanation_ar || 'إصلاح مقترح — راجعه كويس قبل الرفع.').slice(0, 300) };
    S.selected.add(f.i);
  }
  function rerenderOcc(f) { const el = document.getElementById('occ-' + f.i); if (el) el.outerHTML = occHtml(f); updateDock(); }
  async function runAi(f) {
    AI.state.set(f.i, { busy: true }); rerenderOcc(f);
    try { await aiFix(f); AI.state.delete(f.i); }
    catch (e) { AI.state.set(f.i, { msg: e.message, bad: true }); if (e.stop) { rerenderOcc(f); throw e; } }
    rerenderOcc(f);
  }
  $('groups').addEventListener('click', async e => {
    const b = e.target.closest('[data-ai]'); if (!b) return;
    if (!AI.cfg()) return openAi();
    const f = S.findings[+b.dataset.ai];
    try { await runAi(f); } catch (err) { /* الرسالة ظاهرة جنب الزرار */ }
  });
  $('aiAll').addEventListener('click', async () => {
    if (AI.running) { AI.running = false; return; }
    AI.running = true;
    const list = aiCandidates().sort((x, y) => K.SEV[x.sev].rank - K.SEV[y.sev].rank).slice(0, 30);
    let n = 0;
    for (const f of list) {
      if (!AI.running) break;
      $('aiAll').textContent = `Groq شغال ${++n}/${list.length} — دوس للإيقاف`;
      try { await runAi(f); } catch (err) { $('aiAll').textContent = err.message; AI.running = false; setTimeout(updateDock, 4000); return; }
      await new Promise(r => setTimeout(r, 2500)); // حد Groq المجاني
    }
    AI.running = false; updateDock();
  });

  /* ---------- المراجعة العميقة (منهج Strix على Groq المجاني) ---------- */
  const TPM = 8000, HUNT_OUT = 3600, VERIFY_OUT = 2400; // الحد المجاني لـ gpt-oss بالتوكن في الدقيقة
  const Deep = { ctl: null, plan: null, stop() { this.ctl?.abort(); this.ctl = null; show('deepBar', false); } };
  const num = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`;

  function deepPlan(maxRequests) {
    const secretLines = new Map();
    for (const f of S.findings) if (f.cat === 'secrets' && f.line) { if (!secretLines.has(f.file)) secretLines.set(f.file, new Set()); secretLines.get(f.file).add(f.line); }
    return D.plan(S.texts, { maxRequests, secretLines, skip: K.isTestPath });
  }
  function drawPlan() {
    const p = Deep.plan = deepPlan(+$('deepSize').value), n = p.packs.length;
    $('deepGo').disabled = !n;
    $('deepPlan').innerHTML = n
      ? `<p>هيتراجع ${num(p.files.length, 'ملف واحد', 'ملفين', 'ملفات', 'ملف')} من ${p.total} فيهم منطق مهم، في وقت بين ${num(n, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة')} و ${num(n * 2, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة')}. سيب الصفحة مفتوحة.</p>
         <details><summary>الملفات اللي هتتبعت لـ Groq</summary><ul class="mono">${p.files.map(f => `<li>${esc(f)}</li>`).join('')}</ul></details>`
      : '<p>مفيش في الريبو ده كود فيه صلاحيات أو داتا يستاهل مراجعة عميقة.</p>';
  }
  $('deepBtn').addEventListener('click', () => {
    if (!AI.cfg()) return openAi();
    drawPlan(); $('deepDlg').showModal();
  });
  $('deepSize').addEventListener('change', drawPlan);
  $('deepCancel').addEventListener('click', () => $('deepDlg').close());
  $('deepStop').addEventListener('click', () => { Deep.ctl?.abort(); });
  $('deepShow').addEventListener('click', () => {
    const el = document.querySelector('.deep')?.closest('.occ');
    if (el) { el.closest('details').open = true; el.scrollIntoView({ block: 'center' }); }
    else { $('q').value = ''; $('cat').value = ''; K.SEV_ORDER.forEach(s => { sevOn[s] = true; }); render(); document.querySelector('.deep')?.closest('.occ').scrollIntoView({ block: 'center' }); } // الفلتر كان مخبيها
  });
  $('deepClose').addEventListener('click', () => show('deepBar', false));
  $('deepGo').addEventListener('click', () => { $('deepDlg').close(); runDeep(Deep.plan); });

  function sleep(ms, signal, tick) {
    return new Promise((ok, no) => {
      const end = Date.now() + ms;
      const t = setInterval(() => { if (signal.aborted) { clearInterval(t); no(new DOMException('', 'AbortError')); } else if (Date.now() >= end) { clearInterval(t); ok(); } else tick?.(Math.ceil((end - Date.now()) / 1000)); }, 250);
    });
  }
  async function pacedCall(messages, maxTokens, pace, signal, say) {
    const need = Math.min(TPM, D.estimate(messages) + maxTokens);
    for (let attempt = 0; ; attempt++) {
      const ms = pace.wait(need);
      if (ms) await sleep(ms, signal, s => say(`مستنيين حد Groq المجاني (${s} ث)`));
      say('Groq بيقرا الكود');
      let used = need;
      try { return await groqCall(messages, { maxTokens, signal, effort: attempt ? 'low' : 'medium', onUsage: n => { if (n) used = n; } }); }
      catch (e) {
        if (e.name === 'AbortError' || e.daily || attempt >= 2 || (e.stop && !e.retryMs)) throw e;
        if (e.retryMs) { used = 0; await sleep(e.retryMs, signal, s => say(`Groq طلب نستنى (${s} ث)`)); }
      } finally { if (used) pace.spend(used); }
    }
  }
  async function runDeep(plan) {
    const s = S, ctl = Deep.ctl = new AbortController(), pace = D.pacer(TPM);
    const cut = s.findings.findIndex(f => f.sx); // مراجعة قديمة على نفس التقرير بتتشال الأول
    if (cut >= 0) { for (let i = cut; i < s.findings.length; i++) { s.selected.delete(i); AI.state.delete(i); } s.findings.length = cut; render(); }
    const total = plan.packs.length;
    let done = 0, failed = 0, end = '';
    show('deepBar', true); show('deepStop', true); show('deepClose', false); show('deepShow', false); $('deepBtn').disabled = true; $('deepBar').classList.remove('bad');
    for (const pack of plan.packs) {
      const say = t => { if (Deep.ctl === ctl) { $('deepMsg').textContent = `جزء ${done + failed + 1} من ${total}: ${t}`; $('deepMeter').style.width = Math.round((done + failed) / total * 100) + '%'; } };
      try {
        const hunt = await pacedCall(D.huntMessages(pack), HUNT_OUT, pace, ctl.signal, say);
        let found = D.parseHunt(hunt, pack, s.texts, s.findings);
        if (found.length) {
          try { found = D.applyVerdicts(await pacedCall(D.verifyMessages(pack, found), VERIFY_OUT, pace, ctl.signal, t => say(t + ' تاني عشان يتأكد')), pack, found); }
          catch (e) { addDeep(s, found); throw e; } // اللي اتلقى بيتعرض كـ "محتاجة عينك"
        }
        addDeep(s, found); done++;
      } catch (e) {
        if (e.name === 'AbortError') { end = 'المراجعة وقفت'; break; }
        failed++;
        if (e.stop) { end = e.message; break; }
      }
    }
    if (Deep.ctl !== ctl) { if (S === s) $('deepBtn').disabled = false; return; } // بدأ فحص جديد
    Deep.ctl = null; $('deepBtn').disabled = false;
    const deep = s.findings.filter(f => f.sx), sure = deep.filter(f => f.sx.verdict === 'confirmed').length;
    $('deepMeter').style.width = '100%';
    $('deepBar').classList.toggle('bad', !!end || failed > 0);
    $('deepMsg').textContent = `${end ? end + '. ' : ''}خلص ${done} من ${total}. ` +
      (deep.length ? `لقينا ${num(deep.length, 'ثغرة منطق', 'ثغرتين منطق', 'ثغرات منطق', 'ثغرة منطق')} (المتأكد منه: ${sure}).` : done ? 'مفيش ثغرات منطق جديدة في اللي اتراجع.' : 'مفيش حاجة اتراجعت.') +
      (failed && !end ? ` ${num(failed, 'جزء', 'جزئين', 'أجزاء', 'جزء')} Groq مردش عليهم صح.` : '') +
      (plan.full < plan.total ? ` ${plan.total - plan.full} ملف متراجعوش بالكامل.` : '');
    show('deepStop', false); show('deepClose', true); show('deepShow', deep.length > 0);
  }
  function addDeep(s, found) {
    if (!found.length || S !== s) return;
    for (const f of found) { f.i = s.findings.length; s.findings.push(f); }
    s.result = K.score(s.findings.filter(f => !f.sx || f.sx.verdict === 'confirmed')); // اللي لسه محتاج مراجعة مبينزّلش الدرجة
    render();
  }

  /* ---------- التصدير ---------- */
  function markdown() {
    const F = S.findings;
    let md = `# تقرير RADAR — ${S.owner}/${S.repo}\n\n- الـ branch: \`${S.ref}\` @ \`${S.sha.slice(0, 7)}\`\n- الدرجة: **${S.result.grade}** (${S.result.score}/100)\n- ` +
      K.SEV_ORDER.map(s => `${K.SEV[s].label}: ${F.filter(f => f.sev === s).length}`).join(' · ') + '\n\n';
    for (const s of K.SEV_ORDER) for (const f of F.filter(x => x.sev === s)) {
      if (f.rule === 'dep') md += `- **[${K.SEV[s].label}]** مكتبة \`${f.dep.name}@${f.dep.version}\` (${f.dep.eco}) — ${f.vulns.map(v => v.id).join(', ')}${f.fixedAll ? ` — حدّث لـ ${f.fixedAll}` : ''}\n`;
      else { const r = ruleById(f.rule); md += `- **[${K.SEV[s].label}]** ${r.title} — \`${f.file}${f.line ? ':' + f.line : ''}\`${f.sx ? (f.sx.verdict === 'confirmed' ? ' (اتأكدت بمراجعة تانية)' : ' (محتاجة مراجعة بعينك)') + `\n  - المشكلة: ${f.sx.why}\n  - الهجوم: ${f.sx.attack}` : ''}\n  - الحل: ${f.sx ? f.sx.fix : r.fix}\n`; }
    }
    return md;
  }
  $('copyMd').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(markdown()); $('copyMd').textContent = 'اتنسخ ✓'; }
    catch (e) { $('copyMd').textContent = 'النسخ اترفض'; }
    setTimeout(() => { $('copyMd').textContent = 'انسخ التقرير'; }, 1800);
  });
  $('dlMd').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([markdown()], { type: 'text/markdown' }));
    a.download = `radar-${S.repo}-${S.sha.slice(0, 7)}.md`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  /* ---------- البداية ---------- */
  $('ver').textContent = `RADAR · قواعد نسخة ${K.VERSION} · ${K.RULES.length + K.FILE_RULES.length} قاعدة · بتتحدّث كل أسبوع`;
  const saved = store.get('radar.t');
  if (saved) {
    $('gateBtn').disabled = true; $('gateBtn').textContent = 'بنتأكد من التوكن…';
    signIn(saved, !!(function () { try { return localStorage.getItem('radar.t'); } catch (e) { return null; } })())
      .catch(err => { store.del('radar.t'); showErr('gateErr', err.message); })
      .finally(() => { $('gateBtn').disabled = false; $('gateBtn').textContent = 'دخول'; });
  }
}
