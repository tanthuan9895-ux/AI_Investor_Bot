#!/bin/sh
# Export research data strictly BEFORE the holdout start (2026-07-01 UTC).
OUT=/private/tmp/claude-501/s/016935947564/scratchpad/research/data
for S in BTCUSDT ETHUSDT SOLUSDT BNBUSDT; do
  for TF in 1h 4h 1d; do
    docker exec investor_bot_db psql -U investor_bot -d investor_bot -c "\copy (select open_time, open, high, low, close, volume, quote_volume, trades_count from ohlcv_candles where symbol='$S' and timeframe='$TF' and is_closed and open_time < '2026-07-01' order by open_time) to stdout with csv header" > $OUT/${S}_${TF}.csv
  done
  docker exec investor_bot_db psql -U investor_bot -d investor_bot -c "\copy (select funding_time, funding_rate, mark_price from funding_rates where symbol='$S' and funding_time < '2026-07-01' order by funding_time) to stdout with csv header" > $OUT/${S}_funding.csv
done
wc -l $OUT/*.csv
