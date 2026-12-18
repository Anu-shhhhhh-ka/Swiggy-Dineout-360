"""Live features end-to-end: real AI path (mock OpenAI-compatible provider) and real Plan Together across
separate browser contexts (organiser phone + friends' phones) through the local Supabase stand-in.

  node supabase/dev/local-supabase.mjs &
  node tests/mock_llm.mjs &
  VITE_SUPABASE_URL=http://localhost:54321 VITE_SUPABASE_ANON_KEY=local-anon-key npx vite build --outDir dist-test
  AI_BASE_URL=http://localhost:9911 AI_API_KEY=test AI_MODEL=mock DIST=dist-test node server/index.mjs &
  python3 tests/acceptance_live.py
"""
import asyncio, json, os, sys, urllib.request
from playwright.async_api import async_playwright
APP = os.environ.get('APP', 'http://localhost:8787'); SB = os.environ.get('SB', 'http://localhost:54321')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome'); SHOTS = os.environ.get('SHOTS', '/tmp')
results = []; errors = []
def check(name, ok, detail=''):
    results.append(ok); print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail and not ok else ''))
def rpc(fn, body):
    req = urllib.request.Request(f'{SB}/rest/v1/rpc/{fn}', data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'apikey': 'local-anon-key', 'Authorization': 'Bearer local-anon-key'})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read() or 'null')
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or 'null')
async def until(fn, timeout=8.0):
    t = 0
    while t < timeout:
        v = await fn()
        if v: return v
        await asyncio.sleep(0.5); t += 0.5
    return await fn()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        A = await b.new_context(viewport={'width': 390, 'height': 844}); pa = await A.new_page(); pa.on('pageerror', lambda e: errors.append(f'A: {e}'))
        await pa.goto(APP + '/#/customer'); await pa.wait_for_timeout(800)
        # ---- live AI ----
        await pa.click('.cp-nav button:has-text("Dineout")'); await pa.click('.ai-input'); await pa.wait_for_timeout(600)
        hdr = await pa.locator('.screen').first.inner_text()
        check('AI header says Live AI with the provider name', 'Live AI • custom' in hdr, hdr[:120])
        await pa.fill('input[aria-label=Message]', 'hey, four of us want something nice tonight'); await pa.press('input[aria-label=Message]', 'Enter')
        await pa.wait_for_selector('text=MOCK-LLM', timeout=10000)
        txt = await pa.locator('.phone-scroll').inner_text()
        check('free-text question answered by the live model (via server, key never in browser)', 'MOCK-LLM: I looked at 20 restaurants' in txt)
        check('reply is labelled as live AI, with cards computed by the app', 'Live AI reply' in txt and await pa.locator('.rec').count() >= 1)
        leak = await pa.evaluate("async () => JSON.stringify(localStorage) + document.documentElement.outerHTML + JSON.stringify(await (await fetch('/api/health')).json())")
        check('the AI key never reaches the browser (page, storage, health endpoint)', 'sk-mock-SECRET' not in leak)
        await pa.fill('input[aria-label=Message]', 'FAILNOW four of us italian by 8 pm'); await pa.press('input[aria-label=Message]', 'Enter'); await pa.wait_for_timeout(2500)
        check('if every provider fails, the offline planner answers and says so', 'Live AI unavailable' in await pa.locator('.phone-scroll').inner_text())
        await pa.screenshot(path=f'{SHOTS}/live_ai.png')
        # ---- organiser creates a real invite link ----
        await pa.evaluate("() => { const a = window.__dineout.act; a.draft({ restaurantId: 'r1', time: '20:00' }); a.setGuestCount(4); a.go('guests'); }"); await pa.wait_for_timeout(300)
        await pa.click('.modecard:has-text("Plan Together")'); await pa.click('.sticky-cta button'); await pa.wait_for_timeout(300)
        await pa.click('text=Create invite link'); await pa.wait_for_selector('[data-testid=invite-url]:has-text("#/join/")', timeout=6000)
        url = await pa.locator('[data-testid=invite-url]').inner_text(); code = url.split('#/join/')[1]
        check('organiser gets a real invite link with an unguessable code', len(code) == 10 and url.startswith(APP), url)
        check('simulation controls are hidden once the plan is live', await pa.locator('text=Simulate friends responding').count() == 0 and await pa.locator('.viewerbar').count() == 0)
        await pa.screenshot(path=f'{SHOTS}/live_invite.png')
        # ---- friend Riya on her own phone ----
        B = await b.new_context(viewport={'width': 390, 'height': 844}); pb = await B.new_page(); pb.on('pageerror', lambda e: errors.append(f'B: {e}'))
        await pb.goto(url); await pb.wait_for_selector('text=Which one is you?', timeout=8000)
        check('friend opens the link without any account', await pb.locator('text=invited you to plan dinner').count() == 1)
        await pb.click('.modecard:has-text("Riya")'); await pb.click('text=Join the plan'); await pb.wait_for_selector('text=Hi Riya', timeout=6000)
        await pb.click('[data-testid=vote-r1]'); await pb.wait_for_timeout(400)
        await pb.select_option('label:has-text("Diet") select', 'veg'); await pb.wait_for_timeout(400)
        await pb.screenshot(path=f'{SHOTS}/live_friend_vote.png')
        got = await until(lambda: pa.evaluate("() => { const p = window.__dineout.getState().group.participants.find(x => x.id === 'p2'); return p.joined && p.vote === 'r1' && p.diet === 'veg' }"), 12)
        dbg = await pa.evaluate("() => JSON.stringify(window.__dineout.getState().group.participants.find(x => x.id === 'p2'))")
        check('organiser phone receives Riya’s join, vote and diet live', got, dbg + ' remote=' + json.dumps([x for x in rpc('plan_get', {'p_code': code})[1]['state']['group']['participants'] if x['id'] == 'p2']))
        # Another phone can't take Riya again; someone not on the list can add themselves
        C = await b.new_context(viewport={'width': 390, 'height': 844}); pc = await C.new_page(); pc.on('pageerror', lambda e: errors.append(f'C: {e}'))
        await pc.goto(url); await pc.wait_for_selector('text=Which one is you?')
        check('a claimed guest is no longer offered to other phones', await pc.locator('.modecard:has-text("Riya")').count() == 0)
        await pc.click('text=I’m not on the list'); await pc.fill('input[placeholder="e.g. Riya"]', 'Meera'); await pc.click('text=Join the plan'); await pc.wait_for_selector('text=Hi Meera', timeout=6000)
        got = await until(lambda: pa.evaluate("() => window.__dineout.getState().group.participants.some(p => p.name === 'Meera' && p.joined)"))
        check('a friend not on the list can add themselves; organiser sees them', got)
        # Organiser books; friends see it
        await pa.evaluate("() => { const a = window.__dineout.act; a.confirmReservation('DEMO-LIVE1', 'Flat 20% off on food bill'); a.go('confirmed'); }")
        got = await until(lambda: pb.locator('text=Table booked').count())
        check('friends see the booking appear', got)
        # Riya proposes a dish; organiser approves; Riya sees it approved
        await pb.click('.seg button:has-text("Food")'); await pb.click('button[aria-label="Propose Tiramisu"]'); await pb.wait_for_timeout(500)
        got = await until(lambda: pa.evaluate("() => window.__dineout.getState().cart.find(l => l.proposedBy === 'p2' && l.itemId === 'r1-m11')?.id || null"))
        check('organiser receives Riya’s dish proposal', bool(got))
        await pa.evaluate(f"() => window.__dineout.act.approveLine('{got}', true)")
        ok = await until(lambda: pb.evaluate("() => !document.body.innerText.includes('waiting for approval') && document.body.innerText.includes('Tiramisu')"))
        check('Riya sees her dish approved by the organiser', ok)
        await pb.click('.seg button:has-text("My share")'); await pb.wait_for_timeout(300)
        share = await pb.locator('[data-testid=my-share]').inner_text()
        check('Riya sees her own share computed from the shared plan', '₹' in share, share[:120])
        await pb.fill('input[aria-label="My outing limit in rupees"]', '321'); await pb.click('.pguard button:has-text("Set")'); await pb.wait_for_timeout(3500)
        st, plan = rpc('plan_get', {'p_code': code})
        check('Riya’s private budget never reaches the shared plan', '321' not in json.dumps(plan) and '"limit"' not in json.dumps(plan))
        check('…nor the organiser’s phone', '321' not in await pa.evaluate("() => JSON.stringify(localStorage)"))
        await pb.screenshot(path=f'{SHOTS}/live_friend_share.png')
        # ---- server-side rules ----
        m = await pb.evaluate(f"() => JSON.parse(localStorage.getItem('d360.member.{code}'))")
        s1, r1 = rpc('plan_update', {'p_code': code, 'p_key': m['key'], 'p_state': {'group': {'participants': []}}, 'p_base_version': 1})
        check('a friend’s key cannot rewrite the plan (organiser-only)', s1 in (401, 403), f'{s1} {r1}')
        s2, r2 = rpc('plan_member_op', {'p_code': code, 'p_participant': 'p3', 'p_key': m['key'], 'p_op': {'type': 'vote', 'restaurantId': 'r2'}})
        check('a friend cannot act as another guest', s2 in (401, 403), f'{s2} {r2}')
        s3, r3 = rpc('plan_get', {'p_code': 'ZZZZZZZZZZ'})
        check('an unknown code returns not found', s3 == 404, f'{s3}')
        s4, r4 = rpc('plan_member_op', {'p_code': code, 'p_participant': m['pid'], 'p_key': m['key'], 'p_op': {'type': 'propose', 'itemId': 'x; drop table', 'qty': 1}})
        check('malformed member operations are rejected', s4 == 400, f'{s4}')
        check('no page errors on any phone', not errors, ' | '.join(errors[:3]))
        await b.close()
    print(f"\n{sum(results)} passed, {len(results) - sum(results)} failed"); sys.exit(0 if all(results) else 1)
asyncio.run(main())
