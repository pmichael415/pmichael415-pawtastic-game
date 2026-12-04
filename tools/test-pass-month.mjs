// Pup Pass, as approved in Lovable on 19 Nov 2026 and now in the game's source (owner, 4 Dec 2026: "restore, keep my
// edits"): 40 points per tier and a read-only calendar preview. passPreview is the hub's function and passMonthPreview
// the Graduation site's; both stay, because each site's own tests run them from the shipped game.
//   node --test tools/test-pass-month.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PASS } from '../src/economy/catalog.js';
import { defaultState } from '../src/economy/wallet.js';
import * as prog from '../src/economy/progression.js';

const ny = (d, hour = 12, offset = 5) => Date.parse(`${d}T${String(hour + offset).padStart(2, '0')}:00:00Z`);
const st = pass => ({ pass: { active: false, autoRenew: false, startedOn: null, renewsOn: null, month: null, points: 0, claimedFree: [], claimedPremium: [], countedDay: null, countedToday: 0, ...pass } });

test('40 points per tier over 20 tiers; nothing else in the pass changes', () => {
  assert.equal(PASS.pointsPerTier, 40);
  assert.equal(PASS.tiers, 20);
  assert.equal(PASS.usd, 4.99);
  assert.deepEqual(PASS.points, { first: 20, each: 5, maxLevelsPerDay: 10, minMoves: 5 });
});

// The Graduation site's checks (its month preview is now this same function).
test("passPreview, as the Graduation site checks it: days left, the most points and tier still reachable this month", () => {
  for (const [d, days] of [['2026-02-01', 28], ['2026-11-01', 30], ['2026-12-01', 31]]) {
    const p = prog.passPreview(st({}).pass, ny(d));
    assert.equal(p.daysLeft, days); assert.equal(p.maxPoints, 65 * days); assert.equal(p.maxTier, 20);
  }
  assert.equal(prog.passPreview(st({}).pass, ny('2026-12-31')).resetOn, '2027-01-01');
  const d = '2026-11-25';
  assert.deepEqual({ ...prog.passPreview(st({ month: '2026-11', points: 300, countedDay: d, countedToday: 4 }).pass, ny(d)) }, { today: d, resetOn: '2026-12-01', daysLeft: 6, points: 300, remainingToday: 30, tier: 7, maxPoints: 300 + 30 + 65 * 5, maxTier: 16 });
  // A track from last month: its points and its count for today don't carry over.
  assert.equal(prog.passPreview(st({ month: '2026-10', points: 800, countedDay: d, countedToday: 3 }).pass, ny(d)).maxPoints, 65 * 6);
});

test("passPreview (the hub's): late joins, today's remaining points, and the New York day boundary", () => {
  const noon = key => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d, 17); };
  assert.deepEqual({ ...prog.passPreview(defaultState().pass, noon('2026-11-19')) }, { today: '2026-11-19', resetOn: '2026-12-01', daysLeft: 12, points: 0, remainingToday: 65, maxTier: 19, tier: 0, maxPoints: 65 * 12 });
  assert.equal(prog.passPreview(defaultState().pass, noon('2026-11-18')).maxTier, 20);
  assert.equal(prog.passPreview(null, Date.UTC(2026, 11, 1, 4, 59, 59)).today, '2026-11-30');
  assert.equal(prog.passPreview(null, Date.UTC(2026, 11, 1, 5, 0, 0)).resetOn, '2027-01-01');
});

test('the wallet\'s pass status carries the preview both sites read', async () => {
  const { createWallet } = await import('../src/economy/wallet.js');
  let saved = null; const t = { now: ny('2026-11-20') };
  const w = createWallet({ storage: { load: () => saved, save: s => { saved = JSON.parse(JSON.stringify(s)); } }, now: () => t.now });
  const pv = w.passStatus().preview;
  assert.equal(pv.resetOn, '2026-12-01'); assert.equal(pv.daysLeft, 11);
  assert.deepEqual(pv, prog.passPreview(w.state.pass, t.now)); // the hub checks it is exactly passPreview at the wallet's clock
  assert.ok('maxPoints' in pv && 'remainingToday' in pv && 'maxTier' in pv && 'tier' in pv); // the Graduation site reads maxPoints
});

test('wording: premium rewards only at the tiers reached, Stripe states the real renewal, the preview before the agreement', () => {
  const src = ['src/ui/payments.js', 'src/ui/screens/shop.js', 'src/ui/screens/pass.js'].map(f => readFileSync(f, 'utf8')).join('\n');
  assert.doesNotMatch(src, /all 20 tiers|on all \$\{PASS\.tiers\} tiers/);
  assert.equal(src.match(/[Pp]remium rewards at the tiers you reach/g)?.length, 4);
  assert.match(src, /Stripe confirms your billing renewal date at checkout\./);
  const ui = readFileSync('src/ui/screens/pass.js', 'utf8');
  assert.ok(ui.indexOf('passPreviewNote(backend.passStatus().preview)') > -1 && ui.indexOf('passPreviewNote(status.preview)') > -1);
});

test('game disclosures (11 Nov 2026): a button in the Sound sheet and a section on the rules page', () => {
  const sheet = readFileSync('src/ui/sound-sheet.js', 'utf8'), rules = readFileSync('src/ui/screens/rules.js', 'utf8');
  assert.match(sheet, /href: 'https:\/\/pawtastic-graduation\.lovable\.app\/disclosures'[^)]*\}, 'Game disclosures'\)/);
  assert.match(rules, /'Game disclosures'/);
  assert.match(rules, /Graduation Day is an entertainment game, not animal-care, veterinary or professional advice\. Scores, Treats and items are game mechanics only\. /);
});
