# اختبار الواجهة كامل في متصفح حقيقي مع GitHub و OSV و Groq وهميين:  python3 dev/ui.py ../radar-lab
import json, os, base64, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
LAB = Path(sys.argv[1] if len(sys.argv) > 1 else '../radar-lab').resolve()
files = [p for p in LAB.rglob('*') if p.is_file() and '.git' not in p.parts]
blobs = {f'sha{i:04d}': p for i, p in enumerate(files)}
tree = [{'path': str(p.relative_to(LAB)), 'mode': '100644', 'type': 'blob', 'sha': s, 'size': p.stat().st_size} for s, p in blobs.items()]
calls = []
def gh(route):
    req = route.request; url = req.url.replace('https://api.github.com', ''); m = req.method
    calls.append((m, url, req.post_data))
    J = lambda o, st=200: route.fulfill(status=st, content_type='application/json', body=json.dumps(o))
    if url == '/user': return J({'login': 'malikelbialy', 'avatar_url': 'https://avatars.githubusercontent.com/u/1?v=4'})
    if url.startswith('/user/repos'): return J([{'full_name': 'malikelbialy/radar-lab', 'name': 'radar-lab', 'private': True, 'permissions': {'push': True}}, {'full_name': 'malikelbialy/cafe', 'name': 'cafe', 'private': False, 'permissions': {'push': True}}])
    if url == '/repos/malikelbialy/radar-lab': return J({'name': 'radar-lab', 'owner': {'login': 'malikelbialy'}, 'private': True, 'default_branch': 'main', 'permissions': {'push': True}})
    if url == '/repos/malikelbialy/notmine': return J({'name': 'notmine', 'owner': {'login': 'x'}, 'default_branch': 'main', 'permissions': {'push': False}})
    if '/commits/main' in url: return J({'sha': 'c0ffee1234567890', 'commit': {'tree': {'sha': 'tree1'}}})
    if '/branches/main' in url: return J({'name': 'main'})
    if '/git/trees/tree1' in url: return J({'tree': tree, 'truncated': False})
    mm = re.search(r'/git/blobs/(sha\d+)', url)
    if mm: return route.fulfill(status=200, content_type='application/octet-stream', body=blobs[mm.group(1)].read_bytes())
    if url.endswith('/git/ref/heads/main'): return J({'object': {'sha': 'c0ffee1234567890'}})
    if url.endswith('/git/refs') and m == 'POST': return J({'ref': 'x'}, 201)
    if url.endswith('/git/trees') and m == 'POST': return J({'sha': 'newtree'}, 201)
    if url.endswith('/git/commits') and m == 'POST': return J({'sha': 'beefcafe99887766'}, 201)
    if url.endswith('/git/refs/heads/main') and m == 'PATCH': return J({'object': {'sha': 'beefcafe99887766'}})
    return J({'message': 'Not Found'}, 404)
VULN = {'lodash': 'GHSA-p6mc-m468-83gw', 'marked': 'GHSA-xf5p-87ch-gxw2', 'jsonwebtoken': 'GHSA-27h2-hvpr-p74q'}
FIX = {'GHSA-p6mc-m468-83gw': ('lodash', '4.17.21', 'HIGH', 'Prototype Pollution in lodash'), 'GHSA-xf5p-87ch-gxw2': ('marked', '4.0.10', 'HIGH', 'Cross-site scripting in marked'), 'GHSA-27h2-hvpr-p74q': ('jsonwebtoken', '9.0.0', 'HIGH', 'jsonwebtoken insecure key retrieval')}
def osv(route):
    req = route.request
    if req.url.endswith('/querybatch'):
        q = json.loads(req.post_data)['queries']
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({'results': [{'vulns': [{'id': VULN[x['package']['name']]}]} if x['package']['name'] in VULN else {} for x in q]}))
    vid = req.url.rsplit('/', 1)[1]; n, fx, sev, summ = FIX[vid]
    return route.fulfill(status=200, content_type='application/json', body=json.dumps({'id': vid, 'summary': summ, 'database_specific': {'severity': sev}, 'affected': [{'package': {'name': n}, 'ranges': [{'events': [{'introduced': '0'}, {'fixed': fx}]}]}]}))
