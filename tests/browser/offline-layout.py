"""Real Chromium, local assets only. Layout fixture is not a Next.js render.
Requires Python playwright and Chromium; no real student data or credentials.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, mimetypes, tempfile
root=Path(__file__).resolve().parents[2]
css='\n'.join((root/'src/styles'/f).read_text() for f in ['global.css','dashboard.css','results.css','finance.css','communication.css','hifz.css'])
fixture='''<!doctype html><html lang="bn"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>CSS</style></head><body><div class="dash-shell"><aside class="dash-sidebar"><a class="dash-brand" href="#">আত্-তাইসির মাদ্রাসা</a><button class="dash-menu" aria-expanded="false" onclick="document.querySelector('.dash-nav').classList.toggle('open');this.setAttribute('aria-expanded',this.getAttribute('aria-expanded')==='false')">☰</button><nav class="dash-nav"><a href="#">শিক্ষার্থী ব্যবস্থাপনা</a><a href="#">Marks entry</a></nav></aside><div class="dash-main"><header class="dash-top"><div><strong>Dashboard</strong></div><div class="dash-profile"><div class="dash-avatar">M</div><div class="dash-profile-name"><strong>Long long long super administrator email address</strong><small>Super Admin</small></div><button class="locale-toggle">English</button><button class="btn p">লগআউট</button></div></header><main class="dash-content"><section class="dash-welcome"><div><h2>আসসালামু আলাইকুম, Mehedi</h2></div><a href="#">Student list</a></section><div class="dash-stats"><article class="dash-stat">মোট শিক্ষার্থী<strong>90</strong></article><article class="dash-stat">Active teachers<strong>7</strong></article></div><section class="dash-panel"><form class="dash-form"><fieldset><legend>Student registration</legend><div class="dash-form-grid"><label>Full name<input id="student" required></label><label>Birth date<input type="date"></label></div></fieldset><button class="dash-button primary">Save</button></form></section><section class="dash-panel result-module"><h2>Marks entry</h2><div class="marks-progress"><span>Entered 0/20</span><span>Highest 90</span></div><div class="result-scroll" tabindex="0"><table class="dash-table marks-simple"><thead><tr><th>Roll</th><th>Student</th><th>Score</th><th>Absent</th></tr></thead><tbody><tr><td>1</td><td>Sample student with long name<small class="marks-id">AT-001</small></td><td><input class="result-score" aria-label="Score"></td><td><label class="marks-absent"><input type="checkbox" aria-label="Absent"><span>Absent</span></label></td></tr></tbody></table></div><div class="marks-save"><span>Unsaved: 0</span><button class="dash-button primary">Save all changes</button></div></section><section class="dash-panel finance-module"><h2>Accounts</h2><div class="finance-scroll"><table class="finance-table"><tr><th>Student name</th><th>Invoice no</th><th>Fee type</th><th>Balance</th><th>Payment method</th></tr></table></div></section></main></div></div></body></html>'''.replace('CSS',css)
with sync_playwright() as p:
    executable=os.getenv('CHROMIUM_PATH')
    b=p.chromium.launch(executable_path=executable, args=['--no-sandbox','--disable-dev-shm-usage'] if executable else [])
    for width in [320,375,430,768,1024,1440]:
      for theme in ['light','dark']:
        page=b.new_page(viewport={'width':width,'height':900},color_scheme=theme)
        page.set_content(fixture)
        sizes=page.evaluate('''()=>({viewport:innerWidth,doc:document.documentElement.scrollWidth,field:document.querySelector('#student').getBoundingClientRect().height,score:document.querySelector('.result-score').getBoundingClientRect().height})''')
        assert sizes['doc']<=sizes['viewport']+1, (width,theme,sizes)
        assert sizes['field']>=44 and sizes['score']>=44,(width,theme,sizes)
        if width<=720:
          page.locator('.dash-menu').click();assert page.locator('.dash-nav').is_visible()
          page.locator('.dash-menu').click();assert not page.locator('.dash-nav').is_visible()
        page.close();print(f'PASS responsive fixture {width}px {theme}',flush=True)
    # Execute unchanged main bundle in an inline local fixture. No server navigation or external assets.
    page=b.new_page(viewport={'width':375,'height':850})
    assets=root/'public/result-generator/assets'
    style=next(assets.glob('index-*.css')).read_text()
    script=next(assets.glob('index-C*.js')).read_text()
    page.set_content('<!doctype html><html lang="bn"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+style+'</style></head><body><div id="root"></div></body></html>')
    page.add_script_tag(content=script,type='module')
    page.locator('#student-name').wait_for();page.locator('#student-name').fill('Sample Student')
    inputs=page.locator('input[id^="obtained-"]');assert inputs.count()>0
    for i in range(inputs.count()):inputs.nth(i).fill('85');page.locator(f'#maximum-{i}').fill('95')
    page.get_by_role('button',name='রেজাল্ট শিট তৈরি করুন').click();page.locator('#result-sheet').wait_for();assert 'Sample Student' in page.locator('#result-sheet').inner_text();assert 'A+' in page.locator('#result-sheet').inner_text()
    print('PASS original bundled generator: form, marks, result sheet',flush=True)
    print('SKIP PDF download: dynamic assets require a running origin; full browser test deferred',flush=True)
    page.evaluate('window.print=()=>{window.__printCalled=true}');page.get_by_role('button',name='রেজাল্ট প্রিন্ট করুন').click();page.wait_for_function('window.__printCalled===true');print('PASS original print handler invoked (not physical print)',flush=True)
    # Browser print-to-PDF smoke test, not the application's jsPDF download.
    printed=page.pdf(format='A4',prefer_css_page_size=True,print_background=True)
    assert printed.startswith(b'%PDF-') and len(printed)>2000
    print(f'PASS Chromium print-to-PDF bytes ({len(printed)}); visual fidelity and application download not verified',flush=True)
    b.close()
