// End-to-end checks of the screens around the planner: what comes back stale, what a double
// tap does, what Back returns to. Headless Chrome at 390 px against a PRODUCTION build
// (router memory and prefetching behave differently under `next dev`).
//
// Nothing is written: every non-GET call to /api or to Supabase is answered here or blocked,
// so it is safe against the live data the app reads.
//
//   npm i --no-save puppeteer-core@24
//   npx next build && npx next start -p 3011
//   BASE=http://localhost:3011 node scripts/e2e/screens.mjs [only=<part of a name>]
import puppeteer from 'puppeteer-core'
import os from 'node:os'
import path from 'node:path'

const BASE = process.env.BASE ?? 'http://localhost:3011'
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const only = process.argv.find((a) => a.startsWith('only='))?.slice(5)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failed = 0
function check(name, ok, detail = '') {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === '' ? '' : ' | ' + detail}`)
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: path.join(os.tmpdir(), 'gg-screens-' + process.pid), args: ['--hide-scrollbars'] })

/** A fresh phone. `mocks` is [method, part of the url, (body, request) => ({status, body, delay})]. */
async function phone(role, mocks = []) {
  const ctx = await browser.createBrowserContext()
  const page = await ctx.newPage()
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
  await page.setCookie({ name: 'gg_role', value: role, url: BASE })
  // A delete outlives its page (keepalive), and past that no mock can catch it. Its id is spoiled
  // first, so the server can only ever answer "bad id" to one of these.
  await page.evaluateOnNewDocument(() => {
    const real = window.fetch
    window.fetch = (u, o = {}) => (typeof u === 'string' && ['DELETE', 'PUT'].includes(o.method) ? real(u.replace(/^\/api\/recipes\//, '/api/recipes/e2e-'), { ...o, keepalive: false }) : real(u, o))
  })
  const log = []
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
  await page.setRequestInterception(true)
  page.on('request', async (r) => {
    const url = r.url()
    const u = url.replace(BASE, '')
    if (url.startsWith(BASE)) log.push({ method: r.method(), url: u, body: r.postData() ?? null, at: Date.now(), rsc: r.headers()['rsc'] === '1', prefetch: !!r.headers()['next-router-prefetch'] || !!r.headers()['next-router-segment-prefetch'] })
    const supa = /^https:\/\/[^/]+\.supabase\.co\//.test(url)
    const cors = supa ? { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } : {}
    if (supa && r.method() === 'OPTIONS') return r.respond({ status: 200, headers: cors }).catch(() => {})
    const m = (supa || url.startsWith(BASE + '/api')) && mocks.find(([method, part]) => method === r.method() && u.includes(part))
    if (m) {
      const a = await m[2](r.postData() ? JSON.parse(r.postData()) : null, r)
      if (a) {
        if (a.delay) await sleep(a.delay)
        return r.respond({ status: a.status ?? 200, headers: cors, contentType: 'application/json', body: JSON.stringify(a.body ?? { ok: true }) }).catch(() => {})
      }
    }
    if ((supa || url.startsWith(BASE + '/api')) && !['GET', 'HEAD'].includes(r.method())) return r.respond({ status: 500, contentType: 'application/json', body: '{"error":"blocked by the test"}' }).catch(() => {})
    return r.continue().catch(() => {})
  })
  const go = async (p) => { await page.goto(BASE + p, { waitUntil: 'networkidle2', timeout: 60000 }); await sleep(400) }
  const tap = (text, sel = 'button,a') => page.evaluate((t, s) => { const el = [...document.querySelectorAll(s)].find((x) => (x.getAttribute('aria-label') ?? '').startsWith(t) || x.textContent.trim().startsWith(t)); if (!el) throw new Error('nothing to tap: ' + t); el.click() }, text, sel)
  const tab = async (label) => { await tap(label, 'nav[aria-label="Primary"] a'); await sleep(1200) }
  const text = () => page.evaluate(() => document.body.innerText)
  return { page, log, errors, go, tap, tab, text, close: () => ctx.close() }
}

const tests = {
  async 'library: Back returns to the tab and search'() {
    const p = await phone('johnny')
    await p.go('/recipes')
    await p.tap('Go-tos', '[role=tab]')
    await sleep(500)
    await p.page.evaluate(() => document.querySelector('main a[href^="/recipes/"]:not([href="/recipes/sort"])').click())
    await p.page.waitForFunction(() => /^\/recipes\/[0-9a-f-]{36}/.test(location.pathname), { timeout: 15000 })
    await sleep(1200)
    await p.page.goBack()
    await sleep(1500)
    const on = await p.page.evaluate(() => document.querySelector('[role=tab][aria-selected=true]')?.textContent)
    check('Go-tos is still the open tab after Back', !!on?.startsWith('Go-tos'), `${on} at ${await p.page.evaluate(() => location.search)}`)
    await p.tab('Recipes')
    const reset = await p.page.evaluate(() => document.querySelector('[role=tab][aria-selected=true]')?.textContent)
    check('the Recipes tab starts over', !!reset?.startsWith('Browse'), reset)
    const box = 'input[type=search]'
    await p.page.type(box, 'chicken rice', { delay: 15 })
    await sleep(600)
    check('fast typing lands whole', (await p.page.$eval(box, (e) => e.value)) === 'chicken rice', await p.page.evaluate(() => location.search))
    await p.close()
  },
  async 'library: Back to a list that has aged keeps the scroll'() {
    const p = await phone('johnny')
    await p.go('/recipes')
    await p.tap('Go-tos', '[role=tab]')
    await sleep(500)
    await p.page.evaluate(() => window.scrollTo(0, 1200))
    await sleep(300)
    // The dish at the top of the screen; the page itself may settle a few pixels off.
    const top = () => p.page.evaluate(() => [...document.querySelectorAll('main a[href^="/recipes/"]')].find((a) => a.getBoundingClientRect().top > 150)?.getAttribute('href'))
    const [was, first] = [await top(), await p.page.evaluate(() => document.querySelector('main a[href^="/recipes/"]').getAttribute('href'))]
    await p.page.evaluate(() => [...document.querySelectorAll('main a[href^="/recipes/"]')].find((a) => { const b = a.getBoundingClientRect(); return b.top > 100 && b.bottom < 700 }).click())
    await p.page.waitForFunction(() => /^\/recipes\/[0-9a-f-]{36}/.test(location.pathname), { timeout: 15000 })
    await sleep(1000)
    await p.page.evaluate(() => { const now = Date.now; Date.now = () => now() + 70000 }) // a minute with the recipe
    await p.page.goBack()
    await sleep(3500)
    const is = await top()
    check('the list is where it was left', was !== first && is === was, `${was} then ${is}`)
    await p.close()
  },
  async 'cook mode: stop, then Back, leaves the kitchen in order'() {
    const p = await phone('helper')
    await p.go('/recipes')
    const at = () => p.page.evaluate(() => location.pathname.replace(/[0-9a-f-]{36}/, 'id'))
    await p.page.evaluate(() => document.querySelector('main a[href^="/recipes/"]').click())
    await p.page.waitForFunction(() => /^\/recipes\/[0-9a-f-]{36}$/.test(location.pathname), { timeout: 15000 })
    await sleep(1200)
    await p.page.evaluate(() => document.querySelector('a[href*="/cook"]').click())
    await p.page.waitForFunction(() => location.pathname.endsWith('/cook'), { timeout: 15000 })
    await sleep(1200)
    await p.tap('Stop cooking')
    await sleep(1500)
    const stopped = await at()
    await p.tap('Back')
    await sleep(1500)
    check('stop goes to the recipe, Back to the list', stopped === '/recipes/id' && (await at()) === '/recipes', `${stopped} then ${await at()}`)
    // and from a cook page opened straight from a chat, there is nothing to go back to
    await p.close()
  },
  async 'ratings: quick taps save in order'() {
    const seen = []
    let open = 0
    let overlap = false
    const p = await phone('johnny', [['POST', '/rating', (b) => { seen.push(b.value); if (open++) overlap = true; setTimeout(() => open--, seen.length === 1 ? 900 : 100); return { delay: seen.length === 1 ? 900 : 100 } }]])
    await p.go('/recipes?show=try')
    await p.page.evaluate(() => document.querySelector('main ul a[href^="/recipes/"], main a[href^="/recipes/"]:not([href="/recipes/sort"])').click())
    await p.page.waitForSelector('[aria-label="4 stars"]', { timeout: 15000 })
    await p.page.evaluate(() => document.querySelector('[aria-label="4 stars"]').click())
    await sleep(120)
    await p.page.evaluate(() => document.querySelector('[aria-label="4 stars"]').click())
    await sleep(1600)
    check('one save at a time, the last tap last', !overlap && seen.at(-1) === 3.5, `sent ${seen.join(', ')}${overlap ? ', together' : ''}`)
    await p.close()
  },
  async 'sort deck: sorted dishes are not dealt again'() {
    const p = await phone('johnny', [['DELETE', '/api/recipes/', () => ({})]])
    await p.go('/recipes/sort')
    const title = () => p.page.$eval('article:not([aria-hidden=true]) h2', (e) => e.textContent)
    const first = await title()
    await p.tap('Not for us')
    await sleep(700)
    const second = await title()
    await p.tap('Read the recipe')
    await p.page.waitForFunction(() => /^\/recipes\/[0-9a-f-]{36}/.test(location.pathname), { timeout: 15000 })
    await sleep(1000)
    await p.page.goBack()
    await sleep(1500)
    check('Back deals from where it was', (await title()) === second, `removed ${first}, now shows ${await title()}`)
    await p.close()
  },
  async 'cooked egg: a double tap saves once, and can be undone'() {
    const posts = []
    const p = await phone('helper', [['POST', '/api/cook-log', (b) => { posts.push(b); return { delay: 700 } }]])
    await p.go('/')
    const egg = 'button[aria-label$=": cooked"][aria-pressed=false]'
    if (!(await p.page.$(egg))) { console.log('SKIP nothing left to cook today'); return p.close() }
    await p.page.evaluate((s) => { const b = document.querySelector(s); b.click(); setTimeout(() => b.click(), 120) }, egg)
    await sleep(1200)
    check('two quick taps are one save', posts.length === 1 && !posts[0].undo, JSON.stringify(posts.map((x) => !!x.undo)))
    const undo = await p.page.evaluate(() => { const b = [...document.querySelectorAll('[role=status] button')].find((x) => x.textContent === 'Undo'); b?.click(); return !!b })
    await sleep(1100)
    check('the message offers Undo and it takes the cook back', undo && posts.length === 2 && posts[1].undo === true, JSON.stringify(posts.map((x) => !!x.undo)))
    await p.close()
  },
  async 'planner: a note changed on another phone survives closing the sheet'() {
    let live = null
    const patches = []
    const p = await phone('johnny', [
      ['GET', '/api/plan/meals?week=', () => live && { body: live, delay: 2500 }],
      ['PATCH', '/api/plan/meals/', (b) => { patches.push(b); return {} }],
    ])
    await p.go('/plan')
    const id = await p.page.evaluate(() => Number(document.querySelector('[data-slot$=":lunch"] [data-meal]')?.getAttribute('data-meal')))
    const week = await p.page.evaluate(() => document.querySelector('[data-slot]').getAttribute('data-slot').slice(0, 10))
    if (!id) { console.log('SKIP no lunch on the plan'); return p.close() }
    const res = await (await fetch(`${BASE}/api/plan/meals?week=${week}`, { headers: { cookie: 'gg_role=johnny' } })).json()
    const day = res.meals.find((m) => m.id === id).planned_for
    await p.tab('Kitchen')
    live = { ...res, meals: res.meals.map((m) => (m.id === id ? { ...m, note: 'FROM THE OTHER PHONE', eaters: 'johnny' } : m)), lunch: [{ planned_for: day, person: 'lydia', location: 'office' }], trips: [] }
    await p.tab('Plan')
    await p.page.evaluate((m) => document.querySelector(`[data-meal="${m}"] button[aria-label^="Note, who eats"]`).click(), id)
    await sleep(3000)
    const note = await p.page.$eval('#meal-note', (e) => e.value)
    check('the open sheet shows the newer note', note === 'FROM THE OTHER PHONE', note || 'empty')
    check('an office lunch can still be changed for someone not eating the dish', await p.page.evaluate(() => !!document.querySelector('[aria-label="Lydia’s lunch"]')))
    await p.page.keyboard.press('Escape')
    await sleep(600)
    check('closing without typing saves nothing', patches.length === 0, JSON.stringify(patches))
    await p.close()
  },
  async 'planner: a dish the page has never heard of is asked for'() {
    let live = null
    const p = await phone('johnny', [['GET', '/api/plan/meals?week=', () => live && { body: live }]])
    await p.go('/plan')
    const week = await p.page.evaluate(() => document.querySelector('[data-slot]').getAttribute('data-slot').slice(0, 10))
    const res = await (await fetch(`${BASE}/api/plan/meals?week=${week}`, { headers: { cookie: 'gg_role=johnny' } })).json()
    await p.tab('Kitchen')
    live = { ...res, meals: [...res.meals, { ...res.meals[0], id: 99999999, recipe_id: '00000000-0000-4000-8000-000000000000', custom_text: null }] }
    const from = p.log.length
    await p.tab('Plan')
    await sleep(1200)
    const asked = p.log.slice(from).filter((x) => x.url.startsWith('/plan') && x.rsc && !x.prefetch)
    check('the planner refreshes itself for it', asked.length > 0, `${asked.length} page requests`)
    await p.close()
  },
  async 'groceries: money is asked for again when the page comes from memory'() {
    const p = await phone('johnny')
    await p.go('/')
    await p.tab('Grocery')
    await p.tab('Kitchen')
    const from = p.log.length
    await p.tab('Grocery')
    await sleep(800)
    check('/api/spend is read on return', p.log.slice(from).some((x) => x.url.startsWith('/api/spend?')))
    await p.close()
  },
  async 'groceries: money is asked for again after a read that failed'() {
    let reads = 0
    const p = await phone('johnny', [['GET', '/api/spend?', () => (++reads === 1 ? { status: 503, body: {} } : null)]])
    await p.go('/')
    await p.tab('Grocery')
    await sleep(3500)
    await p.tab('Kitchen')
    reads = 0
    await p.tab('Grocery')
    await sleep(4000)
    check('one failed read is followed by another', reads > 1, `${reads} reads`)
    await p.close()
  },
  async 'groceries: a tick made while the list is being read again stays'() {
    const ticked = new Set()
    let held = 0
    const p = await phone('helper', [
      ['GET', '/rest/v1/grocery_list', async (_, r) => {
        const rows = await (await fetch(r.url(), { headers: r.headers() })).json()
        const body = rows.map((x) => (ticked.has(String(x.id)) ? { ...x, checked: true } : x)) // as the server has it now
        return { body, delay: held }
      }],
      ['PATCH', '/rest/v1/grocery_list', (b, r) => {
        const id = new URL(r.url()).searchParams.get('id').replace('eq.', '')
        if (b.checked) ticked.add(id)
        return { body: [] }
      }],
    ])
    await p.go('/')
    await p.tab('Grocery')
    await sleep(3000)
    await p.tab('Kitchen')
    held = 2500 // a basement supermarket
    await p.tap('Grocery', 'nav[aria-label="Primary"] a')
    await p.page.waitForFunction(() => location.pathname === '/grocery' && document.querySelector('main button.min-h-13[aria-pressed=false]'), { timeout: 8000 })
    await sleep(300)
    const name = await p.page.evaluate(() => { const b = document.querySelector('main button.min-h-13[aria-pressed=false]'); b.dataset.probe = '1'; b.click(); return b.getAttribute('aria-label') ?? b.textContent })
    await sleep(8000)
    const on = await p.page.evaluate((n) => [...document.querySelectorAll('main button.min-h-13[aria-pressed]')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === n)?.getAttribute('aria-pressed'), name)
    check('the tick is still there', ticked.size === 1 && on === 'true', `${name}: ${on}`)
    await p.close()
  },
  async 'spending: money is asked for again when the page comes from memory'() {
    const p = await phone('johnny')
    await p.go('/spend')
    await p.tab('Grocery')
    const from = p.log.length
    await p.page.goBack()
    await sleep(1500)
    check('/api/spend is read on return to Spending', p.log.slice(from).some((x) => x.url.startsWith('/api/spend?')), await p.page.evaluate(() => location.pathname))
    await p.close()
  },
  async 'groceries: removing an expense asks first'() {
    const gone = []
    const expense = { id: 987654, week_of: '2026-12-21', shop: 'wet_market', merchant: null, spent_on: '2026-12-22', total_sgd: 34.2, paid_with: 'cash', reimbursable: true, reimbursed_at: null, reimbursed_by: null, added_by: 'Shallaine', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), receipt_read: false, items: [] }
    const p = await phone('johnny', [
      ['GET', '/api/spend?', () => ({ body: { week_of: expense.week_of, expenses: [expense], owed: { cents: 3420, ids: [expense.id], oldest: expense.spent_on, count: 1 } } })],
      ['DELETE', '/api/spend/', () => { gone.push(1); return {} }],
    ])
    await p.go('/grocery')
    await p.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await sleep(900)
    const opened = await p.page.evaluate(() => { const b = [...document.querySelectorAll('main button')].find((x) => x.textContent.includes('34.20')); b?.click(); return !!b })
    if (!opened) { console.log('SKIP no wet market section this week'); return p.close() }
    await sleep(500)
    await p.tap('Fix', '[role=dialog] button')
    await sleep(400)
    await p.tap('Remove this', '[role=dialog] button')
    await sleep(500)
    check('the first tap only asks', gone.length === 0, `${gone.length} deletes`)
    if (gone.length === 0) {
      await p.tap('Remove', '[role=dialog] button.btn-danger')
      await sleep(500)
      check('the second tap removes it', gone.length === 1)
    }
    await p.close()
  },
  async 'groceries: a failed rebuild says so'() {
    const p = await phone('johnny', [['POST', '/api/grocery/build', () => ({ status: 500, body: { error: 'It broke' } })]])
    await p.go('/grocery')
    await p.tap('More')
    await sleep(500)
    await p.tap('Rebuild', '[role=dialog] button')
    await sleep(700)
    const s = await p.page.evaluate(() => ({ sheet: !!document.querySelector('[role=dialog]'), toast: document.querySelector('[role=status]')?.innerText ?? '' }))
    check('the sheet closes and the reason shows', !s.sheet && s.toast.includes('It broke'), JSON.stringify(s))
    await p.close()
  },
  async 'tab bar: number keys on the shortcuts card, and the right tab after Back'() {
    const p = await phone('johnny')
    await p.go('/')
    await p.page.keyboard.type('?')
    await sleep(500)
    const card = await p.page.evaluate(() => !!document.querySelector('[role=dialog]'))
    await p.page.keyboard.press('3')
    await sleep(1500)
    check('? then 3 opens Grocery', card && (await p.page.evaluate(() => location.pathname)) === '/grocery', await p.page.evaluate(() => location.pathname))
    await p.go('/')
    await p.tab('Grocery')
    await p.page.goBack()
    await sleep(1200)
    const lit = await p.page.evaluate(() => [...document.querySelectorAll('nav[aria-label="Primary"] a')].find((a) => a.className.includes('font-bold'))?.textContent)
    check('Back lights the page it returns to', !!lit?.startsWith('Kitchen'), lit)
    await p.close()
  },
  async 'recipe page: deleting asks first, waits for the answer, then goes back without the dish'() {
    const sent = []
    let answer = () => ({ body: { ok: true } })
    const gone = new Set()
    let reads = 0
    const p = await phone('johnny', [
      ['DELETE', '/api/recipes/', (_, r) => {
        const a = { delay: 900, ...answer() }
        sent.push(new URL(r.url()).search)
        if (!a.status) gone.add(r.url().match(/e2e-([0-9a-f-]{36})/)[1])
        return a
      }],
      // The list is asked for again on the way back; a server that really deleted the dish would leave it out.
      ['GET', '/api/library', async () => {
        const a = await (await fetch(BASE + '/api/library', { headers: { cookie: 'gg_role=johnny' } })).json()
        reads++
        return { body: { ...a, recipes: a.recipes.filter((x) => !gone.has(x.id)) } }
      }],
    ])
    const open = async (h) => {
      await p.page.evaluate((x) => document.querySelector(`main a[href^="${x}"]`).click(), h)
      await p.page.waitForFunction(() => /^\/recipes\/[0-9a-f-]{36}/.test(location.pathname) && document.querySelector('[aria-label^="Delete "]'), { timeout: 15000 })
      await sleep(800)
    }
    const words = (sel) => p.page.evaluate((x) => (document.querySelector(x)?.innerText ?? '').replace(/\s+/g, ' ').trim(), sel)
    const at = () => p.page.evaluate(() => location.pathname + location.search)
    const seen = (h) => p.page.evaluate((x) => !!document.querySelector(`main a[href^="${x}"]`), h)
    const twice = () => p.page.evaluate(() => { const b = [...document.querySelectorAll('[role=dialog] button')].find((x) => x.textContent.trim() === 'Delete'); b.click(); b.click() })
    await p.go('/recipes?show=goto')
    const href = await p.page.evaluate(() => document.querySelector('main a[href^="/recipes/"]:not([href="/recipes/sort"])').getAttribute('href'))
    await open(href)
    await p.tap('Delete ', 'main button')
    await sleep(500)
    const asked = await words('[role=dialog]')
    check('it asks, and says past weeks keep the name', asked.includes('Delete this recipe?') && asked.includes('Past weeks keep its name'), asked.slice(0, 230))
    await p.tap('Keep it', '[role=dialog] button')
    await sleep(400)
    check('Keep it changes nothing', (await words('[role=dialog]')) === '' && sent.length === 0)

    answer = () => ({ status: 409, body: { error: 'It has been planned since you opened this page. Check what goes with it, then delete it.', ahead: 7, next: '2099-01-05' } })
    await p.tap('Delete ', 'main button')
    await sleep(400)
    await twice()
    await sleep(300)
    await p.page.keyboard.press('Escape')
    await sleep(200)
    check('it waits for the answer, and cannot be closed or sent twice meanwhile', (await words('[role=dialog]')).includes('Deleting…') && sent.length === 1, `${sent.length} sent`)
    await sleep(1000)
    const refused = await words('[role=dialog]')
    check('a refusal stays on the page and says what is planned now', refused.includes('planned since') && refused.includes('7 more times') && (await at()).startsWith(href.split('?')[0]), refused.slice(0, 230))

    answer = () => ({ status: 500, body: { error: 'It broke' } })
    await p.tap('Delete', '[role=dialog] button')
    await sleep(1300)
    check('the second try names the new number; any failure shows its reason', sent[1] === '?ahead=7' && (await words('[role=dialog] [role=alert]')) === 'It broke', JSON.stringify(sent))

    answer = () => ({ body: { ok: true } })
    await twice()
    await p.page.waitForFunction(() => location.pathname === '/recipes' && document.querySelector('[role=tab]'), { timeout: 15000 })
    const right = [await seen(href)]
    await sleep(2500)
    right.push(await seen(href))
    check('then it goes back to the list, once, without the dish, and it stays away', (await at()) === '/recipes?show=goto' && !right[0] && !right[1] && sent.length === 3, `${await at()} ${JSON.stringify(sent)} ${reads} reads`)

    // From the plan: the meals still on this phone's copy keep their name until the plan has been read again.
    await p.go('/plan')
    await sleep(800)
    const dish = await p.page.evaluate(() => [...document.querySelectorAll('main button[aria-label^="Note, who eats and more for "]')].map((b) => b.getAttribute('aria-label').slice(28))[0])
    await p.tap(`Note, who eats and more for ${dish}`, 'main button')
    await sleep(600)
    await p.page.evaluate(() => document.querySelector('[role=dialog] a[href^="/recipes/"]').click())
    await p.page.waitForFunction(() => document.querySelector('[aria-label^="Delete "]'), { timeout: 15000 })
    await sleep(800)
    await p.tap('Delete ', 'main button')
    await sleep(400)
    await p.tap('Delete', '[role=dialog] button')
    // The page mends itself within a moment, so every state it passes through is looked at.
    await p.page.evaluate(() => {
      window.__plans = new Set()
      const look = () => {
        const open = [...document.querySelectorAll('main button[aria-label^="Note, who eats and more for "]')].map((b) => b.getAttribute('aria-label').slice(28))
        if (location.pathname === '/plan' && open.length) window.__plans.add(open.join('|'))
      }
      new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })
    })
    await p.page.waitForFunction(() => location.pathname === '/plan', { timeout: 15000 })
    await sleep(1500)
    const plans = await p.page.evaluate(() => [...window.__plans])
    check('back on the plan, its meals keep their name', plans.length > 0 && plans.every((x) => x.split('|').includes(dish) && !x.split('|').includes('Recipe')), `${dish}, ${plans.length} states`)

    answer = () => ({ body: { ok: true }, delay: 2000 })
    gone.clear()
    await p.go('/recipes?show=goto')
    await open(href)
    await p.tap('Delete ', 'main button')
    await sleep(400)
    await p.tap('Delete', '[role=dialog] button')
    await sleep(200)
    await p.page.goBack()
    await sleep(3000)
    check("leaving with the phone's Back while it works does not skip a page", (await at()) === '/recipes?show=goto', await at())
    check('no page errors', p.errors.length === 0, p.errors.join(' '))
    await p.close()
    const h = await phone('helper')
    await h.go(href)
    check('the cook has no bin', !(await h.page.evaluate(() => document.querySelector('[aria-label^="Delete "]'))))
    await h.close()
  },
  async 'a helper is not handed the household’s opinions'() {
    const p = await phone('helper')
    const html = await (await fetch(`${BASE}/recipes?q=lydia`, { headers: { cookie: 'gg_role=helper' } })).text()
    check('no Lydia tag or history in the page', !/\\?"Lydia\\?"/.test(html.replace(/PEOPLE|ROLE_LABEL/g, '')) && !/last_made\\?":\\?"2/.test(html))
    await p.close()
  },
}

for (const [name, run] of Object.entries(tests)) {
  if (only && !name.includes(only)) continue
  console.log(`\n${name}`)
  try { await run() } catch (e) { check('ran to the end', false, e.message.slice(0, 200)) }
}
await browser.close()
console.log(failed ? `\n${failed} failed` : '\nall passed')
process.exit(failed ? 1 : 0)