groq_calls = []; deep_calls = []
def groq(route):
    body = json.loads(route.request.post_data); groq_calls.append(body['model'])
    prompt = body['messages'][1]['content']
    R = lambda o: route.fulfill(status=200, content_type='application/json', body=json.dumps({'usage': {'total_tokens': 50}, 'choices': [{'message': {'content': json.dumps(o)}}]}))
    if 'Return {"findings"' in prompt:
        deep_calls.append('hunt')
        if len(deep_calls) == 1: return route.fulfill(status=429, headers={'retry-after': '1'}, content_type='application/json', body='{"error":{"message":"Rate limit reached on tokens per minute (TPM). Please try again in 1.2s."}}')
        fs = []
        m = re.search(r"^(\d+) \| (router\.post\('/coupons/redeem'.*)$", prompt, re.M)
        if m: fs = [{'type': 'business', 'file': 'server/src/routes/orders.js', 'line': int(m.group(1)), 'evidence': m.group(2), 'severity': 'high', 'why_ar': 'الكوبون مش مربوط بيوزر <img src=x onerror=alert(1)>', 'attack_ar': 'يجرب أكواد لحد ما يلاقي كوبون غيره', 'fix_ar': 'اربط الكوبون بصاحبه وحدد عدد المحاولات'},
                    {'type': 'business', 'file': 'server/src/routes/orders.js', 'line': 3, 'evidence': 'this line does not exist', 'severity': 'critical', 'why_ar': 'مخترعة'}]
        return R({'findings': fs})
    if 'Return {"verdicts"' in prompt:
        deep_calls.append('verify'); return R({'verdicts': [{'n': 1, 'verdict': 'confirmed', 'severity': 'high', 'note_ar': 'المسار كله ظاهر في الكود'}]})
    ln = int(re.search(r'Flagged line: (\d+)', prompt).group(1))
    code = re.search(r'^\s*' + str(ln) + r' \| (.*)$', prompt, re.M).group(1)
    res = {'start_line': ln, 'end_line': ln, 'replacement': code + ' // fixed by groq', 'explanation_ar': 'اتصلحت تجريبيًا'}
    return route.fulfill(status=200, content_type='application/json', body=json.dumps({'choices': [{'message': {'content': json.dumps(res)}}]}))
