"""بيبني index.html (ملف واحد) من src/ — شغّله بعد أي تعديل: python3 build.py"""
import pathlib
d = pathlib.Path(__file__).parent
html = (d / 'src/index.html').read_text(encoding='utf-8')
for marker, f in (('/*ENGINE*/', 'src/engine.js'), ('/*STRIX*/', 'src/strix.js'), ('/*APP*/', 'src/app.js')):
    html = html.replace(marker, (d / f).read_text(encoding='utf-8').replace('</script', '<\\/script'))
(d / 'index.html').write_text(html, encoding='utf-8')
print('built index.html', len(html))
