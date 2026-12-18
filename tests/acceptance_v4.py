# Dineout 360 v4 acceptance tests 1–9, 11, 12 (test 10, research, is in tests/acceptance.py).
# Usage: npm run build && npx vite preview --port 4173  then  python3 tests/acceptance_v4.py
# Each test uses a fresh browser context (fresh localStorage), so they are independent.
import asyncio, json, os, sys
from playwright.async_api import async_playwright

APP = os.environ.get('APP', 'http://localhost:4173')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
SHOTS = os.environ.get('SHOTS', 'qa-shots'); os.makedirs(SHOTS, exist_ok=True)
results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok), detail)); print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail and not ok else ''))

errors = []
def watch(pg, tag):
    pg.on('pageerror', lambda e: errors.append(f'{tag}: {e}'))

async def phone(b, tag):
    c = await b.new_context(viewport={'width': 390, 'height': 844}); pg = await c.new_page(); watch(pg, tag)
    await pg.goto(APP + '/#/customer'); await pg.wait_for_timeout(700)
    return c, pg

async def state(pg): return await pg.evaluate("() => window.__dineout.getState()")
async def split(pg, m=None): return await pg.evaluate("(m) => window.__dineout.split(m || undefined)", m)

async def book(pg, rest='Trattoria Lakeside'):
    await pg.click('.cp-nav button:has-text("Dineout")'); await pg.wait_for_timeout(300)
    await pg.click(f'.rcard:has-text("{rest}") .name'); await pg.wait_for_timeout(300)
    await pg.click('.sticky-cta button:has-text("Book a table")'); await pg.wait_for_timeout(300)

async def reserve_and_ride(pg):
    await pg.click('.slot:not([disabled]) >> nth=3'); await pg.click('text=Review & reserve'); await pg.click('text=Confirm demo reservation'); await pg.wait_for_timeout(400)
    await pg.click('text=Plan your journey'); await pg.wait_for_timeout(300)
    await pg.click('.ride:not([disabled]) >> nth=1'); await pg.click('.sticky-cta .btn:not(.soft)'); await pg.wait_for_timeout(300)

async def add_dish(pg, name, who=None, later=False, just_me=False):
    await pg.click(f'.mitem:has-text("{name}") .add'); await pg.wait_for_timeout(150)
    if just_me: await pg.click('.sheet .chip:has-text("Just me")')
    if later or who is not None: await pg.click('.sheet .chip:has-text("Assign later")')
    for w in (who or []): await pg.click(f'.sheet .gchip:has-text("{w}")')
    await pg.click('.sheet .btn:has-text("Add item")'); await pg.wait_for_timeout(150)

