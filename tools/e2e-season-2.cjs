// Season 2: Snow Pups (owner, 3 Dec 2026: "Snow Pups, 7 Dec – 2 Jan", four chapters, Season 1's prizes) end to end
// against tools/mock-pay-server.mjs: in chapter 1 the map card, countdown, prizes, rules page and a counted run all
// name Season 2; nothing still says Season 1.
//   node tools/mock-pay-server.mjs dist 8864 &   then   node tools/e2e-season-2.cjs http://127.0.0.1:8864 [shots]
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:8864';
const shots = process.argv[3] || null;
const GAME = `${base}/play/index.html`;
const results = [];
const check = (ok, label, extra = '') => { results.push({ ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? `  (${extra})` : ''}`); };
const post = (path, body) => fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }).then(r => r.json());
const flat = t => t.replace(/\n+/g, ' | ');
const CH1 = '2026-12-09T15:00:00Z'; // Wed 9 Dec, 10 am New York: chapter 1 of Season 2
const LINEUP = ['A free night of boarding', 'A free day of daycare and a free exit bath', 'A free exit bath'];
// The game's own wording, or the Graduation Day site's longer one ("Monday 7 December 2026 … (New York time)").
const RULES = /^Season 2: Snow Pups runs from (Mon 7 Dec 2026|Monday 7 December 2026), 12:00 am, to (Sat 2 Jan 2027|Saturday 2 January 2027), 11:59 pm \(New York( time)?\), in four chapters\./;

async function closeSheets(page) {
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(500);
    const b = await page.$(['Collect', "Let's go", 'OK', 'Yay!', 'Play the game', 'Keep playing here'].map(n => `.sheet button:text-is("${n}")`).join(', '));
    if (!b) return;
    await b.click({ force: true });
  }
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  await post('/mock/clock', { now: CH1 });
  await post('/mock/week-prizes', { week: '2026-12-07', labels: LINEUP, approved: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.clock.setSystemTime(new Date(CH1));
  // The hub's copy of the game calls Graduation Day's live server by its address: send those calls to the mock instead.
  if (process.env.ROUTE_LIVE === '1') await context.route('https://pawtastic-graduation.lovable.app/**', async route => {
    const response = await route.fetch({ url: route.request().url().replace('https://pawtastic-graduation.lovable.app', base) });
    await route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true' } });
  });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());

  await page.goto(GAME, { waitUntil: 'networkidle' });
  await page.fill('input[type=text]', 'Max');
  await page.click('.home-choice:has-text("Hawthorne")');
  await page.click('text=Start school');
  await page.waitForTimeout(700);
  await closeSheets(page);
  await page.goto(GAME, { waitUntil: 'networkidle' }); await closeSheets(page); await page.waitForTimeout(900);
  const card = await page.innerText('.weekly-card').catch(() => '');
  check(/Season 2: Snow Pups · Chapter 1 of 4 · season ends Sat 2 Jan/i.test(card), 'map: Season 2, chapter 1 of 4, ends Sat 2 Jan', flat(card).slice(0, 160));
  check(/Season ends in 24d 1[34]h/i.test(card), 'map: countdown to Sat 2 Jan 11:59 pm New York', (card.match(/Season ends in [^\n]*/i) || [''])[0]);
  check(/1st a free night of boarding, 2nd a free day of daycare and a free exit bath, 3rd a free exit bath/.test(card) && /When the season ends/.test(card), 'map: the approved Season 2 prizes, given when it ends');
  check(!/Season 1/.test(card), 'map: nothing says Season 1');
  if (shots) await page.locator('.weekly-card').screenshot({ path: `${shots}/season2-map-card.png` });

  // Season 2 skins in the Shop (owner, 4 Dec 2026): three Snow Pups skins, bought with Treats, worn at once.
  await page.evaluate(() => { const w = JSON.parse(localStorage.getItem('pawtastic-gd-wallet-v1')); w.treats.free = 250; localStorage.setItem('pawtastic-gd-wallet-v1', JSON.stringify(w)); });
  await page.goto(GAME, { waitUntil: 'networkidle' }); await closeSheets(page);
  await page.click('button:has-text("Shop")', { force: true }); await page.waitForTimeout(800);
  const shop = await page.innerText('body');
  const ids = await page.$$eval('.skin-item', els => els.map(e => e.getAttribute('data-skin')));
  check(/Season 2 skins/.test(shop) && /Sold during Season 2, until Sat 2 Jan\. Yours to keep\./.test(shop) && !/Season 1 skins/.test(shop), 'Shop: "Season 2 skins", sold until Sat 2 Jan');
  check(ids.join('|') === 's2-hot-cocoa|s2-frost-flyer|s2-snow-pup-legend', 'Shop: Hot Cocoa, Frost Flyer, Snow Pup Legend', ids.join('|'));
  if (shots) await page.locator('.skin-item').first().locator('xpath=ancestor::section[1]').screenshot({ path: `${shots}/season2-skins-shop.png` }).catch(() => {});
  await page.click('.skin-item[data-skin="s2-hot-cocoa"]');
  await page.click('.sheet button:text-is("Confirm")'); await page.waitForTimeout(900);
  const w = await page.evaluate(() => JSON.parse(localStorage.getItem('pawtastic-gd-wallet-v1')));
  const pup = await page.evaluate(() => JSON.parse(localStorage.getItem('pawtastic-my-pup-v1') ?? 'null'));
  check(w.inventory.skin === 's2-hot-cocoa' && w.treats.free === 150 && pup?.skin === 's2-hot-cocoa', 'bought Hot Cocoa for 100 Treats, worn at once, picture published for the hub', JSON.stringify({ skin: w.inventory.skin, free: w.treats.free, pup: pup?.skin }));
  await page.goto(GAME, { waitUntil: 'networkidle' }); await closeSheets(page);

  await page.click('button[aria-label="Sound and effects"]', { force: true });
  await page.waitForTimeout(300);
  await page.click('.sheet button:text-is("Game rules & privacy")');
  await page.waitForSelector('section.rules'); await page.waitForTimeout(800);
  const rules = await page.$$eval('section.rules p', els => els.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
  check(rules.some(t => RULES.test(t)) && !rules.some(t => /^Season 1/.test(t)), 'rules page: the Season 2 paragraph with its dates', (rules.find(t => /^Season/.test(t)) || '').slice(0, 140));

  await page.goto(`${GAME}?debug=1`, { waitUntil: 'networkidle' }); await closeSheets(page);
  await page.click('.weekly-card button:has-text("Play")');
  await page.waitForFunction(() => !!window.__pawtasticChallenge);
  const week = await page.evaluate(() => window.__pawtasticChallenge.week);
  for (let i = 0; i < 25; i++) await page.evaluate(async () => { const c = window.__pawtasticChallenge; const m = c.validMove(); await c.swap(m.a, m.b); });
  await page.waitForSelector('.sheet .big-score', { timeout: 15000 });
  const sheet = await page.innerText('.sheet');
  check(week === '2026-12-07' && /Season 2: Snow Pups · Chapter 1/i.test(sheet), 'run: played on the 7 Dec board, result names Season 2, chapter 1', `${week} · ${flat(sheet).slice(0, 120)}`);
  if (shots) await page.screenshot({ path: `${shots}/season2-run-result.png` });

  check(errors.length === 0, 'no page errors', errors.join(' / '));
  await browser.close();
  const failed = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
