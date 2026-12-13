"""Read-only route and responsive smoke tests for a RUNNING LOCAL/STAGING app.
Manual staging login is required for the optional role tests; never use production accounts.
"""
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import os
base=os.getenv('MADRASA_TEST_ORIGIN','http://localhost:3000').rstrip('/')
url=urlparse(base)
assert url.scheme in ('http','https') and url.netloc and not url.path and not url.username
assert url.hostname in ('localhost','127.0.0.1') or os.getenv('MADRASA_CONFIRM_STAGING')=='yes', 'Only local or explicitly confirmed staging'
with sync_playwright() as p:
 b=p.chromium.launch(headless=not bool(os.getenv('MADRASA_MANUAL_LOGIN')),executable_path=os.getenv('CHROMIUM_PATH'))
 page=b.new_page(accept_downloads=True)
 for route in ['/','/about','/departments','/classes','/admission','/teachers','/notices','/gallery','/contact','/login','/register']:
  for width in [320,375,768,1440]:
   page.set_viewport_size({'width':width,'height':900});r=page.goto(base+route);assert r and r.status==200 and urlparse(page.url).path==route,(route,width);assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(route,width)
 print('PASS public routes and responsive widths')
 for route in ['/dashboard','/dashboard/students','/dashboard/accounts','/dashboard/finance','/dashboard/results/original']:
  page.goto(base+route);assert urlparse(page.url).path=='/login',route
 print('PASS anonymous protected pages')
 for route in ['/api/students','/api/finance','/api/results/marks','/api/notices','/api/hifz','/api/system-health']:
  r=page.request.post(base+route,data={},headers={'Origin':base});assert r.status==403,(route,r.status)
 print('PASS anonymous API guards')
 for width in [320,375,768,1440]:
  page.set_viewport_size({'width':width,'height':900});page.goto(base+'/login');assert page.locator('input[type=email]').is_visible();assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
 print('PASS actual login page responsive')
 if os.getenv('MADRASA_MANUAL_LOGIN'):
  role=os.getenv('MADRASA_TEST_ROLE','teacher');assert role in ('teacher','admin','super_admin')
  page.goto(base+'/login');input('Sign in using the STAGING account in Chromium, then press Enter here: ')
  page.goto(base+'/dashboard');assert urlparse(page.url).path=='/dashboard'
  allowed=['/dashboard/marks','/dashboard/results','/dashboard/results/database','/dashboard/hifz']
  if role!='teacher':allowed+=['/dashboard/students','/dashboard/students/new','/dashboard/teachers','/dashboard/classes','/dashboard/academic-years','/dashboard/promotion','/dashboard/exams','/dashboard/finance','/dashboard/finance/canteen','/dashboard/notices','/dashboard/whatsapp']
  if role=='super_admin':allowed+=['/dashboard/accounts']
  for route in allowed:
   for width in [375,1440]:
    page.set_viewport_size({'width':width,'height':900});r=page.goto(base+route);assert r.status==200 and urlparse(page.url).path==route,(route,page.url);assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(route,width)
  if role=='teacher':
   for route in ['/dashboard/students','/dashboard/finance','/dashboard/accounts']:
    page.goto(base+route);assert urlparse(page.url).path=='/dashboard',route
   for route in ['/api/students','/api/finance','/api/system-health']:
    assert page.request.post(base+route,data={},headers={'Origin':base}).status==403,route
  print('PASS role navigation and responsive routes for '+role)
  # Original generator uses synthetic form inputs, never saves to DB.
  response=page.goto(base+'/dashboard/results/original');assert response.status==200
  page.locator('#student-name').fill('Synthetic PDF Test')
  for i in range(page.locator('input[id^="obtained-"]').count()):
   page.locator(f'#obtained-{i}').fill('85');page.locator(f'#maximum-{i}').fill('95')
  page.get_by_role('button',name='পিডিএফ জেনারেট করুন').click()
  download_button=page.get_by_role('button',name='পিডিএফ ডাউনলোড করুন');download_button.wait_for(timeout=60000)
  with page.expect_download(timeout=15000) as download:download_button.click()
  data=download.value.path().read_bytes();assert data.startswith(b'%PDF-') and len(data)>2000
  print('PASS original generator PDF download (synthetic data, no DB mutation)')
  # Capture only in memory to test revoked session; never print/store cookie.
  session=next(c for c in page.context.cookies() if c['name']=='madrasa_session')
  assert session['httpOnly'];r=page.request.delete(base+'/api/session',headers={'Origin':base});assert r.ok
  page.context.add_cookies([session]);page.goto(base+'/dashboard');assert urlparse(page.url).path=='/login';page.context.clear_cookies();print('PASS logout and stale cookie denial')
 b.close()
