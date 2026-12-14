"""Read-only public checks. Run against a local build, optionally with AXE_PATH."""
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

base = os.environ.get('MADRASA_TEST_ORIGIN', 'http://localhost:3000').rstrip('/')
assert urlparse(base).hostname in ['localhost','127.0.0.1']
routes = ['','about','admission','departments','teachers','classes','gallery','notices','contact','login','register','reset-password']
failures = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for theme, language in [('light','bn'),('dark','en'),('dark','bn'),('light','en')]:
        page = browser.new_page(color_scheme=theme)
        page.set_default_timeout(12000)
        page.context.add_cookies([dict(name='madrasa-language',value=language,url=base)])
        titles = set()
        for route in routes:
            response = page.goto(base+'/'+route,wait_until='domcontentloaded')
            assert response.status == 200, route
            page.locator('main h1').first.wait_for()
            page.wait_for_function('lang=>document.documentElement.lang===lang',arg=language)
            page.evaluate('document.fonts.ready')
            assert page.evaluate('document.documentElement.dataset.theme') == theme
            titles.add(page.title())
            for w in (320,360,375,390,430,768,1024,1200,1280,1440,1920):
                page.set_viewport_size(dict(width=w,height=820))
                overflow = page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
                if overflow>1:
                    failures.append((route,language,w,overflow))
            if not route:
                print(theme, 'local navigation response ms',page.evaluate("Math.round(performance.getEntriesByType('navigation')[0].responseStart)"))
                page.set_viewport_size(dict(width=375,height=812))
                menu = page.locator('.menu-toggle')
                menu.click()
                assert menu.get_attribute('aria-expanded')=='true'
                group = page.locator('.nav-group summary').first
                group.press('Enter')
                assert page.locator('.nav-group').first.evaluate('el=>el.open')
                group.press('Escape')
                assert not page.locator('.nav-group').first.evaluate('el=>el.open')
                menu.press('Escape')
                assert menu.get_attribute('aria-expanded')=='false'
                assert page.locator('.hero .ar').evaluate("e=>getComputedStyle(e).direction==='rtl' && getComputedStyle(e).textAlign==='left'")
            if os.getenv('AXE_PATH'):
                page.add_script_tag(path=os.environ['AXE_PATH'])
                errors=page.evaluate("""async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>[v.id,v.nodes[0].target])""")
                if errors: failures.append((theme,route,errors))
        assert len(titles)==len(routes),titles
        page.close()
        print('checked',theme,language,len(routes),'pages',flush=True)
    browser.close()
print('failures', failures)
assert not failures
