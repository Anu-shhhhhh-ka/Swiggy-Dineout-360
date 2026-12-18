"""End-to-end acceptance tests for the research workflow (brief section 12).

Runs real browsers against the built app and the local research backend (supabase/dev/local-supabase.mjs,
which executes the real migration in embedded Postgres).

  node supabase/dev/local-supabase.mjs &                       # :54321, fresh DB
  VITE_SUPABASE_URL=http://localhost:54321 VITE_SUPABASE_ANON_KEY=local-anon-key npx vite build --outDir dist-test
  npx vite preview --outDir dist-test --port 4180 &
  python3 tests/acceptance.py
"""
import asyncio, json, os, sys, urllib.request
from playwright.async_api import async_playwright

APP = os.environ.get('APP', 'http://localhost:4180')
SB = os.environ.get('SB', 'http://localhost:54321')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
SHOTS = os.environ.get('SHOTS', '/tmp')
results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok), detail)); print(('PASS ' if ok else 'FAIL ') + name + (f' — {detail}' if detail else ''))

def rpc(fn, body, token='local-anon-key'):
    req = urllib.request.Request(f'{SB}/rest/v1/rpc/{fn}', data=json.dumps(body).encode(), method='POST',
        headers={'apikey': 'local-anon-key', 'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read() or b'null')
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'null')

async def onboard(page, need=True):
    await page.goto(APP + '/test'); await page.wait_for_selector('text=Help shape the future of dining out on campus.')
    await page.click('text=I agree — take part')
    if need: await page.click('.opt-btn >> nth=0'); await page.click('.chip:has-text("UG, 3rd year+")'); await page.click('button:has-text("Continue")')
    else: await page.click('button:has-text("Skip")')
    await page.click('text=Start challenge'); await page.wait_for_timeout(400)

async def admin_login(page, email):
    await page.goto(APP + '/research-admin'); await page.fill('input[type=email]', email)
    await page.click('text=Email me a sign-in code'); await page.fill('input[autocomplete=one-time-code]', '123456'); await page.click('button:has-text("Sign in")')
    await page.wait_for_timeout(1500)

async def kpi(page, label):
    return (await page.locator(f'.kpi:has-text("{label}") .v').first.inner_text()).strip()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        errors = []
        def ctx_errors(pg, tag): pg.on('pageerror', lambda e: errors.append(f'{tag}: {e}'))

        # 12. Empty database → genuine empty state
        adm = await b.new_context(viewport={'width': 1440, 'height': 900}); ap = await adm.new_page(); ctx_errors(ap, 'admin')
        await admin_login(ap, 'admin@iitb.ac.in')
        check('12 empty DB shows "No research data collected yet"', await ap.locator('text=No research data collected yet').count() == 1)
        await ap.screenshot(path=f'{SHOTS}/acc_admin_empty.png')

        # 1–3. Two students in separate browsers; A completes, B abandons
        A = await b.new_context(viewport={'width': 390, 'height': 844}); pa = await A.new_page(); ctx_errors(pa, 'A')
        B = await b.new_context(viewport={'width': 390, 'height': 844}); pb = await B.new_page(); ctx_errors(pb, 'B')
        await onboard(pa, need=True); await onboard(pb, need=False)
        await pa.screenshot(path=f'{SHOTS}/acc_A_start.png')

        # A: discover Pasta Republic (Restaurant B for test 9), book, ride, preorder
        await pa.click('.cp-nav button:has-text("Dineout")'); await pa.wait_for_timeout(300)
        await pa.click('.rcard:has-text("Pasta Republic") .name'); await pa.wait_for_timeout(300)
        await pa.click('.sticky-cta button:has-text("Book a table")'); await pa.wait_for_timeout(300)
        await pa.click('.sticky-cta button:has-text("Continue to booking")'); await pa.wait_for_timeout(300)
        await pa.click('.slot:not([disabled]) >> nth=3'); await pa.click('text=Review & reserve'); await pa.click('text=Confirm demo reservation'); await pa.wait_for_timeout(500)
        await pa.click('text=Plan your journey'); await pa.wait_for_timeout(300)
        await pa.click('.ride:not([disabled]) >> nth=1'); await pa.click('.sticky-cta .btn:not(.soft)'); await pa.wait_for_timeout(400)
        await pa.click('text=Yes, preorder'); await pa.click('.add:not([disabled]) >> nth=0'); await pa.click('.sheet .chip:has-text("Just me")'); await pa.click('.sheet .btn:has-text("Add item")'); await pa.wait_for_timeout(200)
        await pa.click('text=Review Pre-order'); await pa.click('text=Confirm Pre-order'); await pa.wait_for_timeout(2000)
        await pa.wait_for_selector('text=Nice — challenge complete!', timeout=6000)
        await pa.click('.rate:has-text("5")'); await pa.click('.chip:has-text("Meal preordering")'); await pa.fill('textarea', 'Show the total per person earlier')
        await pa.click('text=Submit feedback'); await pa.wait_for_selector('text=Thank you!', timeout=6000)
        await pa.screenshot(path=f'{SHOTS}/acc_A_thanks.png'); await pa.click('text=Keep exploring')
        # v4: A opens Split Smart and switches to an equal split (privacy-safe events, no amounts)
        await pa.evaluate("() => window.__dineout.act.go('split')"); await pa.wait_for_timeout(400)
        await pa.click('.seg button:has-text("Equal")'); await pa.wait_for_timeout(300)
        await pa.click('text=Copy reminders'); await pa.wait_for_timeout(300)

        # B: uses AI once, then stops the challenge and rates 2
        await pb.click('.ai-input'); await pb.wait_for_timeout(300)
        secret = 'my friend Rahul has 450 rupees'
        await pb.fill('input[aria-label=Message]', secret); await pb.press('input[aria-label=Message]', 'Enter'); await pb.wait_for_timeout(1200)
        await pb.click('.taskbar button[aria-expanded]'); await pb.click('text=Stop challenge')
        await pb.wait_for_selector('text=Before you go', timeout=4000)
        await pb.click('.rate:has-text("2")'); await pb.click('.chip:has-text("Too many steps")'); await pb.click('text=Submit feedback'); await pb.wait_for_selector('text=Thank you!', timeout=6000)
        await pb.wait_for_timeout(3500)  # let queued events flush

        # 11. Team/internal session must not count
        T = await b.new_context(viewport={'width': 390, 'height': 844}); pt = await T.new_page()
        await pt.goto(APP + '/test?team=1'); await pt.click('text=I agree — take part'); await pt.click('button:has-text("Skip")'); await pt.click('text=Start challenge'); await pt.wait_for_timeout(3500)
        S = await b.new_context(viewport={'width': 1440, 'height': 900}); ps = await S.new_page()
        await ps.goto(APP + '/#/demo'); await ps.wait_for_timeout(500); await ps.click('text=Start 2-min walkthrough'); await ps.wait_for_timeout(5000)

        # 4–6. Admin sees 2 starts, 1 completion, both ratings, mean 3.5
        await ap.reload(); await ap.wait_for_timeout(1500)
        started, completed, useful = await kpi(ap, 'Started tests'), await kpi(ap, 'Completed tests'), await kpi(ap, 'Average usefulness')
        check('4 dashboard records two starts', started == '2', started)
        check('4 dashboard records one completion', completed == '1', completed)
        check('6 average usefulness = 3.50 from 5 and 2', useful.startswith('3.50'), useful)
        await ap.click('text=Need & feedback'); await ap.wait_for_timeout(300)
        check('5–6 both responses visible (n = 2)', await ap.locator('text=n = 2 • mean 3.50').count() == 1)
        check('open text feedback shown', await ap.locator('text=Show the total per person earlier').count() >= 1)
        await ap.screenshot(path=f'{SHOTS}/acc_admin_feedback.png', full_page=True)
        await ap.click('text=Overview'); await ap.wait_for_timeout(200); await ap.screenshot(path=f'{SHOTS}/acc_admin_overview.png', full_page=True)
        await ap.click('text=Product funnel'); await ap.wait_for_timeout(200); await ap.screenshot(path=f'{SHOTS}/acc_admin_funnel.png', full_page=True)
        await ap.click('text=Say vs do'); await ap.wait_for_timeout(200); await ap.screenshot(path=f'{SHOTS}/acc_admin_saydo.png', full_page=True)
        await ap.click('text=Findings & export'); await ap.wait_for_timeout(200); await ap.screenshot(path=f'{SHOTS}/acc_admin_findings.png', full_page=True)
        check('findings are computed (booking-step statement present)', await ap.locator('text=of consented test starters completed the restaurant booking step').count() == 1)

        # 8. Reload keeps data (persisted server-side; admin session persisted)
        await ap.reload(); await ap.wait_for_timeout(1500)
        check('8 reload keeps collected research', (await kpi(ap, 'Started tests')) == '2')

        # 7. Unauthorised access
        code, body = rpc('admin_research_data', {})
        check('7 anonymous API call to admin data is refused', code in (401, 403) and 'permission denied' in json.dumps(body), f'{code} {body}')
        N = await b.new_context(); pn = await N.new_page()
        await admin_login(pn, 'member@example.com')
        check('7 signed-in non-admin is denied in the UI', await pn.locator('text=not on the research-admin allowlist').count() == 1)
        tok = await pn.evaluate("() => JSON.parse(localStorage.getItem('d360-admin-auth') || '{}').access_token || ''")
        code2, body2 = rpc('admin_research_data', {}, tok) if tok else (0, 'no token')
        check('7 non-admin token cannot query analytics via the API', code2 in (401, 403) and 'not authorised' in json.dumps(body2), f'{code2} {body2}')
        anon = await N.new_page(); await anon.goto(APP + '/research-admin'); await anon.wait_for_timeout(300)

        # Privacy: the AI text never reaches the database
        status, data = rpc('admin_research_data', {}, await ap.evaluate("() => JSON.parse(localStorage.getItem('d360-admin-auth')).access_token"))
        raw = json.dumps(data)
        check('AI query text is not stored', secret not in raw and 'Rahul' not in raw)
        check('11 internal (team) and studio sessions excluded', len({s['session_id'] for s in data['sessions']}) == 2, f"{len(data['sessions'])} sessions")
        names = sorted({e['event_name'] for e in data['events']})
        print('   events seen:', ', '.join(names))
        v4 = ['organiser_mode_selected', 'dish_allocation_changed', 'split_mode_selected', 'bill_split_viewed', 'payment_summary_shared']
        check('v4 events recorded (organiser mode, allocation, split, share)', all(n in names for n in v4), ', '.join(n for n in v4 if n not in names))
        bad = [e for e in data['events'] if set((e.get('props') or {}).keys()) & {'budget', 'limit', 'amount', 'total', 'estimate', 'gap', 'paid'}]
        check('no money or budget values in any stored event', not bad, json.dumps(bad[:2]))

        # 9. Booking for Restaurant B (Pasta Republic, r2) appears only in r2's partner console
        st = await pa.evaluate("() => JSON.parse(localStorage.getItem('dineout360.v4'))")
        res = next(r for r in st['reservations'] if r['id'] == st['activeResId'])
        tid = next(t['id'] for t in st['tickets'] if t['reservationId'] == st['activeResId'])
        check('9 preorder routed to the booked restaurant', res['restaurantId'] == 'r2', res['restaurantId'])
        pp = await A.new_page(); ctx_errors(pp, 'partner')
        await pp.goto(APP + '/partner'); await pp.select_option('select', 'r2'); await pp.fill('input[placeholder="PASTA-DEMO"]', 'PASTA-DEMO'); await pp.click('text=Open console'); await pp.wait_for_timeout(800)
        check('9 Restaurant B console shows the ticket', await pp.locator(f'text={tid}').count() >= 1)
        await pp.screenshot(path=f'{SHOTS}/acc_partner_r2.png', full_page=True)
        await pp.click('text=Sign out'); await pp.select_option('select', 'r1'); await pp.fill('input[placeholder="TRATTORIA-DEMO"]', 'TRATTORIA-DEMO'); await pp.click('text=Open console'); await pp.wait_for_timeout(800)
        check('9 Restaurant A console does not show it', await pp.locator(f'text={tid}').count() == 0)
        check('partner console shows no research data', await pp.locator('text=Average usefulness').count() == 0)

        # 10. ETA delay updates the right restaurant and the customer journey
        await pa.evaluate("() => window.__dineout.act.go('live')"); await pa.wait_for_timeout(500)
        await pa.click('button:has-text("Simulate 12-minute traffic delay") >> nth=0'); await pa.wait_for_timeout(800)
        st2 = await pa.evaluate("() => JSON.parse(localStorage.getItem('dineout360.v4'))")
        eta_alerts = [a for a in st2['alerts'] if a['id'].startswith('eta-') and not a['id'].startswith('eta-c-')]
        check('10 delay alert goes to Restaurant B only', eta_alerts and all(a.get('restaurantId') == 'r2' for a in eta_alerts), json.dumps([a.get('restaurantId') for a in eta_alerts]))
        check('10 customer journey shows the new ETA', await pa.locator('text=Your ETA has shifted').count() >= 1)
        await pp.click('text=Sign out'); await pp.select_option('select', 'r2'); await pp.fill('input[placeholder="PASTA-DEMO"]', 'PASTA-DEMO'); await pp.click('text=Open console'); await pp.wait_for_timeout(600)
        check('10 Restaurant B console receives the delay alert', await pp.locator('text=customer arrival delayed by 12 min').count() >= 1)
        await pa.screenshot(path=f'{SHOTS}/acc_A_delay.png')
        await pa.wait_for_timeout(3000)
        status, data2 = rpc('admin_research_data', {}, await ap.evaluate("() => JSON.parse(localStorage.getItem('d360-admin-auth')).access_token"))
        n2 = sorted({e['event_name'] for e in data2['events']})
        check('delay + schedule events recorded', 'eta_delay_simulated' in n2 and 'kitchen_schedule_updated' in n2 and 'restaurant_preorder_accepted' in n2, ', '.join(n2))

        check('no page errors', not errors, '; '.join(errors[:3]))
        await b.close()
    print(f"\n{sum(ok for _, ok, _ in results)} passed, {sum(not ok for _, ok, _ in results)} failed")
    sys.exit(0 if all(ok for _, ok, _ in results) else 1)

asyncio.run(main())
