import type { Batch, Bot, BotState, OrderInput, Pubkey } from './vendor/makefun-bot.ts';

export interface Params {
  history: number;
  window: number;
  minAge: number;
  maxAge: number;
  minRq: number;
  maxRq: number;
  reentryMaxRq: number;
  minRunup: number;
  maxRunup: number;
  minNet: number;
  minBuys: number;
  minBuyers: number;
  minAccel: number;
  nearHigh: number;
  maxBuyerShare: number;
  minWindowRun: number;
  recentWindow: number;
  recentTrades: number;
  recentBuys: number;
  minRecentNet: number;
  minRecentBuyers: number;
  maxRecentBuyerShare: number;
  minTrades: number;
  minLifetimeBuyers: number;
  maxFirstBuyers: number;
  initialSol: number;
  addSol: number;
  maxAdds: number;
  addGain: number;
  addStepRq: number;
  addMaxRq: number;
  maxPositionSol: number;
  maxEntriesPerBatch: number;
  reserveTrail: number;
  exitRq: number;
  instantShock: number;
  exitOnDevSell: boolean;
  maxRoundTrips: number;
  cooldownSlots: number;
  minReentryPnl: number;
  probeReserveSol: number;
  buySlippageBps: number;
  stopLoss: number;
  trailArm: number;
  trailDrop: number;
  stagnantAfter: number;
  stagnantGain: number;
  stagnantIdle: number;
  maxHold: number;
  sellerWindow: number;
  sellerCostWindow: number;
  sellerCashout: number;
  sellerImpact: number;
  probeTarget: number;
  probePaceSecs: number;
  probeSol: number;
  probeSlotGap: number;
}

export const DEFAULT_PARAMS: Params = {
  history: 1100,
  window: 220,
  minAge: 0,
  maxAge: 1000,
  minRq: 45,
  maxRq: 50,
  reentryMaxRq: 50,
  minRunup: 0,
  maxRunup: 1_000_000,
  minNet: 0,
  minBuys: 0,
  minBuyers: 0,
  minAccel: -1_000_000,
  nearHigh: 0,
  maxBuyerShare: 1,
  minWindowRun: -1_000_000,
  recentWindow: 30,
  recentTrades: 20,
  recentBuys: 10,
  minRecentNet: 0,
  minRecentBuyers: 2,
  maxRecentBuyerShare: 0.6,
  minTrades: 20,
  minLifetimeBuyers: 10,
  maxFirstBuyers: 6,
  initialSol: 0.8,
  addSol: 0.8,
  maxAdds: 48,
  addGain: 0.9,
  addStepRq: 0,
  addMaxRq: 85,
  maxPositionSol: 6.6,
  maxEntriesPerBatch: 2,
  reserveTrail: 0.32,
  exitRq: 85,
  instantShock: 0.3,
  exitOnDevSell: true,
  maxRoundTrips: 6,
  cooldownSlots: 20,
  minReentryPnl: 0,
  probeReserveSol: 0.3,
  buySlippageBps: 10_000,
  stopLoss: 0,
  trailArm: 1_000_000,
  trailDrop: 0,
  stagnantAfter: 1_000_000,
  stagnantGain: 1.01,
  stagnantIdle: 4,
  maxHold: 1_000_000,
  sellerWindow: 14,
  sellerCostWindow: 1000,
  sellerCashout: 1_000_000,
  sellerImpact: 0.009,
  probeTarget: 30,
  probePaceSecs: 10800,
  probeSol: 0.012,
  probeSlotGap: 3,
};

interface Tick {
  slot: number;
  buy: boolean;
  sol: number;
  user: Pubkey;
  price: number;
}

interface Coin {
  created: number;
  creator: Pubkey;
  initialPrice: number;
  ticks: Tick[];
  lastSlot: number;
  lastDemandSlot: number;
  peakRq: number;
  trades: number;
  buyers: Set<Pubkey>;
  firstBuyers: Set<Pubkey>;
  devSold: boolean;
  shock: boolean;
  roundTrips: number;
  lastPnl: number;
  coolUntil: number;
  traded: boolean;
  mainUsed: boolean;
  probed: boolean;
  qualifyingBuy: boolean;
  complete: boolean;
}