out = Path(__file__).resolve().parent / '.cache' / 'shots'; out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, vp in [('desk', {'width': 1280, 'height': 900}), ('phone', {'width': 390, 'height': 844})]:
        ctx = b.new_context(viewport=vp, color_scheme='light' if name == 'desk' else 'dark')
        pg = ctx.new_page(); errs = []
        pg.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.text))
        pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        ctx.route('https://api.github.com/**', gh); ctx.route('https://api.osv.dev/**', osv); ctx.route('https://api.groq.com/**', groq)
        ctx.route('https://fonts.googleapis.com/**', lambda r: r.abort()); ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
        ctx.route('https://avatars.githubusercontent.com/**', lambda r: r.fulfill(status=200, content_type='image/png', body=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')))
        pg.goto('' + (Path(__file__).resolve().parent.parent / 'index.html').as_uri() + '')
        pg.screenshot(path=str(out / f'{name}-0-gate.png'))
        pg.fill('#token', 'bad'); pg.click('#gateBtn'); pg.wait_for_timeout(200)
        print(name, 'bad token msg:', pg.inner_text('#gateErr'))
        pg.fill('#token', 'ghp_' + 'a' * 36); pg.click('#gateBtn')
        pg.wait_for_selector('#scanBox:not([hidden])')
        pg.screenshot(path=str(out / f'{name}-1-scan.png'))
        pg.fill('#repo', 'malikelbialy/notmine'); pg.click('#scanBtn'); pg.wait_for_selector('#scanErr:not([hidden])')
        print(name, 'notmine msg:', pg.inner_text('#scanErr'))
        pg.click('.chip[data-r="malikelbialy/radar-lab"]')
        pg.wait_for_selector('#report:not([hidden])', timeout=20000)
        pg.wait_for_timeout(300)
        print(name, 'headline:', pg.inner_text('#headline'), '| grade', pg.inner_text('#grade'), pg.inner_text('#scoreTxt'))
        print(name, 'groups:', pg.locator('.group').count(), '| dock:', pg.inner_text('#dock').replace('\n', ' '))
        pg.screenshot(path=str(out / f'{name}-2-report.png'))
        pg.screenshot(path=str(out / f'{name}-3-full.png'), full_page=True)
        n_ai = pg.locator('[data-ai]').count()
        pg.click('#deepBtn'); pg.wait_for_selector('#aiDlg[open]'); pg.click('#aiCancel')  # من غير مفتاح بيطلب المفتاح الأول
        pg.click('#aiBtn'); pg.wait_for_selector('#aiDlg[open]'); pg.fill('#aiKey', 'gsk_' + 'b' * 40); pg.click('#aiSave')
        deep_calls.clear()
        pg.click('#deepBtn'); pg.wait_for_selector('#deepDlg[open]'); pg.screenshot(path=str(out / f'{name}-6-deep-dialog.png'))
        print(name, 'deep plan:', pg.inner_text('#deepPlan p'))
        pg.click('#deepGo'); pg.wait_for_timeout(400); print(name, 'deep running:', pg.inner_text('#deepMsg'))
        pg.wait_for_selector('#deepClose:not([hidden])', timeout=30000)
        print(name, 'deep done:', pg.inner_text('#deepMsg'), '|', deep_calls)
        assert pg.locator('.deep').count() == 1 and pg.locator('.deep img').count() == 0 and pg.locator('.tag.sure').count() == 1, 'deep findings'
        pg.screenshot(path=str(out / f'{name}-6b-deep-bar.png')); pg.click('#deepShow'); assert pg.locator('.deep').is_visible(); pg.screenshot(path=str(out / f'{name}-7-deep.png'))
        assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal scroll'
        pg.click('#deepBtn'); pg.click('#deepGo'); pg.wait_for_selector('#deepClose:not([hidden])', timeout=30000)
        assert pg.locator('.deep').count() == 1, 'rerun must replace old deep findings'
        pg.locator('[data-ai]').first.click(); pg.wait_for_timeout(500)
        print(name, 'ai buttons', n_ai, '| after one:', pg.locator('.tag.ai').count(), 'groq fixes')
        print(name, 'aiAll:', pg.inner_text('#aiAll'))
        if name == 'desk':
            pg.click('#aiAll')
            for _ in range(240):
                pg.wait_for_timeout(500)
                if 'شغال' not in pg.inner_text('#aiAll'): break
            print(name, 'after all:', pg.locator('.tag.ai').count(), 'groq fixes; calls', len(groq_calls), groq_calls[:1])
        pg.screenshot(path=str(out / f'{name}-3b-ai.png'))
        pg.click('#openFix'); pg.wait_for_selector('#fixDlg[open]')
        pg.screenshot(path=str(out / f'{name}-4-dialog.png'))
        if name == 'desk':
            pg.click('#doFix'); pg.wait_for_selector('.okbox', timeout=10000)
            pg.screenshot(path=str(out / f'{name}-5-done.png'))
            tr = [c for c in calls if c[0] == 'POST' and c[1].endswith('/git/trees')][-1]
            body = json.loads(tr[2])
            print('commit files:', [t['path'] + (' DEL' if t.get('sha', 1) is None else '') for t in body['tree']])
            import subprocess, tempfile
            for t in body['tree']:
                if t['path'].endswith('.js') and 'content' in t:
                    fp = tempfile.mktemp(suffix='.js'); open(fp, 'w').write(t['content'])
                    r = subprocess.run(['node', '--check', fp], capture_output=True, text=True)
                    if r.returncode: print('SYNTAX FAIL', t['path'], r.stderr[:200])
            (Path(__file__).resolve().parent / '.cache' / 'committed.json').write_text(json.dumps(body, ensure_ascii=False, indent=1))
            print('backup ref:', [json.loads(c[2])['ref'] for c in calls if c[0] == 'POST' and c[1].endswith('/git/refs')])
        print(name, 'console errors:', errs)
        ctx.close()
    b.close()
