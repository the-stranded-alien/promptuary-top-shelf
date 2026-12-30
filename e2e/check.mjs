// Real-Chrome check of the production build: npm run build && npm run test:browser
// Serves dist/ itself. Covers the shelf, a topic, the reader's own data, offline, axe, icons and overflow.
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'

const OUT = resolve(process.argv[2] || 'e2e/out')
mkdirSync(OUT, { recursive: true })
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.xml': 'text/xml', '.json': 'application/json' }
const server = createServer((req, res) => {
  let p = join('dist', decodeURIComponent(new URL(req.url, 'http://x').pathname)), code = 200
  if (!extname(p)) p = join(p, 'index.html')
  if (!existsSync(p)) { if (extname(req.url)) { res.writeHead(404); return res.end() } p = 'dist/404.html'; code = 404 }
  res.writeHead(code, { 'content-type': TYPES[extname(p)] ?? 'text/plain' }); res.end(readFileSync(p))
}).listen(0)
await new Promise((r) => server.on('listening', r))
const BASE = `http://localhost:${server.address().port}`
const AXE = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
// Small cards are all alike. While axe looks, the first thirty of each board stand for the rest
const ALIKE = () => {
  const { axe } = window, run = axe.run, style = document.head.appendChild(document.createElement('style'))
  style.textContent = '.cards.is-small > :nth-child(n+31) { display: none }'; style.disabled = true
  axe.run = async (...a) => { style.disabled = false; try { return await run(...a) } finally { style.disabled = true } }
}
const { meta, topics } = JSON.parse(readFileSync('dist/data/today.json', 'utf8'))
const [first, second] = topics, far = topics[Math.min(400, meta.ranked - 1)]
const fileOf = (id) => JSON.parse(readFileSync(`dist/data/topics/${id}.json`, 'utf8'))
const ranked = topics.filter((t) => t.rank).sort((a, b) => a.rank - b.rank)
const dayBefore = new Date(Date.parse(`${meta.day}T12:00:00Z`) - 864e5).toISOString().slice(0, 10)
const mixed = topics.find((t) => t.rank && new Set(fileOf(t.id).stories.map((s) => s.kind)).size > 1)
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const K = 'promptuary-top-shelf:'
const SEEN = { [`${K}last-version`]: version }
const settings = (more) => ({ [`${K}settings`]: JSON.stringify({ theme: 'light', highContrast: 'system', reduceMotion: 'system', reduceTransparency: 'system', show: 100, showHeadlines: true, rememberHistory: true, ...more }) })
const LIB = { [`${K}library`]: JSON.stringify({ following: [second.id, far.id], opened: [{ id: second.id, at: Date.now() - 3 * 864e5 }, { id: first.id, at: Date.now() - 9e7 }] }) }

const browser = await chromium.launch({ channel: 'chrome' })
const problems = []
const ok = (cond, name) => { console.log(`${cond ? '✔' : '✘'} ${name}`); if (!cond) problems.push(name); if (!cond && process.env.CI) console.log(`::error::${name}`) }

async function open(path = '/', { width = 1280, height = 820, storage = {}, worker = false, ...more } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: worker ? 'allow' : 'block', ...more })
  await ctx.addInitScript(([s, windows]) => {
    if (windows) Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'Win32' }) // Ctrl+K is wider than ⌘K
    if (!sessionStorage.seeded) { sessionStorage.seeded = 1; for (const k in s) localStorage.setItem(k, s[k]) }
  }, [storage, [1024, 1100].includes(width)])
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !(worker && /ERR_FAILED/.test(m.text())) && !/ERR_INTERNET_DISCONNECTED|status of 404/.test(m.text())) problems.push(`console: ${m.text()}`) })
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !/^(data|blob):/.test(r.url())) problems.push(`outside request: ${r.url()}`) })
  await page.goto(BASE + path)
  await page.getByRole('button', { name: 'Settings', exact: true }).waitFor()
  return page
}
const h1 = (page, name) => page.getByRole('heading', { level: 1, name, exact: true })
const dialog = (page) => page.locator('dialog[open]').waitFor()
const section = (page, name) => page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name, exact: true }).click()
const settingsAt = async (page, name) => { await page.getByRole('button', { name: 'Settings', exact: true }).click(); await section(page, name) }
const follows = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{"following":[]}').following, `${K}library`)
const focused = (page) => page.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent)

