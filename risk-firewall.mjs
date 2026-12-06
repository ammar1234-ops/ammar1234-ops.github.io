// Deterministic risk firewall (roadmap guide 4/5; Ammar, 4 Dec 2026, "Do all 4", APR-000251).
// Pure code, no model, no network: every order intent passes through evaluateOrder() before review. A real-money
// order is always refused here, whatever the policy says; a policy can only be stricter than the hard limits below.
export const HARD_LIMITS = Object.freeze({ maxLeverage: 100, maxMarginPctOfCash: 1, maxQuoteAgeMs: 90_000, duplicateWindowMs: 10_000, maxCollarPct: 0.05 });

// Paper keeps today's simulator freedoms (up to 100x, as the ticket explains) but still enforces the guards.
export const PAPER_POLICY = Object.freeze({ mode: 'paper', maxLeverage: 100, maxMarginPctOfCash: 1, dailyLossLockPct: 0.5, maxQuoteAgeMs: 90_000, duplicateWindowMs: 10_000, collarPct: 0.05 });
// The policy any future connected account starts on. It isn't used for orders today: real orders are refused.
export const LIVE_DEFAULT_POLICY = Object.freeze({ mode: 'live', maxLeverage: 1, maxMarginPctOfCash: 0.1, dailyLossLockPct: 0.02, maxQuoteAgeMs: 10_000, duplicateWindowMs: 30_000, collarPct: 0.01 });

/** Clamp a requested policy to the hard limits: a policy can tighten, never loosen. */
export function effectivePolicy(policy = PAPER_POLICY) {
  const p = { ...PAPER_POLICY, ...policy };
  return { ...p, maxLeverage: Math.min(p.maxLeverage, HARD_LIMITS.maxLeverage), maxMarginPctOfCash: Math.min(p.maxMarginPctOfCash, HARD_LIMITS.maxMarginPctOfCash),
    maxQuoteAgeMs: Math.min(p.maxQuoteAgeMs, HARD_LIMITS.maxQuoteAgeMs), duplicateWindowMs: Math.max(p.duplicateWindowMs, HARD_LIMITS.duplicateWindowMs), collarPct: Math.min(p.collarPct, HARD_LIMITS.maxCollarPct) };
}

/**
 * order:   {mode:'paper'|'live', product, side:'buy'|'sell', margin, leverage, limitPrice?}
 * context: {quote:{last, observed_at}, cash, dayStartEquity, equity, equityKnown?:boolean, recentOrders:[{product, side, margin, t}], killSwitch:boolean, now}
 * returns  {allowed, checks:[{id, pass, detail}], reason}  (reason = first failed check, in plain words)
 */
export function evaluateOrder(order, context, policy = PAPER_POLICY) {
  const p = effectivePolicy(policy), now = context.now ?? Date.now(), checks = [];
  const add = (id, pass, detail) => checks.push({ id, pass: !!pass, detail });
  add('real_money_refused', order.mode === 'paper', order.mode === 'paper' ? 'Paper order.' : 'Real-money orders are refused. NAVAURIC is paper only.');
  add('kill_switch', !context.killSwitch, context.killSwitch ? 'The kill switch is on. New orders are stopped until you turn it off.' : 'Kill switch off.');
  const last = Number(context.quote?.last), age = now - Date.parse(context.quote?.observed_at);
  add('fresh_price', last > 0 && Number.isFinite(age) && age >= -5000 && age <= p.maxQuoteAgeMs,
    last > 0 && Number.isFinite(age) ? (age <= p.maxQuoteAgeMs ? 'Price is ' + Math.round(age / 1000) + ' s old.' : 'The price is ' + Math.round(age / 1000) + ' s old. Orders need a price under ' + p.maxQuoteAgeMs / 1000 + ' s old.') : 'No current price. Orders are stopped until the feed is back.');
  const lev = Number(order.leverage), margin = Number(order.margin);
  add('valid_size', margin > 0 && Number.isFinite(margin) && lev >= 1 && Number.isFinite(lev), margin > 0 && lev >= 1 ? 'Size is valid.' : 'Enter an amount above 0 and leverage of at least 1x.');
  add('max_leverage', lev <= p.maxLeverage, lev <= p.maxLeverage ? 'Leverage within ' + p.maxLeverage + 'x.' : 'Leverage above the ' + p.maxLeverage + 'x limit.');
  const cash = Number(context.cash);
  add('max_margin', Number.isFinite(cash) && margin <= cash * p.maxMarginPctOfCash, margin <= cash * p.maxMarginPctOfCash ? 'Margin within ' + Math.round(p.maxMarginPctOfCash * 100) + '% of cash.' : 'Margin is above ' + Math.round(p.maxMarginPctOfCash * 100) + '% of your available cash.');
  const start = Number(context.dayStartEquity), eq = Number(context.equity), lossPct = start > 0 && Number.isFinite(eq) ? (start - eq) / start : 0;
  // Fail closed: if the caller says equity can't be measured (an open position has no fresh price), the lock can't be
  // checked, so the order waits for prices instead of passing as a 0% loss (Duet review of 480c8ab).
  if (context.equityKnown === false) add('daily_loss_lock', false, 'Today’s loss can’t be checked: a price for one of your open paper trades is missing. Prices are refreshing; try again in a few seconds.');
  else add('daily_loss_lock', lossPct < p.dailyLossLockPct, lossPct < p.dailyLossLockPct ? 'Today’s loss is within the ' + Math.round(p.dailyLossLockPct * 100) + '% lock.' : 'Today’s loss has reached the ' + Math.round(p.dailyLossLockPct * 100) + '% daily lock. New orders resume tomorrow.');
  const dup = (context.recentOrders || []).find((o) => o.product === order.product && o.side === order.side && Math.abs(Number(o.margin) - margin) < 1e-9 && now - Number(o.t) < p.duplicateWindowMs);
  add('duplicate_lock', !dup, dup ? 'The same order was placed seconds ago. Wait ' + Math.ceil(p.duplicateWindowMs / 1000) + ' s to repeat it.' : 'Not a duplicate.');
  if (order.limitPrice !== undefined) {
    const lp = Number(order.limitPrice), off = last > 0 ? Math.abs(lp / last - 1) : Infinity;
    add('price_collar', lp > 0 && off <= p.collarPct, off <= p.collarPct ? 'Limit within ' + p.collarPct * 100 + '% of the price.' : 'Limit price is more than ' + p.collarPct * 100 + '% from the current price.');
  }
  const failed = checks.find((c) => !c.pass);
  return { allowed: !failed, checks, reason: failed ? failed.detail : null, policy: p.mode };
}

const KILL = 'navauric.risk.kill';
export function readKillSwitch(storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()) { try { return storage.getItem(KILL) === 'on'; } catch { return false; } }
export function setKillSwitch(on, storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()) { try { if (on) storage.setItem(KILL, 'on'); else storage.removeItem(KILL); } catch {} return readKillSwitch(storage); }