interface Holding {
  opened: number;
  fees: number;
  spent: number;
  peak: number;
  peakRq: number;
  adds: number;
  lastAddRq: number;
}

interface Tape {
  net: number;
  buys: number;
  buyers: number;
  largestBuyerShare: number;
  firstPrice: number;
  highPrice: number;
  priceRun: number;
  olderNet: number;
  newerNet: number;
}

const SOL = 1_000_000_000;
const CURVE_FEE_BPS = 125n;
const BPS = 10_000n;

function summarize(coin: Coin, now: number, span: number, currentPrice: number, limit = Number.POSITIVE_INFINITY): Tape {
  const cutoff = now - span;
  const midpoint = now - span / 2;
  let start = coin.ticks.length - 1;
  while (start >= 0 && coin.ticks[start]!.slot >= cutoff) start -= 1;
  start += 1;
  if (coin.ticks.length - start > limit) start = coin.ticks.length - limit;
  let bought = 0;
  let sold = 0;
  let buys = 0;
  let olderNet = 0;
  let newerNet = 0;
  let firstPrice = currentPrice;
  let highPrice = currentPrice;
  const buyers = new Set<Pubkey>();
  const volume = new Map<Pubkey, number>();
  for (let i = start; i < coin.ticks.length; i += 1) {
    const tick = coin.ticks[i]!;
    if (i === start) firstPrice = tick.price;
    if (tick.price > highPrice) highPrice = tick.price;
    const signed = tick.buy ? tick.sol : -tick.sol;
    if (tick.slot >= midpoint) newerNet += signed;
    else olderNet += signed;
    if (!tick.buy) {
      sold += tick.sol;
      continue;
    }
    bought += tick.sol;
    buys += 1;
    buyers.add(tick.user);
    volume.set(tick.user, (volume.get(tick.user) ?? 0) + tick.sol);
  }
  let largest = 0;
  for (const value of volume.values()) if (value > largest) largest = value;
  return {
    net: bought - sold,
    buys,
    buyers: buyers.size,
    largestBuyerShare: bought > 0 ? largest / bought : 1,
    firstPrice,
    highPrice,
    priceRun: firstPrice > 0 ? currentPrice / firstPrice - 1 : 0,
    olderNet,
    newerNet,
  };
}

function pendingFor(state: BotState, mint: Pubkey, side?: 'buy' | 'sell'): boolean {
  for (const pending of state.pending.values()) {
    if (pending.order.mint === mint && (side === undefined || pending.order.side === side)) return true;
  }
  return false;
}

