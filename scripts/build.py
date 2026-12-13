"""Build public/index.html from src/ templates and the prepared workbook data.

The core chart and module code (src/dashboard.html script and src/modules.js)
is kept intact; src/app.js adds the Overview, Production, Battery and Billing views.
"""
from pathlib import Path

root = Path(__file__).resolve().parents[1]
src = root / 'src'

legacy = (src / 'dashboard.html').read_text()
core = legacy[legacy.index('<script>') + len('<script>'):legacy.index('const report=')]
core = core.replace('const data=__DATA__, concepts=__CONCEPTS__;', 'const data=__DATA__;')
core = core.replace(
    "const low=fixedBounds?.[0]??Math.min(0,...values), max=fixedBounds?.[1]??Math.max(1,...values);",
    "const finite=values.filter(Number.isFinite);\n const low=fixedBounds?.[0]??Math.min(0,...finite), max=fixedBounds?.[1]??Math.max(1,...finite);")
core = core.replace("ctx.font='11px Helvetica, Arial'", "ctx.font='11px Inter, -apple-system, Helvetica, Arial'")
payload = (root / 'data/module-data.json').read_text().replace('<', '\\u003c')
core = core.replace('__DATA__', payload)
core += '\nconst studioData=' + (root / 'data/studio-data.json').read_text().replace('<', '\\u003c') + ';\n'

page = (src / 'shell.html').read_text()
for key, value in {
    '__CSS__': (src / 'app.css').read_text(),
    '__MODULES__': (src / 'modules.js').read_text(),
    '__APP__': (src / 'app.js').read_text(),
}.items():
    page = page.replace(key, value)
page = page.replace('__CORE__', core)

out = root / 'public/index.html'
out.write_text(page)
print(out, out.stat().st_size)
