// The pricing and per-turn figures this package publishes, tested without a
// device: node --test (no dependencies).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createUsageHud, foldLog, turnText } from '../lib/usage-hud.js';
import { isPeak, money, priceAt } from '../lib/cost-banner.js';

const BEIJING = 8 * 3600_000;
const at = (y, m, d, hh, mm) => Date.UTC(y, m - 1, d, hh, mm) - BEIJING;

const message = (turn, step, time, model, usage) => ({
  type: 'assistant/message',
  time,
  data: { turn, step, usage, message: { source: { model } } },
});

test('peak windows are Beijing weekdays, half price elsewhere', () => {
  assert.equal(isPeak(at(2026, 11, 26, 9, 0)), true);
  assert.equal(isPeak(at(2026, 11, 26, 11, 59)), true);
  assert.equal(isPeak(at(2026, 11, 26, 12, 0)), false);
  assert.equal(isPeak(at(2026, 11, 26, 23, 59)), false);
  assert.equal(isPeak(at(2026, 11, 28, 10, 0)), false, 'Saturday is off-peak');
  assert.deepEqual(priceAt('deepseek-v4-pro', at(2026, 11, 26, 10, 0)), { miss: 9, hit: 0.3, output: 27, peak: true });
  assert.deepEqual(priceAt('deepseek-flash', at(2026, 11, 26, 20, 0)), { miss: 1, hit: 0.02, output: 4, peak: false });
});

test('money rounds up to the fen and never shows 0.00', () => {
  assert.equal(money(0.105), '0.11');
  assert.equal(money(0.001), '<0.01');
  assert.equal(money(3.091), '3.10', 'rounds up, so a bill is never understated');
});

test('each turn is priced where it happened', () => {
  const events = [
    message(1, 1, at(2026, 11, 26, 20, 0), 'deepseek-flash', { inputTokens: 100_000, outputTokens: 10_000 }),
    message(2, 1, at(2026, 11, 26, 10, 0), 'deepseek-v4-pro', { inputTokens: 10_000, outputTokens: 1_000 }),
  ];
  const log = foldLog(events, { now: () => at(2026, 11, 26, 21, 0) });
  assert.equal(log.tokens, 121_000);
  assert.equal(turnText(log.turns.get(1)), '本轮 ¥0.14');
  assert.equal(turnText(log.turns.get(2)), '本轮 ¥0.12');
  assert.equal(log.peakTokens, 11_000);
  assert.equal(log.offTokens, 110_000);
});

test('a retried attempt is not billed twice; a retry start bills again', () => {
  const twice = [
    message(1, 1, at(2026, 11, 27, 20, 0), 'deepseek-flash', { inputTokens: 1_000 }),
    message(1, 1, at(2026, 11, 27, 20, 0), 'deepseek-flash', { inputTokens: 1_000 }),
  ];
  assert.equal(foldLog(twice, { now: () => at(2026, 11, 27, 20, 1) }).tokens, 1_000);

  const retried = [
    message(1, 1, at(2026, 11, 27, 20, 0), 'deepseek-flash', { inputTokens: 1_000 }),
    { type: 'llm/retry-started', time: at(2026, 11, 27, 20, 0), data: { turn: 1, step: 1 } },
    message(1, 1, at(2026, 11, 27, 20, 0), 'deepseek-flash', { inputTokens: 1_000 }),
  ];
  const log = foldLog(retried, { now: () => at(2026, 11, 27, 20, 1) });
  assert.equal(log.tokens, 2_000);
  assert.equal(log.requests, 2);
});

test('the strip and the panel read the same numbers', () => {
  const events = [message(1, 1, at(2026, 11, 26, 20, 0), 'deepseek-flash', { inputTokens: 900_000, outputTokens: 10_000 })];
  const log = foldLog(events, { now: () => at(2026, 11, 26, 21, 0) });
  assert.equal(log.tokens, 910_000);
  assert.equal(turnText(log.turns.get(1)), '本轮 ¥0.94');
});

test('the strip leads with this turn, then the session total, within 24 chars', async () => {
  const emitted = [];
  const handlers = new Map();
  const ctx = {
    on(name, fn) { handlers.set(name, fn); },
    get() { return undefined; },
    dshGo: { strip: () => () => {}, panel: () => () => {}, turnNote: () => () => {}, on: () => () => {} },
  };
  const hud = createUsageHud(ctx, { now: () => at(2026, 11, 28, 20, 1) });
  handlers.get('session/event')({ id: 's1' }, message(1, 1, at(2026, 11, 28, 20, 0), 'deepseek-flash', { inputTokens: 100_000, outputTokens: 10_000 }));
  const stop = hud.strip.data({ sessionId: 's1' }, (d) => emitted.push(d));
  await new Promise((r) => setTimeout(r, 20));
  stop();
  const text = emitted.at(-1)?.text ?? '';
  assert.match(text, /^(?:\u26a0 )?\u672c\u8f6e\u00a5/, 'leads with this turn (optional risk glyph)');
  assert.ok(text.includes('\u4f1a\u8bdd\u00a5'), 'then the session total');
  assert.ok([...text].length <= 24, `24-char strip budget, got ${[...text].length}: ${text}`);
});