async function looks(width, height, theme, contrast) {
  const tag = `${width}-${theme}${contrast ? '-hc' : ''}`
  const page = await open('/', { width, height, storage: { ...settings({ theme, highContrast: contrast ? 'on' : 'off' }), ...LIB, ...(width === 390 ? {} : SEEN) } })
  const audit = async (state) => {
    await page.waitForTimeout(60)
    if (!(await page.evaluate(() => !!window.axe))) { await page.addScriptTag({ content: AXE }); await page.evaluate(ALIKE) }
    const found = await page.evaluate(async () => (await window.axe.run(document.querySelector('dialog[open]') ?? document)).violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3)}`))
    for (const v of found) problems.push(`${tag} ${state}: axe ${v}`)
    const other = await page.evaluate(() => {
      const out = []
      if (document.documentElement.scrollWidth > innerWidth) out.push('sideways scrolling from ' + [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.backdrop, .scroll-x, .table-wrap, pre, svg')).map((e) => `${e.tagName}.${e.className}`).slice(0, 4))
      const row = [...document.querySelectorAll('.nav-row > *')].map((e) => e.getBoundingClientRect()).filter((r) => r.width)
      row.forEach((r, i) => { if (i && r.left < row[i - 1].right - 1) out.push('header items overlap') })
      const nav = document.querySelector('.nav-row nav'); if (nav && nav.scrollWidth > nav.clientWidth + 1 && nav.clientWidth) out.push(`the header's links don't fit (${nav.scrollWidth} in ${nav.clientWidth})`)
      for (const el of document.querySelectorAll('.ip svg *')) { const c = getComputedStyle(el); if (/rgb\(10, 11, [1-4]\)/.test(c.fill + c.stroke)) out.push(`icon without a colour: ${el.closest('.ip').className}`) }
      return [...new Set(out)]
    })
    for (const v of other) problems.push(`${tag} ${state}: ${v}`)
    await page.screenshot({ path: `${OUT}/${tag}-${state}.png` })
  }
  await audit('home')
  if (width === 390) await page.getByRole('complementary', { name: /^What's new/ }).getByRole('button', { name: 'Close' }).click()
  await page.keyboard.press('ControlOrMeta+k'); await dialog(page); await audit('search'); await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Help', exact: true }).click(); await dialog(page); await audit('help'); await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  for (const name of ['Appearance', 'Accessibility', 'The shelf', 'Features', 'App', 'Versions', 'About', 'Storage']) { await section(page, name); await audit(`settings-${name}`) }
  await page.getByRole('button', { name: 'Delete the topics you opened' }).click(); await audit('toast')
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click(); await page.keyboard.press('Escape')
  if (width < 1024) { await page.getByRole('button', { name: 'Open menu' }).click(); await audit('menu') }
  for (const path of [`/t/${second.id}`, '/t/agent-browsers', '/t/mcp', '/today?show=1000', '/?q=browser', '/today?sort=climbing', `/day/${meta.from}`, '/following', '/about', '/skills', '/t/code-mode']) {
    await page.goto(BASE + path)
    if (path.startsWith('/t/')) await page.locator('.story').first().waitFor()
    else if (path === '/following') await page.locator('.follow ul a').first().waitFor()
    else if (path === '/skills') await page.locator('.tools li').first().waitFor()
    else if (path !== '/about') await page.locator('.spine').first().waitFor().then(() => page.locator('.topic-card').nth(path.includes('q=') ? 3 : 20).waitFor())
    if (path.includes('q=')) await page.locator('#f-stories').waitFor()
    await audit(path.replace(/\W+/g, '-').slice(1))
    if (path.startsWith('/?q')) { await page.getByRole('combobox', { name: 'In buzz' }).click(); await audit('dropdown'); await page.keyboard.press('Escape') }
    if (path.startsWith('/day')) { await page.getByRole('button', { name: /^Choose a day/ }).click(); await audit('calendar'); await page.getByRole('combobox', { name: 'Month' }).click(); await audit('calendar-month') }
  }
  await page.context().close()
}

async function shelf() {
  const page = await open('/', { storage: SEEN })
  const cards = page.locator('.topic-card')
  ok(await page.title() === 'Top Shelf' && await h1(page, 'Everything buzzing in AI').count() === 1, 'the tab says Top Shelf')
  await page.waitForFunction((n) => document.querySelectorAll('.topic-card').length === n, topics.length)
  ok(topics.length > 700 && (await cards.first().innerText()).includes(first.name) && await page.locator('.tc-when').count() === topics.length, 'the first page has every topic, and says when each was in buzz')
  const all = page.getByRole('searchbox', { name: 'Search everything' })
  await all.pressSequentially('browser', { delay: 15 })
  ok(await all.inputValue() === 'browser', 'fast typing loses no letter')
  await page.locator('#f-stories').waitFor()
  ok(await page.locator('#f-products').count() === 1 && await page.locator('#f-projects').count() === 1 && await cards.count() > 5, 'one search finds topics, products, projects and stories')
  await all.fill(''); await page.getByRole('combobox', { name: 'In buzz' }).click()
  await page.getByRole('option', { name: 'January 2025', exact: true }).click()
  await page.waitForFunction((n) => document.querySelectorAll('.topic-card').length === n, topics.filter((t) => Number(t.months[0]) >= 6).length)
  ok(true, 'a month shows what was in buzz then')
  const box = page.getByRole('combobox', { name: 'In buzz' })
  const active = () => page.evaluate(() => document.querySelector('.picker-option.is-active span')?.textContent)
  await box.press('Enter'); await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown')
  const second = await active(); await page.keyboard.type('mar'); const typed = await active()
  ok(/ 202\d$/.test(second) && typed.startsWith('March'), 'the dropdown follows the arrow keys and typing')
  await page.keyboard.press('Escape')
  ok(await page.getByRole('listbox').count() === 0 && await box.innerText() === 'January 2025', 'Escape closes it and changes nothing')
  await box.press('Enter'); await page.keyboard.press('Home'); await page.keyboard.press('Enter')
  await page.waitForFunction((n) => document.querySelectorAll('.topic-card').length === n, topics.length)
  ok(await page.locator('select, input[type=date]').count() === 0, "and nothing is the browser's own")
  await page.goto(`${BASE}/skills`); await page.locator('.tools li').first().waitFor()
  const skills = topics.filter((t) => t.skill)
  ok(await page.locator('.skills > li').count() === skills.length && await page.locator('.skills > li:not(:has(.starts a))').count() === 0 && await page.locator('.movers li').count() > 6, 'Skills has every skill with a first page, and what is on the rise')
  await page.getByRole('radio', { name: 'New', exact: true }).click()
  await page.waitForFunction((n) => document.querySelectorAll('.skills > li').length === n, skills.filter((t) => t.skill === 'new').length)
  await page.goto(`${BASE}/?group=skills`)
  await page.waitForFunction((n) => document.querySelectorAll('.topic-card').length === n, skills.length)
  await page.goto(`${BASE}/t/mcp`); await page.locator('.learn .starts a').first().waitFor()
  ok(true, 'skills can be chosen by level, on the shelf, and say why on their own page')
  await page.goto(`${BASE}/?sort=climbing`); await page.waitForURL('**/today?sort=climbing')
  const curated = topics.find((t) => t.line && fileOf(t.id).picks)
  if (curated) { await page.goto(`${BASE}/t/${curated.id}`); await page.locator('.now').waitFor() }
  if (curated) ok(await page.locator('.now li a').count() === await page.locator('.now li').count() && await page.locator('.picks li').count() > 1, 'a curated topic says what matters now, with sources, and what is worth reading')
  await page.goto(`${BASE}/t/starlink/`); await page.waitForURL(/\/t\/spacex\/?$/); await h1(page, 'SpaceX').waitFor()
  ok(true, 'a topic that left sends people on')
  await page.goto(`${BASE}/t/agent-browsers`); await page.locator('#products').waitFor()
  ok(await page.locator('.products li').count() > 8 && await page.locator('.projects li').count() > 5 && await page.locator('#releases li').count() > 2, 'a topic has its products, projects and releases')

  await page.goto(`${BASE}/today`)
  await page.waitForFunction((name) => document.querySelectorAll('.topic-card').length === 100 && document.querySelector('.topic-card').innerText.includes(name), ranked[0].name).catch(() => {})
  ok(await cards.count() === 100 && (await cards.first().innerText()).includes(ranked[0].name), `today's shelf has a hundred cards, with the day's number one first (${await cards.count()}, ${(await cards.first().innerText()).slice(0, 60).replace(/\n/g, ' ')})`)
  await page.getByRole('radio', { name: 'All', exact: true }).click()
  await page.waitForFunction(() => document.querySelectorAll('.topic-card').length > 500)
  ok(await cards.count() === meta.ranked, 'and all of them when asked')
  await page.getByRole('searchbox', { name: 'Find a topic' }).fill(ranked[400].name)
  await page.waitForFunction((name) => document.querySelector('.topic-card h3')?.textContent === name && document.querySelectorAll('.topic-card').length < 50, ranked[400].name)
  ok(true, 'a topic far down can be found by name')
  await page.getByRole('searchbox', { name: 'Find a topic' }).fill('zzzz')
  await page.getByRole('button', { name: 'Clear the search' }).click()
  await page.waitForFunction(() => document.querySelectorAll('.topic-card').length === 100)
  const group = meta.groups[1]
  await page.getByRole('button', { name: group.label, exact: true }).click()
  await page.waitForFunction((n) => { const all = [...document.querySelectorAll('.tc-group')]; return all.length && all.every((g) => g.textContent === n) }, group.label)
  ok(true, 'one kind of topic can be shown')
  await page.goto(`${BASE}/today`); await page.getByRole('button', { name: 'The day before' }).click()
  await page.waitForURL(`**/day/${dayBefore}`)
  const past = JSON.parse(readFileSync(`dist/data/days/${dayBefore}.json`, 'utf8'))
  await page.waitForFunction((name) => document.querySelector('.topic-card h3')?.textContent === name, topics.find((t) => t.id === past.topics[0][0]).name)
  ok(true, "another day shows that day's shelf")
  await page.getByRole('button', { name: /^Choose a day/ }).click()
  await page.getByRole('combobox', { name: 'Month' }).click(); await page.getByRole('option', { name: 'January 2025', exact: true }).click()
  await page.getByRole('button', { name: /^Tuesday,? 28 January 2025$/ }).click(); await page.waitForURL('**/day/2025-01-28')
  await page.getByRole('button', { name: /^Choose a day/ }).click()
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('PageDown'); await page.keyboard.press('PageUp'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Escape')
  ok(/^Choose a day/.test(await focused(page)) && await page.getByRole('dialog').count() === 0, 'the calendar jumps to a month, opens a day, and Escape gives the focus back')
  await page.goto(`${BASE}/day/2020-01-01`); await h1(page, "There's no shelf for this day").waitFor()
  await page.goto(`${BASE}/today?sort=climbing`); await cards.first().waitFor()
  const top = topics.filter((t) => t.rank && t.rank <= 500).sort((a, b) => b.score - b.weekAgo - (a.score - a.weekAgo))[0]
  await page.waitForFunction((name) => document.querySelector('.topic-card h3')?.textContent === name, top.name)
  ok(true, 'Climbing puts the biggest gain first')

  await page.keyboard.press('ControlOrMeta+k'); await dialog(page)
  await page.keyboard.type(far.name.toUpperCase()); await page.waitForTimeout(150); await page.keyboard.press('Enter')
  await h1(page, far.name).waitFor()
  ok(await page.title() === `${far.name} · Top Shelf`, '⌘K finds a topic and opens it, and the tab names it')

  await page.goto(`${BASE}/t/${mixed.id}`); await page.locator('.story').first().waitFor()
  const file = fileOf(mixed.id)
  const dates = await page.locator('.story > a').evaluateAll((all) => all.map((a) => a.href))
  const at = new Map(file.stories.map((s) => [new URL(s.url).href, s.at]))
  ok(dates.length > 1 && dates.every((u, i) => !i || at.get(dates[i - 1]) >= at.get(u)), "a topic's stories are sorted by date, newest first")
  const kind = file.stories.some((s) => s.kind === 'paper') ? ['Papers', 'paper'] : ['Projects', 'project']
  await page.getByRole('radio', { name: kind[0] }).click()
  ok(await page.locator('.story').count() === Math.min(8, file.stories.filter((s) => s.kind === kind[1]).length), 'and can be narrowed to one kind')
  await page.getByRole('button', { name: 'Follow', exact: true }).click()
  ok((await follows(page))[0] === mixed.id, 'Follow keeps a topic')
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Following' }).click()
  await h1(page, 'Following').waitFor(); await page.locator('.follow').waitFor()
  ok(await page.title() === 'Following · Top Shelf', 'every page names itself in the tab')
  await page.getByRole('button', { name: /^Stop following / }).click()
  ok((await follows(page)).length === 0, 'Stop following takes it off the list')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  ok((await follows(page))[0] === mixed.id, 'and Undo puts it back')

  await page.keyboard.press('?'); await dialog(page)
  ok(await page.getByRole('dialog', { name: 'Help' }).count() === 1 && await focused(page) === 'Search help', '? opens Help')
  await page.getByRole('searchbox', { name: 'Search help' }).fill('another device')
  ok(await page.locator('.topic').count() === 1, 'Help can be searched')
  await page.getByRole('button', { name: 'Open Storage' }).click()
  await page.getByRole('region', { name: 'Storage' }).waitFor()
  ok(true, 'and opens what it describes')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Settings', exact: true }).click(); await dialog(page); await page.keyboard.press('Escape')
  ok(await page.getByRole('dialog').count() === 0 && await focused(page) === 'Settings', 'Escape closes Settings and focus returns')
  for (const path of ['/nowhere/at-all', '/t/not-a-topic']) { await page.goto(BASE + path); await h1(page, "This page isn't here").waitFor() }
  ok(true, 'an unknown address says so')
  await settingsAt(page, 'The shelf'); await page.getByRole('radio', { name: '200' }).click(); await page.keyboard.press('Escape'); await page.goto(`${BASE}/today`)
  await page.waitForFunction(() => document.querySelectorAll('.topic-card').length === 200)
  ok(true, 'a day starts with as many as Settings says')
  await page.context().close()
}

async function data() {
  const page = await open('/today', { storage: { ...settings({ theme: 'sepia', show: 200 }), ...LIB, [`${K}last-version`]: '0.0.1' } })
  ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'sepia', 'the theme is kept')
  await page.waitForFunction(() => document.querySelectorAll('.topic-card').length === 200)
  ok(true, 'and so is how much is shown')
  const card = page.getByRole('complementary', { name: /^What's new/ })
  ok(await card.count() === 1, "someone coming from an older version sees what's new")
  await card.getByRole('button', { name: 'See all versions' }).click(); await dialog(page)
  await page.getByRole('region', { name: 'Versions' }).waitFor()
  ok(true, 'and can open every version')
  await page.reload(); await page.getByRole('button', { name: 'Settings', exact: true }).waitFor()
  ok(await card.count() === 0, 'only once')
  await settingsAt(page, 'Storage')
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Back up', exact: true }).click()])
  ok(/^promptuary-top-shelf-backup-\d{4}-\d\d-\d\d\.json$/.test(file.suggestedFilename()) && await page.getByText(/^Last backup: /).count() === 1, 'the backup has a clear name, and its date is remembered')
  const path = await file.path()
  const before = await follows(page)
  await page.getByRole('button', { name: 'Delete the topics you follow' }).click()
  ok((await follows(page)).length === 0, 'the list can be deleted')
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click()
  ok(`${await follows(page)}` === `${before}`, 'and Undo works with Settings still open')

  const other = await open('/', { storage: { [`${K}library`]: JSON.stringify({ following: [first.id], opened: [] }) } })
  await settingsAt(other, 'Storage')
  await other.locator('input[type=file]').setInputFiles(path)
  await other.locator('.found').waitFor()
  ok((await other.locator('.found').innerText()).includes('2 topics') && (await follows(other)).length === 1, 'a backup says what is in it before anything changes')
  await other.getByRole('button', { name: 'Restore', exact: true }).click()
  ok(`${await follows(other)}` === `${[first.id, ...before]}` && await other.evaluate(() => document.documentElement.dataset.theme) === 'sepia', 'restoring adds the list and brings the settings back')
  await other.getByRole('button', { name: 'Undo', exact: true }).last().click()
  ok(`${await follows(other)}` === first.id && await other.evaluate(() => document.documentElement.dataset.theme) === 'light', 'a restore can be undone')
  await other.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"promptuary-notes","library":{}}') })
  await other.getByText(/This backup is from another app/).waitFor()
  ok((await follows(other)).length === 1, "another app's backup changes nothing")
  await other.context().close()

  // A second tab
  await page.keyboard.press('Escape')
  const tab = await page.context().newPage()
  await tab.goto(BASE); await settingsAt(tab, 'Appearance')
  await tab.getByRole('radio', { name: 'Dark' }).click()
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  ok(true, 'a theme chosen in another tab shows here at once')
  await tab.getByRole('radio', { name: 'Dark' }).press('ArrowRight')
  ok(await tab.evaluate(() => document.activeElement.textContent) !== 'Dark' && await tab.evaluate(() => document.documentElement.dataset.theme) !== 'dark', 'arrow keys move through the themes')
  await page.context().close()

  const visitor = await open('/', { colorScheme: 'dark' })
  ok(await visitor.evaluate(() => document.documentElement.classList.contains('dark')), 'a first visit follows the device')
  await visitor.emulateMedia({ colorScheme: 'light' })
  await visitor.waitForFunction(() => !document.documentElement.classList.contains('dark'))
  ok(await visitor.getByRole('complementary', { name: /^What's new/ }).count() === 0, "keeps following it, and isn't told what's new")
  await visitor.context().close()
}

async function offline() {
  const page = await open('/', { worker: true, storage: SEEN })
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForFunction(() => navigator.serviceWorker.controller)
  await page.goto(`${BASE}/t/${far.id}`); await page.locator('.story').first().waitFor()
  await page.context().setOffline(true)
  await page.goto(BASE); await page.waitForFunction((n) => document.querySelectorAll('.topic-card').length === n, topics.length)
  await page.getByText(/You're offline/).waitFor()
  ok(true, 'the whole shelf opens without a connection, and the page says it is offline')
  await page.goto(`${BASE}/t/${far.id}`); await page.locator('.story').first().waitFor()
  ok(await page.evaluate(() => document.fonts.check('16px "Inter Variable"')), 'so does a topic that was opened before')
  await page.goto(`${BASE}/t/${topics[300].id}`)
  await page.getByText("The stories couldn't be loaded").waitFor()
  ok(true, 'one that was never opened says why')
  await page.context().close()
}

// Every theme, with and without high contrast, on the page that `path` names
async function colours(path) {
  const page = await open(path, { storage: { ...settings(), ...LIB, ...SEEN } })
  await page.addScriptTag({ content: AXE }); await page.evaluate(ALIKE)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await dialog(page)
  const themes = await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio').allInnerTexts()
  for (const theme of themes.map((t) => t.trim()).filter((t) => t !== 'System')) {
    await page.getByRole('radio', { name: theme, exact: true }).click()
    await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme.toLowerCase())
    await page.waitForTimeout(250) // colours that fade must have arrived
    for (const hc of [false, true]) {
      await page.evaluate((on) => document.documentElement.classList.toggle('high-contrast', on), hc)
      const bad = await page.evaluate(async () => {
        const run = async (el) => (await window.axe.run(el, { runOnly: ['color-contrast'] })).violations.flatMap((v) => v.nodes.map((n) => `${n.target.join(' ').slice(-90)} ${n.any[0]?.data?.contrastRatio}`))
        const dialog = document.querySelector('dialog[open]')
        const inside = await run(dialog)
        dialog.close(); const outside = await run(document); dialog.showModal()
        return [...inside, ...outside]
      })
      if (bad.length) problems.push(`${path} ${theme}${hc ? ' high contrast' : ''}: contrast of ${bad.length}: ${bad.slice(0, 3).join(' | ')}`)
    }
  }
  ok(themes.length === 4, `every theme was checked on ${path}`)
  await page.context().close()
}

const jobs = [['shelf', shelf], ['data', data], ['offline', offline], ...['/', '/today', '/?q=browser', '/t/agent-browsers', '/following', '/about', '/skills'].map((p) => [`colours ${p}`, () => colours(p)])]
const add = (w, h, theme, hc = false) => jobs.push([`${w}-${theme}`, () => looks(w, h, theme, hc)])
for (const theme of ['light', 'dark', 'sepia']) add(1280, 820, theme)
add(1280, 820, 'light', true); add(1280, 820, 'dark', true)
add(390, 844, 'light'); add(390, 844, 'dark'); add(320, 640, 'light'); add(768, 900, 'sepia'); add(1100, 760, 'light'); add(1024, 760, 'dark'); add(1440, 900, 'light')
// PART=1/3 runs the first third, so that three can run beside each other
const [part, parts] = (process.env.PART ?? '1/1').split('/').map(Number)
if (!(part >= 1 && part <= parts)) { console.error('PART should read 1/2: the first of two parts'); process.exit(1) }
jobs.splice(0, jobs.length, ...jobs.filter((_, i) => i % parts === part - 1))
// Five at a time: more than that starves the pages and waits time out
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let job; (job = jobs.shift());) {
    const t = Date.now()
    await job[1]().catch((e) => problems.push(`${job[0]}: ${e.stack.slice(0, 600)}`))
    if (process.env.TIMES) console.log(`  ${job[0]}: ${Math.round((Date.now() - t) / 1000)} s`)
  }
}))
await browser.close(); server.close()
console.log(problems.length ? `\n${[...new Set(problems)].join('\n')}\n\n${problems.length} problem(s)` : '\nALL CHECKS PASSED')
process.exitCode = problems.length ? 1 : 0
