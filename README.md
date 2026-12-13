# Pump.fun 6h Paper Sprint — Late-Curve Rider

[![make.fun · u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3?utm_source=github&utm_medium=readme&utm_campaign=u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)
[![rank](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/anggiicopratama/pumpfun-6h-paper-sprint-fast/rank.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)
[![reward](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/anggiicopratama/pumpfun-6h-paper-sprint-fast/reward.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3?utm_source=github&utm_medium=readme&utm_campaign=u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)

Autonomous Node 22 paper-trading bot for make.fun's Pump.fun 6h Paper Sprint. It trades only the protocol's development/final event stream and uses no external services, environment variables, or dependencies.

## Strategy

- Watches organic curves entering the 45–50 SOL real-reserve band; a curve that has already crossed the band cannot be chased later.
- Requires at least 20 trades, 10 lifetime buyers, 10 buys in the last 20 trades, positive recent net flow, and bounded recent wallet concentration.
- Skips developer exits, large sell shocks, completed curves, duplicate positions, and pending-entry duplicates.
- Pyramids only while demand remains positive, capped at 1% of real reserves per order and 6.6 SOL total cost per position.
- Exits at 85 SOL real reserve, on developer sells or shocks, or after a 32% reserve drawdown. Re-entry requires a profitable prior round trip.
- Uses independently tracked 0.012 SOL probes for the distinct-coin guardrail. Probe sell retries have unique client IDs, and failed probe buys never block later probes.

## Files

- `main.ts` — protocol entrypoint.
- `strategy.ts` — deterministic tape, signal, sizing, exit, and guardrail logic.
- `vendor/makefun-bot.ts` — official protocol shim vendored from the competition kit.
- `.makefun/owner.json` — reward owner declaration derived from the entry keypair.

## Verification

The strategy was evaluated with the kit's fast official replay implementation and the full `grade-local --driver process` command without Docker.

- Full process-driver grade at the previous 6.0 SOL cap: **6.137324753 SOL**, 24 coins and round trips, zero rejected/failed orders, two byte-identical executions.
- Current 6.6 SOL cap with resilient 30-probe pacing on the official fast replay seed: **6.147016 SOL**, 32 coins and round trips, zero rejected/failed orders.
- Failure keys 11, 23, and 31: **6.146513 SOL mean**, **6.146306 SOL worst**, 32 coins and round trips on every run, zero rejected orders.
- The full process-driver grade on the exact submitted commit is run before entry.

The development PnL is concentrated in two organic runners. Disjoint time segments without such a runner are slightly negative after guardrail costs, so development performance is evidence about this replay, not a forecast for the unknown final six-hour block.

## Run

The bot speaks `make.fun/replay/v2` on standard input/output:

```sh
node main.ts
```

To reproduce with the unpacked competition kit:

```sh
node cli/makefun.mjs grade-local --kit . --bot /path/to/this/repository --driver process
```

MIT licensed; see `LICENSE`.