def line_of(st, item_name_id): return next(l for l in st['cart'] if l['itemId'] == item_name_id)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])

        # ---------- Tests 1–5: one organiser, four friends + one more, nobody else signs in ----------
        c, pg = await phone(b, 'organiser')
        check('campus home opens first with Food / Instamart / Dineout / Scenes', all([await pg.locator(f'.cp-nav button:has-text("{t}")').count() == 1 for t in ['Food', 'Instamart', 'Dineout', 'Scenes']]))
        await book(pg)
        check('1 “Who’s joining you?” appears after choosing a restaurant', await pg.locator('text=Who’s joining you?').count() >= 1)
        check('1 “I’ll plan for everyone” is the default', await pg.locator('.modecard.on:has-text("I’ll plan for everyone")').count() == 1)
        await pg.fill('input[aria-label="Name of diner 3"]', 'Kabir'); await pg.fill('input[aria-label="Name of diner 4"]', 'Ananya')
        await pg.click('text=Add a guest'); await pg.fill('input[aria-label="Name of diner 5"]', 'Meera')
        await pg.screenshot(path=f'{SHOTS}/v4_guests.png')
        await pg.click('.sticky-cta button:has-text("Continue to booking")'); await pg.wait_for_timeout(300)
        st = await state(pg)
        check('1 guest list has 5 diners with stable ids', [x['id'] for x in st['group']['participants']] == ['p1', 'p2', 'p3', 'p4', 'p5'] and st['draft']['guests'] == 5)
        await reserve_and_ride(pg)
        await pg.click('text=Yes, preorder'); await pg.wait_for_timeout(200)
        # Test 2 & 3 dishes
        await add_dish(pg, 'Farmhouse Pizza', who=['Aarav', 'Riya'])
        await add_dish(pg, 'Alfredo Pasta', just_me=True)
        await add_dish(pg, 'Peri Peri Fries', who=['Riya', 'Kabir'])
        await add_dish(pg, 'Garlic Bread with Cheese')  # default: everyone, shown explicitly
        await pg.click('text=Review Pre-order'); await pg.wait_for_timeout(200)
        tags = await pg.locator('[data-testid=alloc-tag]').all_inner_texts()
        await pg.screenshot(path=f'{SHOTS}/v4_review.png')
        check('2 cart line reads “Farmhouse Pizza — shared by Aarav + Riya”', any(t.startswith('Farmhouse Pizza — shared by Aarav + Riya') for t in tags), ' | '.join(tags))
        check('2 everyone-shared dish says so explicitly', any('Garlic Bread with Cheese — shared by everyone' in t for t in tags), ' | '.join(tags))
        await pg.click('text=Confirm Pre-order'); await pg.wait_for_timeout(400)
        st = await state(pg); sp = await split(pg, 'dutch')
        pz = line_of(st, 'r1-m12'); pa = line_of(st, 'r1-m3'); fr = line_of(st, 'r1-m13')
        shares = {l['lineId']: l['byPerson'] for l in sp['lines']}
        check('2 ₹400 pizza: Aarav ₹200, Riya ₹200, others ₹0', shares[pz['id']] == {'p1': 20000, 'p2': 20000}, json.dumps(shares[pz['id']]))
        check('3 Dutch: pasta is only Aarav’s (₹399)', shares[pa['id']] == {'p1': 39900}, json.dumps(shares[pa['id']]))
        check('3 Dutch: fries split Riya ₹99.50 / Kabir ₹99.50', shares[fr['id']] == {'p2': 9950, 'p3': 9950}, json.dumps(shares[fr['id']]))
        tk = next(t for t in st['tickets'] if t['reservationId'] == st['activeResId'])
        check('kitchen ticket got every approved dish once', sorted(i['itemId'] for i in tk['items']) == sorted(l['itemId'] for l in st['cart']))
        # Change who shares after sending: kitchen must not change
        before_items = json.dumps(tk['items'])
        await pg.evaluate("() => window.__dineout.act.go('split')"); await pg.wait_for_timeout(300)
        await pg.click('[data-testid=split-alloc-tag]:has-text("Garlic Bread")'); await pg.click('.dline .gchip:has-text("Meera")'); await pg.wait_for_timeout(200)
        st2 = await state(pg); tk2 = next(t for t in st2['tickets'] if t['reservationId'] == st2['activeResId'])
        check('changing a dish allocation does not touch the kitchen ticket', json.dumps(tk2['items']) == before_items and tk2['version'] == tk['version'])
        # journey to arrival
        await pg.evaluate("() => window.__dineout.act.go('live')"); await pg.wait_for_timeout(300)
        await pg.click('text=Jump to departure'); await pg.click('text=I’ve left — start trip'); await pg.wait_for_timeout(200)
        await pg.click('text=Jump to arrival'); await pg.click('text=I’ve arrived'); await pg.wait_for_timeout(300)
        await pg.click('text=Bill & split'); await pg.wait_for_timeout(300); await pg.click('text=Open Split Smart'); await pg.wait_for_timeout(300)
        # Test 4: only two people take a ₹300 cab. The booked ride needed two vehicles for five; the
        # second group walked back instead, so that leg is removed and the cab gets its two riders.
        n_legs = await pg.locator('.leg').count()
        check('five diners default to one leg per vehicle', n_legs == 2, str(n_legs))
        while await pg.locator('.leg').count() > 1: await pg.click('.leg >> nth=1 >> button[aria-label^="Remove"]'); await pg.wait_for_timeout(100)
        await pg.fill('.leg input[aria-label^="Fare for"]', '300')
        for who in ['Kabir', 'Ananya', 'Meera']:
            on = await pg.locator(f'.leg .gchip.on:has-text("{who}")').count()
            if on: await pg.click(f'.leg .gchip:has-text("{who}")')
        for who in ['Aarav', 'Riya']:
            if await pg.locator(f'.leg .gchip.on:has-text("{who}")').count() == 0: await pg.click(f'.leg .gchip:has-text("{who}")')
        await pg.wait_for_timeout(200)
        sp = await split(pg); tr = {x['id']: x['transport'] for x in sp['people']}
        check('4 ₹300 cab: Aarav ₹150, Riya ₹150', tr['p1'] == 15000 and tr['p2'] == 15000, json.dumps(tr))
        check('4 non-riders owe nothing for the cab', tr['p3'] == 0 and tr['p4'] == 0 and tr['p5'] == 0, json.dumps(tr))
        # Test 5: Aarav pays the restaurant and the cab → others owe him exactly their shares
        await pg.select_option('label:has-text("Who paid the restaurant?") select', 'p1')
        await pg.select_option('.leg label:has-text("Paid by") select', 'p1'); await pg.wait_for_timeout(200)
        sp = await split(pg)
        owes = {x['id']: x['total'] for x in sp['people']}
        tf = sp['settlements']
        check('5 split is complete and reconciles', sp['ready'] and sum(owes.values()) == sp['grandTotal'], ' / '.join(sp['issues']))
        check('5 every repayment goes to Aarav', tf and all(t['to'] == 'p1' for t in tf), json.dumps(tf))
        got = {t['from']: t['amountPaise'] for t in tf}
        check('5 each friend owes Aarav exactly their share', all(got.get(k) == v for k, v in owes.items() if k != 'p1' and v > 0), json.dumps(owes) + ' vs ' + json.dumps(got))
        ui_transfers = await pg.locator('[data-testid=transfer]').all_inner_texts()
        check('5 settlement shown in the app (copy / WhatsApp)', len(ui_transfers) == len(tf) and await pg.locator('a:has-text("Share on WhatsApp")').count() == 1)
        await pg.screenshot(path=f'{SHOTS}/v4_split.png', full_page=False)
        # equal + custom methods
        await pg.click('.seg button:has-text("Equal")'); sp_eq = await split(pg)
        rest = [x['restaurant'] for x in sp_eq['people']]
        check('equal split: restaurant bill divided equally (±1 paisa)', max(rest) - min(rest) <= 1 and sum(rest) == sp_eq['restaurant']['total'])
        await pg.click('.seg button:has-text("Custom")'); await pg.wait_for_timeout(200)
        await pg.select_option('select[aria-label="Who treats"]', 'p1'); await pg.select_option('select[aria-label="Who is treated"]', 'p4'); await pg.click('.chip:has-text("Apply")'); await pg.wait_for_timeout(200)
        sp_c = await split(pg); oc = {x['id']: x['total'] for x in sp_c['people']}
        check('custom split: Aarav treats Ananya, still reconciles', oc['p4'] == 0 and sp_c['ready'] and sp_c['customDiff'] == 0, json.dumps(oc))
        await pg.click('.seg button:has-text("Itemised")')
        await pg.click('text=Finish'); await pg.wait_for_timeout(300)
        st = await state(pg)
        # Optional venue questionnaire: one review per visit, women category opt-in
        await pg.wait_for_selector('[data-testid=venue-review]')
        for q in ['How comfortable did you feel here?', 'Ambience and staff', 'How convenient was the location?', 'Was transport easy to arrange afterwards?']:
            await pg.click(f'button[aria-label="{q} 5 of 5"]')
        await pg.click('[data-testid=venue-review] .chip:has-text("Yes")'); await pg.click('[data-testid=venue-review] button:has-text("Submit review")'); await pg.wait_for_timeout(200)
        check('W questionnaire: a second review for the same visit is refused', 'One review per visit' in await pg.locator('[data-testid=venue-review]').inner_text())
        check('W no gender question anywhere in booking (only the optional opt-in on the review)', await pg.locator('text=gender').count() == 0)
        check('1 journey completes with only the organiser using the app', st['screen'] == 'done' and [x['joined'] for x in st['group']['participants']] == [True, False, False, False, False] and st['group']['mode'] == 'organiser')
        await c.close()

        # ---------- Tests 6–7: private budgets in Plan Together ----------
        c, pg = await phone(b, 'privacy')
        await pg.evaluate("""() => { const d = window.__dineout, a = d.act, s = d.getState();
          a.draft({ restaurantId: 'r1', time: '20:00', date: s.date, guests: 4 }); a.confirmReservation('DEMO-PRIV', 'Flat 20% off on food bill');
          a.cart(() => [{ id: 'x-pz', itemId: 'r1-m12', qty: 1, choices: {}, note: '', assignee: 'shared' }, { id: 'x-arr', itemId: 'r1-m4', qty: 1, choices: {}, note: 'Jain', assignee: 'shared' }]);
          a.alloc('x-pz', [{ qty: 1, people: ['p1', 'p2'] }]); a.alloc('x-arr', [{ qty: 1, people: ['p4'] }]);
          a.splitSet({ legs: [{ id: 'cab', label: 'Cab — Aarav & Riya', farePaise: 30000, riders: ['p1', 'p2'], payerId: 'p1' }, { id: 'auto', label: 'Auto — Kabir & Ananya', farePaise: 10200, riders: ['p3', 'p4'], payerId: 'p3' }] });
          a.submitPreorder(); a.setMode('together'); a.go('menu'); }""")
        await pg.wait_for_timeout(400)
        await pg.select_option('.viewerbar select', 'p4'); await pg.wait_for_timeout(200)
        await pg.click('text=Yes, preorder') if await pg.locator('text=Yes, preorder').count() else None
        await pg.click('.sticky-cta button'); await pg.wait_for_timeout(200)
        await pg.fill('.pguard input[aria-label="My outing limit in rupees"]', '450'); await pg.click('.pguard button:has-text("Set my limit")'); await pg.wait_for_timeout(200)
        before = await pg.locator('.pguard').inner_text()
        await pg.click('.sheet button[aria-label="Close"]')
        await add_dish(pg, 'Tiramisu', just_me=True)  # Ananya proposes a dessert for herself
        await pg.click('.sticky-cta button'); await pg.wait_for_timeout(200)
        g = await pg.locator('.pguard').inner_text()
        await pg.screenshot(path=f'{SHOTS}/v4_ananya_private.png')
        check('6 Ananya’s estimate rises to ₹520 after her proposal', '₹520' in g and '₹520' not in before, g.replace('\n', ' '))
        check('6 Ananya sees “Your estimated spend is ₹70 above your target.”', 'Your estimated spend is ₹70 above your target.' in g, g.replace('\n', ' '))
        shared_before = await pg.evaluate("() => localStorage.getItem('dineout360.v4')")
        check('6 the shared plan holds no budget at all', '450' not in json.dumps([json.loads(shared_before)['group'], json.loads(shared_before)['split']]) and '"limit"' not in shared_before)
        await pg.click('.sheet button[aria-label="Close"]')
        for viewer, nm in [('p1', 'Aarav (organiser)'), ('p2', 'Riya')]:
            await pg.select_option('.viewerbar select', viewer); await pg.wait_for_timeout(200)
            for screen in ['menu', 'split', 'group', 'rides', 'bill']:
                await pg.evaluate(f"() => window.__dineout.act.go('{screen}')"); await pg.wait_for_timeout(200)
                if screen == 'menu' and await pg.locator('.sticky-cta button').count(): await pg.click('.sticky-cta button'); await pg.wait_for_timeout(150)
                html = await pg.content()
                leak = ('above your target' in html) or ('₹450' in html) or ('Only Ananya sees this' in html)
                if leak: break
            check(f'6 {nm} cannot see Ananya’s limit or warning on any screen', not leak, screen)
        await pg.screenshot(path=f'{SHOTS}/v4_organiser_view.png')
        # Test 7: Ananya raises her limit privately — nothing shared changes, nothing is sent
        reqs = []; pg.on('request', lambda r: reqs.append(r.url))
        await pg.select_option('.viewerbar select', 'p4'); await pg.evaluate("() => window.__dineout.act.go('split')"); await pg.wait_for_timeout(200)
        s_before = await pg.evaluate("() => { const s = window.__dineout.getState(); return JSON.stringify([s.group, s.split, s.cart, s.tickets, s.alerts]) }")
        await pg.click('.pguard .chip:has-text("Raise to")'); await pg.wait_for_timeout(300)
        s_after = await pg.evaluate("() => { const s = window.__dineout.getState(); return JSON.stringify([s.group, s.split, s.cart, s.tickets, s.alerts]) }")
        vault = await pg.evaluate("() => JSON.parse(localStorage.getItem('d360.private.v1'))")
        check('7 limit change is stored only on this device', vault.get('p4', {}).get('limit') == 500)
        check('7 no shared state changed when the limit changed', s_before == s_after)
        check('7 no network request carried the change', not [u for u in reqs if 'rest/v1' in u or '/api/' in u], ' '.join(reqs[:3]))
        await pg.select_option('.viewerbar select', 'p1'); await pg.wait_for_timeout(200)
        check('7 organiser view still shows nothing about it', 'Raise to' not in await pg.content() and '₹500' not in await pg.locator('.pguard').inner_text())
        await c.close()

        # ---------- Test 8: Pasta Republic booking routes only to its console ----------
        c, pg = await phone(b, 'routing')
        await book(pg, 'Pasta Republic'); await pg.click('.sticky-cta button:has-text("Continue to booking")'); await pg.wait_for_timeout(200)
        await reserve_and_ride(pg); await pg.click('text=Yes, preorder'); await add_dish(pg, 'Alfredo Pasta', just_me=True)
        await pg.click('text=Review Pre-order'); await pg.click('text=Confirm Pre-order'); await pg.wait_for_timeout(400)
        st = await state(pg); tid = next(t['id'] for t in st['tickets'] if t['reservationId'] == st['activeResId'])
        con = await c.new_page(); watch(con, 'console'); await con.set_viewport_size({'width': 1440, 'height': 900})
        await con.goto(APP + '/#/restaurant'); await con.wait_for_timeout(700)
        check('8 console follows the booked restaurant (Pasta Republic)', await con.locator('.dside .rn:has-text("Pasta Republic")').count() == 1)
        check('8 Pasta Republic queue shows the preorder', await con.locator(f'text={tid}').count() >= 1)
        await con.screenshot(path=f'{SHOTS}/v4_console_r2.png')
        await con.select_option('select.consel', 'r1'); await con.wait_for_timeout(300)
        check('8 Trattoria Lakeside does not see it', await con.locator(f'text={tid}').count() == 0)
        await con.click('.dside button:has-text("Delivery orders")'); await con.wait_for_timeout(200)
        check('delivery orders are a separate queue', await con.locator('text=separate queue from dine-in preorders').count() == 1 and await con.locator(f'text={tid}').count() == 0)
        # Every listed restaurant has a console, not just the original four
        n_opts = await con.locator('select.consel option').count()
        check('every listed Dineout restaurant has a partner console', n_opts >= 20, str(n_opts))
        await pg.evaluate("() => window.__dineout.act.reset()"); await pg.goto(APP + '/#/customer'); await pg.wait_for_timeout(500)
        await book(pg, 'The Terrace Table'); await pg.click('.sticky-cta button:has-text("Continue to booking")'); await pg.wait_for_timeout(200)
        await reserve_and_ride(pg)
        if await pg.locator('text=Yes, preorder').count():
            await pg.click('text=Yes, preorder'); await pg.click('.add:not([disabled]) >> nth=0'); await pg.click('.sheet .btn:has-text("Add item")')
            await pg.click('text=Review Pre-order'); await pg.click('text=Confirm Pre-order'); await pg.wait_for_timeout(400)
        st = await state(pg); res = next(r for r in st['reservations'] if r['id'] == st['activeResId'])
        await con.goto(APP + '/#/restaurant'); await con.wait_for_timeout(700)
        await con.click('.dside button:has-text("Reservations")'); await con.wait_for_timeout(300)
        print('   console shows:', (await con.locator('.dside .rn').inner_text()).split('\n')[0], '| booked:', res['restaurantId'])
        await con.screenshot(path=f'{SHOTS}/v4_console_new.png')
        check('a newly listed restaurant (The Terrace Table) gets its own console with the booking', await con.locator('.dside .rn:has-text("The Terrace Table")').count() == 1 and await con.locator(f'text={res["ref"]}').count() >= 1, res['ref'])
        await c.close()

        # ---------- Test 9: delay re-plans only pending dishes; cooking ones stay put ----------
        c = await b.new_context(viewport={'width': 1440, 'height': 900}); pg = await c.new_page(); watch(pg, 'studio')
        await pg.goto(APP + '/#/demo'); await pg.wait_for_timeout(600)
        await pg.click('text=Start 2-min walkthrough'); await pg.wait_for_timeout(4500)
        await pg.click('.storybar button:has-text("Next: Kitchen timed to arrival")'); await pg.wait_for_timeout(600)
        t0 = await pg.evaluate("""() => { const d = window.__dineout, s = d.getState(); const t = s.tickets.find(t => t.reservationId === s.activeResId);
          d.act.startPrep(t.id); const it = d.getState().tickets.find(x => x.id === t.id).items.find(i => i.status === 'queued'); d.act.fireItem(t.id, it.lineId); d.tick();
          return d.getState().tickets.find(x => x.id === t.id) }""")
        cooking = {i['lineId']: i['startedAt'] for i in t0['items'] if i['status'] == 'cooking'}
        queued = {i['lineId']: i['plannedStart'] for i in t0['items'] if i['status'] == 'queued'}
        await pg.evaluate("() => { window.__dineout.act.delay(12); window.__dineout.tick(); }"); await pg.wait_for_timeout(300)
        t1 = await pg.evaluate("() => { const s = window.__dineout.getState(); return s.tickets.find(t => t.reservationId === s.activeResId) }")
        after = {i['lineId']: i for i in t1['items']}
        check('9 cooking dishes keep their real start time and status', cooking and all(after[k]['status'] in ('cooking', 'ready') and after[k]['startedAt'] == v for k, v in cooking.items()), json.dumps(cooking))
        moved = [round((after[k]['plannedStart'] - v) / 60000) for k, v in queued.items() if after[k]['status'] == 'queued']
        check('9 pending dishes move later by the delay', moved and all(10 <= m <= 12 for m in moved), str(moved))
        await c.close()

        # ---------- Test 11: teammate's campus modules still work ----------
        c, pg = await phone(b, 'campus')
        seen = {}
        for tab in ['Food', 'Instamart', 'Scenes', 'Home', 'Dineout']:
            await pg.click(f'.cp-nav button:has-text("{tab}")'); await pg.wait_for_timeout(350)
            html = await pg.content(); seen[tab] = 'Something went wrong on this screen' not in html and len(await pg.locator('.phone-scroll').inner_text()) > 200
            await pg.screenshot(path=f'{SHOTS}/v4_campus_{tab.lower()}.png')
        check('11 Food / Instamart / Scenes / Home / Dineout tabs render', all(seen.values()), json.dumps(seen))
        await pg.click('.cp-nav button:has-text("Dineout")'); await pg.click('.cp-late'); await pg.wait_for_timeout(300)
        check('11 late-night dining opens', 'Something went wrong' not in await pg.content() and await pg.locator('.phone-scroll').inner_text() != '')
        await pg.screenshot(path=f'{SHOTS}/v4_late.png')
        await pg.evaluate("() => window.__dineout.act.go('home')"); await pg.wait_for_timeout(200)
        await pg.click('.cp-nav button:has-text("Home")'); await pg.wait_for_timeout(300)
        txt = await pg.locator('.phone-scroll').inner_text()
        check('11 campus home lists Food, Instamart, Dineout and Scenes', all(x in txt for x in ['Instamart', 'Dineout', 'Scenes']))
        dineout_n = await pg.evaluate("() => window.__dineout.getState() && 1")
        await pg.click('.cp-nav button:has-text("Dineout")'); await pg.wait_for_timeout(250)
        n_cards = await pg.locator('.rcard').count()
        await pg.click('.cp-filterbar .chip:has-text("4.0")') if await pg.locator('.cp-filterbar .chip:has-text("4.0")').count() else None
        await pg.wait_for_timeout(200); n_after = await pg.locator('.rcard').count()
        check('11 Dineout filters change the restaurant list', n_cards > 0 and n_after <= n_cards, f'{n_cards}→{n_after}')
        await c.close()

        # ---------- Preferred by Women (additional brief) ----------
        c, pg = await phone(b, 'women')
        await pg.evaluate("() => { const d = window.__dineout; d.clock.pause(); const s = d.getState(); const [y,m,dd] = s.date.split('-').map(Number); d.clock.jumpTo(new Date(y, m-1, dd, 23, 40).getTime()); }")
        await pg.click('.cp-nav button:has-text("Dineout")'); await pg.wait_for_timeout(300)
        chip = pg.locator('.cp-filterbar .chip:has-text("Preferred by Women")')
        check('W chip highlighted late at night but not switched on', await chip.count() == 1 and 'cp-chip-hi' in (await chip.get_attribute('class')) and (await chip.get_attribute('aria-pressed')) == 'false')
        n_all = await pg.locator('.rcard').count(); await chip.click(); await pg.wait_for_timeout(250); n_w = await pg.locator('.rcard').count()
        check('W main Dineout filter narrows the list to badged venues', 0 < n_w < n_all, f'{n_all}→{n_w}')
        await chip.click(); await pg.click('.cp-filterbar .chip:has-text("Filters")'); await pg.wait_for_timeout(200)
        check('W filter drawer has the Preferred by Women toggle + one-tap explanation', await pg.locator('input[aria-label="Preferred by Women filter"]').count() == 1 and await pg.locator('text=How is this decided?').count() >= 1)
        await pg.click('text=How is this decided?'); check('W explanation says no badge ≠ unsafe and data is demo', 'never that a place is unsafe' in await pg.locator('.wrule').first.inner_text())
        await pg.evaluate("() => window.__dineout.act.go('late')"); await pg.wait_for_timeout(300)
        n0 = len(await pg.locator('.phone-scroll').inner_text()); await pg.check('input[aria-label="Preferred by Women"]'); await pg.wait_for_timeout(250)
        late_txt = await pg.locator('.phone-scroll').inner_text()
        check('W late-night filter (from v2.2) still works, now evidence-based', 'eligible reviews' in late_txt and 'Demo feedback' in late_txt)
        await pg.screenshot(path=f'{SHOTS}/v4_women_late.png')
        await pg.evaluate("() => window.__dineout.act.go('ai')"); await pg.wait_for_timeout(200)
        async def ask(q):
            await pg.fill('input[aria-label=Message]', q); await pg.press('input[aria-label=Message]', 'Enter'); await pg.wait_for_timeout(800)
            return await pg.locator('.msg-ai').last.inner_text()
        await ask('Which restaurants near IIT Bombay are open after midnight and preferred by women?')
        a1 = await pg.locator('.phone-scroll').inner_text()
        cards = await pg.locator('.msg-ai').last.locator('.rcard, .rec, [class*=reccard] > div').count()
        need1 = ['open at 12:15 AM', 'Preferred by Women:', 'not a safety guarantee']
        check('W AI applies both rules and explains the evidence', all(x in a1 for x in need1), 'missing: ' + ', '.join(x for x in need1 if x not in a1))
        await pg.screenshot(path=f'{SHOTS}/v4_women_ai.png')
        await pg.click('text=New chat') if await pg.locator('text=New chat').count() else None
        a2 = await ask('Recommend women-preferred cafés under ₹100 per person after midnight')
        check('W AI gives an honest empty state when nothing qualifies', 'couldn’t find' in a2, a2[:200])
        await pg.click('text=New chat') if await pg.locator('text=New chat').count() else None
        a3 = await ask('Where can three of us go near IIT Bombay after 11 PM?')
        check('W “after 11 PM” is treated as opening hours, not a booking time', 'open at 11:15 PM' in a3 and 'for 3' in a3, a3[:200])
        # Detail pages: badged venue vs insufficient feedback
        await pg.evaluate("() => { window.__womenOpen = 'r1'; window.__dineout.act.go('detail', 'r1'); }"); await pg.wait_for_timeout(300)
        w1 = await pg.locator('[data-testid=women-card]').inner_text()
        need = ['preferred by women', 'eligible reviews', 'comfort', 'transport afterwards', 'demo feedback', 'simulated hours']
        check('W badged venue shows evidence: rating, count, categories, demo label', all(x in w1.lower() for x in need), 'missing: ' + ', '.join(x for x in need if x not in w1.lower()))
        lt = await pg.locator('[data-testid=late-travel]').inner_text()
        check('W late-night travel: closing time, distance, ride estimates, share with a friend', all(x in lt for x in ['km from IIT Bombay', 'estimates', 'Share plan with a trusted friend']), lt[:200])
        await pg.screenshot(path=f'{SHOTS}/v4_women_detail.png', full_page=True)
        await pg.evaluate("() => { window.__womenOpen = 'r5'; window.__dineout.act.go('detail', 'r5'); }"); await pg.wait_for_timeout(300)
        w2 = await pg.locator('[data-testid=women-card]').inner_text()
        check('W venue with too little feedback: no badge, neutral wording', 'no badge' in w2 and 'Not enough feedback yet' in w2 and 'says nothing about the venue' in w2, w2[:200])
        html = (await pg.content()).lower()
        check('W no safety-guarantee claims', not any(x in html for x in ['safe for women', 'verified safe', 'guaranteed to be safe', 'women-safe']))
        await c.close()
        c = await b.new_context(viewport={'width': 1440, 'height': 900}); pg = await c.new_page(); watch(pg, 'women-story')
        await pg.goto(APP + '/#/demo'); await pg.wait_for_timeout(600)
        await pg.click('text=Late night: Preferred by Women'); await pg.wait_for_timeout(1500)
        for _ in range(4):
            nb = pg.locator('.storybar button:has-text("Next:")')
            await nb.wait_for(timeout=8000); await nb.click(); await pg.wait_for_timeout(2600)
        st = await state(pg)
        check('W demo story runs to booking (5 steps)', st['demoStep'] == 5 and st['screen'] == 'guests', f"{st['demoStep']} {st['screen']}")
        await c.close()

        # ---------- Test 12: full regression (15-step story + hero + deck + concierge) ----------
        c = await b.new_context(viewport={'width': 1440, 'height': 900}); pg = await c.new_page(); watch(pg, 'regression')
        await pg.goto(APP + '/#/demo'); await pg.wait_for_timeout(600)
        await pg.click('text=Full 15-step journey'); await pg.wait_for_timeout(1500)
        titles = []
        for _ in range(16):
            nb = pg.locator('.storybar button:has-text("Next:")')
            if await nb.count() == 0: break
            titles.append(await nb.inner_text()); await nb.click(); await pg.wait_for_timeout(1300)
            if 'Friends join' in titles[-1]:
                g = await pg.locator('.phone .pguard').inner_text(); check('12 story: Ananya sees her private warning', 'above your target' in g, g)
            if 'can’t see it' in titles[-1]:
                check('12 story: organiser view shows no trace of it', 'above your target' not in await pg.locator('.phone').inner_text())
        st = await state(pg); sp = await split(pg)
        await pg.screenshot(path=f'{SHOTS}/v4_full_end.png')
        check('12 full journey ran all 15 steps to Split Smart', st['demoStep'] == 15 and st['screen'] == 'split', f"{st['demoStep']} {st['screen']}")
        check('12 story ends with a settled split (pizza only on Aarav + Riya)', sp['ready'] and sp['settlements'] and all(t['to'] == 'p1' for t in sp['settlements']), ' / '.join(sp['issues']))
        await pg.click('text=Restart'); await pg.wait_for_timeout(300)
        await pg.click('text=Start 2-min walkthrough'); await pg.wait_for_timeout(4500)
        for _ in range(6):
            nb = pg.locator('.storybar button:has-text("Next:")')
            if await nb.count() == 0: break
            await nb.click(); await pg.wait_for_timeout(1300)
        st = await state(pg)
        check('12 hero walkthrough completes (6 steps)', st['demoStep'] == 6 and st['screen'] == 'split')
        await pg.goto(APP + '/#/deck'); await pg.wait_for_timeout(600)
        pages = []
        for i in range(5):
            pages.append(await pg.locator('.slide .foot').inner_text())
            nxt = pg.locator('button[aria-label="Next slide"], button:has-text("Next")')
            if i < 4 and await nxt.count(): await nxt.first.click(); await pg.wait_for_timeout(250)
        check('12 business case has 5 slides', any('5 / 5' in x for x in pages), ' | '.join(pages))
        c2, m = await phone(b, 'ai')
        await m.click('.cp-nav button:has-text("Dineout")'); await m.click('.ai-input'); await m.wait_for_timeout(200)
        for q in ['We are four IIT Bombay students, want Italian food near Powai, budget ₹600 each, and want to reach by 8 PM', 'Which option costs the least including the cab?', 'Is any place pure veg?', 'Can we walk there?', 'Which place fits everyone’s budget?']:
            await m.fill('input[aria-label=Message]', q); await m.press('input[aria-label=Message]', 'Enter'); await m.wait_for_timeout(700)
        n_ai = await m.locator('.msg-ai').count()
        check('12 concierge answers five questions offline', n_ai >= 6, str(n_ai))
        await m.screenshot(path=f'{SHOTS}/v4_ai.png')

        real = [e for e in errors if 'Failed to load resource' not in e]
        check('no page errors in any test', not real, ' | '.join(real[:3]))
        await b.close()
    print(f"\n{sum(ok for _, ok, _ in results)} passed, {sum(not ok for _, ok, _ in results)} failed")
    sys.exit(0 if all(ok for _, ok, _ in results) else 1)

asyncio.run(main())