export function createStrategy(overrides: Partial<Params> = {}): Bot {
  const p: Params = { ...DEFAULT_PARAMS, ...overrides };
  const coins = new Map<Pubkey, Coin>();
  const active = new Set<Pubkey>();
  const holdings = new Map<Pubkey, Holding>();
  const exits = new Set<Pubkey>();
  const probes = new Map<Pubkey, 'buy' | 'sell'>();
  const qualified = new Set<Pubkey>();
  let firstTime: number | null = null;
  let latestTime = 0;
  let lastProbeSlot = -1_000_000;
  let probeSequence = 0;

  function closeValue(state: BotState, batch: Batch, mint: Pubkey): number | null {
    const position = state.positions.get(mint);
    if (position === undefined || position.token_amount === 0n) return null;
    const mark = batch.marks.find((item) => item.mint === mint);
    const curve = state.curves.get(mint);
    if (mark === undefined && curve === undefined) return null;
    const vq = mark === undefined ? curve!.virtual_quote_reserves : BigInt(mark.virtual_quote_reserves);
    const vt = mark === undefined ? curve!.virtual_token_reserves : BigInt(mark.virtual_token_reserves);
    const rq = mark === undefined ? curve!.real_quote_reserves : BigInt(mark.real_quote_reserves);
    const available = (position.token_amount * vq) / (vt + position.token_amount);
    const gross = available > rq ? rq : available;
    const net = gross - (gross * CURVE_FEE_BPS + BPS - 1n) / BPS;
    return Number(net) / SOL - Number(state.txFeeLamports()) / SOL;
  }

  function recentTape(coin: Coin, now: number, price: number): Tape {
    const limit = p.recentTrades > 0 ? p.recentTrades : Number.POSITIVE_INFINITY;
    return summarize(coin, now, p.recentWindow, price, limit);
  }

  function entrySignal(coin: Coin, now: number, price: number, rq: number): boolean {
    const age = now - coin.created;
    const ceiling = coin.roundTrips > 0 ? p.reentryMaxRq : p.maxRq;
    if (age < p.minAge || age > p.maxAge || rq < p.minRq || coin.peakRq > ceiling) return false;
    if (coin.trades < p.minTrades || coin.buyers.size < p.minLifetimeBuyers || coin.firstBuyers.size > p.maxFirstBuyers || coin.shock) return false;
    const runup = price / coin.initialPrice;
    if (runup < p.minRunup || runup > p.maxRunup) return false;
    const tape = summarize(coin, now, p.window, price);
    if (tape.net < p.minNet || tape.buys < p.minBuys || tape.buyers < p.minBuyers) return false;
    if (tape.largestBuyerShare > p.maxBuyerShare || tape.priceRun < p.minWindowRun) return false;
    if (price < tape.highPrice * p.nearHigh) return false;
    if (p.minAccel >= 0 && (tape.olderNet > 0 ? tape.newerNet < tape.olderNet * p.minAccel : tape.newerNet <= 0)) return false;
    const recent = recentTape(coin, now, price);
    return recent.net >= p.minRecentNet && recent.buys >= p.recentBuys && recent.buyers >= p.minRecentBuyers && recent.largestBuyerShare <= p.maxRecentBuyerShare;
  }

  function sellerShock(coin: Coin, now: number): boolean {
    const sells = coin.ticks.filter((tick) => !tick.buy && tick.slot >= now - p.sellerWindow);
    if (sells.length === 0) return false;
    for (const sale of sells) {
      let cost = 0;
      let priorPrice = 0;
      for (const tick of coin.ticks) {
        if (tick.slot > sale.slot) break;
        if (tick.slot >= sale.slot - 5 && priorPrice === 0) priorPrice = tick.price;
        if (tick.buy && tick.user === sale.user && tick.slot >= sale.slot - p.sellerCostWindow) cost += tick.sol;
      }
      const impact = priorPrice > 0 ? 1 - sale.price / priorPrice : 0;
      if (cost > 0 && sale.sol >= cost * p.sellerCashout && impact >= p.sellerImpact) {
        const latest = coin.ticks[coin.ticks.length - 1]!;
        return summarize(coin, now, p.recentWindow, latest.price).net < 0;
      }
    }
    return false;
  }

  function chooseProbe(state: BotState, now: number): { mint: Pubkey; amount: bigint } | null {
    let best: { mint: Pubkey; amount: bigint; score: number } | null = null;
    for (const mint of active) {
      const coin = coins.get(mint)!;
      if (coin.probed || coin.mainUsed || coin.devSold || coin.complete || now - coin.created < 40) continue;
      if (state.positions.has(mint) || pendingFor(state, mint)) continue;
      const curve = state.curves.get(mint);
      if (curve === undefined || curve.complete) continue;
      const rq = Number(curve.real_quote_reserves) / SOL;
      if (rq < 5 || rq > 60 || coin.ticks.length === 0) continue;
      const price = Number(curve.virtual_quote_reserves) / Number(curve.virtual_token_reserves);
      const tape = summarize(coin, now, 30, price);
      if (Math.abs(tape.priceRun) > 0.08 || tape.net < -0.25) continue;
      const cap = Number(state.maxBuyLamports(mint));
      const amount = Math.min(p.probeSol * SOL, cap * 0.95);
      if (amount < 10_000_000) continue;
      const score = (rq / (1 + Math.abs(tape.net))) * (1 - Math.abs(tape.priceRun) * 4);
      if (best === null || score > best.score || (score === best.score && mint < best.mint)) {
        best = { mint, amount: BigInt(Math.floor(amount)), score };
      }
    }
    return best;
  }

  return {
    onBatch(state, batch) {
      for (const event of batch.events) {
        if (event.block_time !== null) {
          if (firstTime === null) firstTime = event.block_time;
          if (event.block_time > latestTime) latestTime = event.block_time;
        }
        if (event.event === 'CreateEvent') {
          const initialPrice = Number(event.virtual_quote_reserves) / Number(event.virtual_token_reserves);
          coins.set(event.mint, {
            created: event.slot,
            creator: event.creator,
            initialPrice,
            ticks: [],
            lastSlot: event.slot,
            lastDemandSlot: event.slot,
            peakRq: 0,
            trades: 0,
            buyers: new Set<Pubkey>(),
            firstBuyers: new Set<Pubkey>(),
            devSold: false,
            shock: false,
            roundTrips: 0,
            lastPnl: 0,
            coolUntil: 0,
            traded: false,
            mainUsed: false,
            probed: false,
            qualifyingBuy: false,
            complete: false,
          });
          active.add(event.mint);
          continue;
        }
        const coin = coins.get(event.mint);
        if (coin === undefined) continue;
        coin.lastSlot = event.slot;
        if (event.event === 'CompleteEvent') {
          coin.complete = true;
          continue;
        }
        const sol = Number(event.sol_amount) / SOL;
        const rq = Number(event.real_quote_reserves) / SOL;
        const price = Number(event.virtual_quote_reserves) / Number(event.virtual_token_reserves);
        if (rq > coin.peakRq) coin.peakRq = rq;
        coin.trades += 1;
        coin.ticks.push({ slot: event.slot, buy: event.is_buy, sol, user: event.user, price });
        if (event.is_buy) {
          coin.buyers.add(event.user);
          if (event.slot === coin.created) coin.firstBuyers.add(event.user);
          if (sol >= 0.05) coin.lastDemandSlot = event.slot;
        } else {
          if (event.user === coin.creator) coin.devSold = true;
          const before = rq + sol;
          if (before > 0 && sol >= before * p.instantShock) coin.shock = true;
        }
        if (coin.ticks.length > 256) {
          const cutoff = event.slot - p.history;
          let keep = 0;
          while (keep < coin.ticks.length && coin.ticks[keep]!.slot < cutoff) keep += 1;
          if (keep > 0) coin.ticks.splice(0, keep);
        }
      }

      for (const fill of batch.fills) {
        const coin = coins.get(fill.mint);
        if (fill.status === 'filled' && fill.side === 'buy' && BigInt(fill.quote_lamports) >= 10_000_000n) {
          if (coin !== undefined) coin.qualifyingBuy = true;
        }
        if (fill.status === 'filled' && fill.side === 'sell' && coin?.qualifyingBuy && !state.positions.has(fill.mint)) {
          qualified.add(fill.mint);
        }
        if (fill.side === 'sell' && fill.status === 'filled' && coin?.mainUsed && !fill.client_id.startsWith('probe-')) {
          coin.roundTrips += 1;
          coin.coolUntil = fill.slot + p.cooldownSlots;
        }
        if (fill.side === 'sell') exits.delete(fill.mint);
        const holding = holdings.get(fill.mint);
        if (holding !== undefined && fill.status !== 'rejected') holding.fees += Number(fill.tx_fee_lamports) / SOL;
        if (fill.side === 'buy' && fill.status === 'filled' && !fill.client_id.startsWith('probe-')) {
          if (holding === undefined) {
            const rq = Number(state.curves.get(fill.mint)?.real_quote_reserves ?? 0n) / SOL;
            holdings.set(fill.mint, { opened: fill.slot, fees: Number(fill.tx_fee_lamports) / SOL, spent: Number(fill.quote_lamports) / SOL, peak: 0, peakRq: rq, adds: 0, lastAddRq: rq });
          } else {
            holding.spent += Number(fill.quote_lamports) / SOL;
            holding.peak = 0;
          }
        }
        if (fill.client_id.startsWith('probe-')) {
          if (fill.side === 'buy') {
            if (fill.status === 'filled') probes.set(fill.mint, 'sell');
            else probes.delete(fill.mint);
          } else if (fill.status === 'filled') probes.delete(fill.mint);
          else if (fill.status === 'rejected' && ['token_complete', 'insufficient_tokens', 'zero_amount', 'after_end', 'not_in_universe'].includes(fill.reason ?? '')) probes.delete(fill.mint);
          else probes.set(fill.mint, 'sell');
        }
        if (fill.side === 'sell' && fill.status === 'filled' && !state.positions.has(fill.mint)) {
          if (coin !== undefined && holding !== undefined && !fill.client_id.startsWith('probe-')) {
            coin.lastPnl = Number(fill.quote_lamports) / SOL - holding.spent - holding.fees;
          }
          holdings.delete(fill.mint);
        }
      }

      const now = state.slot;
      const tx = Number(state.txFeeLamports()) / SOL;
      const orders: OrderInput[] = [];
      const cap = state.hello.caps.max_orders_per_batch;
      let available = Number(state.freeCashLamports()) / SOL;
      const probeReserve = qualified.size < p.probeTarget ? p.probeReserveSol : 0;
      const mainCap = Math.max(1, state.hello.caps.max_open_positions - (qualified.size < p.probeTarget ? 1 : 0));
      let open = state.committedPositionCount();

      for (const [mint, position] of state.positions) {
        if (orders.length >= cap) break;
        const coin = coins.get(mint);
        const value = closeValue(state, batch, mint);
        if (coin === undefined || value === null) continue;
        if (probes.get(mint) === 'sell' && !pendingFor(state, mint, 'sell')) {
          probeSequence += 1;
          orders.push({ side: 'sell', mint, token_amount: position.token_amount, max_slippage_bps: 10_000, client_id: `probe-sell-${probeSequence}` });
          continue;
        }
        const holding = holdings.get(mint);
        if (holding === undefined || exits.has(mint) || pendingFor(state, mint, 'sell')) continue;
        const basis = Number(position.cost_lamports) / SOL + holding.fees;
        const ratio = basis > 0 ? value / basis : 0;
        if (ratio > holding.peak) holding.peak = ratio;
        const lastPrice = coin.ticks[coin.ticks.length - 1]?.price ?? 0;
        const recent = recentTape(coin, now, lastPrice);
        const rq = Number(state.curves.get(mint)?.real_quote_reserves ?? 0n) / SOL;
        if (rq > holding.peakRq) holding.peakRq = rq;
        let exit = ratio > 0 && ratio <= p.stopLoss;
        if (p.exitOnDevSell && coin.devSold) exit = true;
        if (coin.shock || (p.exitRq > 0 && rq >= p.exitRq)) exit = true;
        if (p.reserveTrail > 0 && holding.peakRq > 0 && rq <= holding.peakRq * (1 - p.reserveTrail)) exit = true;
        if (holding.peak >= p.trailArm && ratio <= holding.peak * p.trailDrop) exit = true;
        if (now - holding.opened >= p.maxHold) exit = true;
        if (sellerShock(coin, now)) exit = true;
        if (now - holding.opened >= p.stagnantAfter && ratio < p.stagnantGain) {
          const previous = coin.ticks[coin.ticks.length - 2]?.price ?? lastPrice;
          if ((recent.net < 0 || lastPrice < previous) && now - coin.lastDemandSlot >= p.stagnantIdle) exit = true;
        }
        if (exit) {
          orders.push({ side: 'sell', mint, token_amount: position.token_amount, max_slippage_bps: 10_000 });
          exits.add(mint);
          continue;
        }
        if (holding.adds >= p.maxAdds || pendingFor(state, mint, 'buy') || available < 0.01 + tx * 2 + probeReserve) continue;
        if (ratio < p.addGain || rq >= p.addMaxRq || recent.net < 0 || recent.buyers < 2 || recent.largestBuyerShare > p.maxRecentBuyerShare) continue;
        if (holding.lastAddRq > 0 && rq < holding.lastAddRq + p.addStepRq) continue;
        const positionCost = Number(position.cost_lamports) / SOL;
        if (positionCost >= p.maxPositionSol) continue;
        const amount = Math.min(p.addSol, (Number(state.maxBuyLamports(mint)) / SOL) * 0.95, available - tx * 2 - probeReserve, p.maxPositionSol - positionCost);
        if (amount < 0.01) continue;
        orders.push({ side: 'buy', mint, quote_lamports: BigInt(Math.floor(amount * SOL)), max_slippage_bps: p.buySlippageBps });
        available -= amount + tx;
        holding.adds += 1;
        holding.lastAddRq = rq;
      }

      let entries = 0;
      for (const mint of active) {
        if (orders.length >= cap || open >= mainCap || entries >= p.maxEntriesPerBatch) break;
        const coin = coins.get(mint)!;
        if (state.positions.has(mint) || pendingFor(state, mint)) continue;
        if ((p.maxRoundTrips === 1 && coin.mainUsed) || coin.roundTrips >= p.maxRoundTrips || now < coin.coolUntil || coin.devSold || coin.complete) continue;
        if (coin.roundTrips > 0 && coin.lastPnl < p.minReentryPnl) continue;
        const curve = state.curves.get(mint);
        if (curve === undefined || curve.complete || coin.ticks.length === 0) continue;
        const price = Number(curve.virtual_quote_reserves) / Number(curve.virtual_token_reserves);
        const rq = Number(curve.real_quote_reserves) / SOL;
        if (!entrySignal(coin, now, price, rq)) continue;
        const amount = Math.min(p.initialSol, (Number(state.maxBuyLamports(mint)) / SOL) * 0.95, available - tx * 2 - probeReserve);
        if (amount < 0.01) continue;
        orders.push({ side: 'buy', mint, quote_lamports: BigInt(Math.floor(amount * SOL)), max_slippage_bps: p.buySlippageBps });
        available -= amount + tx;
        coin.traded = true;
        coin.mainUsed = true;
        open += 1;
        entries += 1;
      }

      const elapsed = firstTime === null ? 0 : Math.max(0, latestTime - firstTime);
      const due = Math.min(p.probeTarget, Math.floor((p.probeTarget * elapsed) / p.probePaceSecs) + 1);
      if (
        orders.length < cap && open < state.hello.caps.max_open_positions && probes.size === 0 &&
        qualified.size + probes.size < due && now - lastProbeSlot >= p.probeSlotGap && available >= p.probeSol + tx * 2
      ) {
        const probe = chooseProbe(state, now);
        if (probe !== null) {
          probeSequence += 1;
          orders.push({
            side: 'buy',
            mint: probe.mint,
            quote_lamports: probe.amount,
            max_slippage_bps: p.buySlippageBps,
            client_id: `probe-${probeSequence}`,
          });
          coins.get(probe.mint)!.traded = true;
          coins.get(probe.mint)!.probed = true;
          probes.set(probe.mint, 'buy');
          lastProbeSlot = now;
          available -= Number(probe.amount) / SOL + tx;
          open += 1;
        }
      }

      for (const mint of [...active]) {
        const coin = coins.get(mint)!;
        if (now - coin.lastSlot <= p.history || state.positions.has(mint) || pendingFor(state, mint)) continue;
        active.delete(mint);
        if (!coin.traded) coins.delete(mint);
      }
      return orders;
    },
  };
}
