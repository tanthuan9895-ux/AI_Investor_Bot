-- Phase 0 audit: read-only queries run against production on 2026-12-22 (psql -tAc).
-- 1. ranges
SELECT symbol,timeframe,count(*),min(open_time),max(open_time),sum((NOT is_closed)::int) unclosed
FROM ohlcv_candles GROUP BY 1,2 ORDER BY 1,2;
-- 2. gaps
WITH t AS (SELECT symbol,timeframe,open_time,
  lag(open_time) OVER (PARTITION BY symbol,timeframe ORDER BY open_time) p,
  CASE timeframe WHEN '1h' THEN interval '1 hour' WHEN '4h' THEN interval '4 hours' ELSE interval '1 day' END step
  FROM ohlcv_candles)
SELECT symbol,timeframe,count(*) gaps,
  sum(extract(epoch from (open_time-p-step))/extract(epoch from step)) missing_bars, max(open_time-p) largest
FROM t WHERE open_time-p<>step GROUP BY 1,2 ORDER BY 1,2;
-- 3. duplicates
SELECT count(*) FROM (SELECT 1 FROM ohlcv_candles GROUP BY symbol,timeframe,open_time HAVING count(*)>1) x;
-- 4. OHLC sanity
SELECT symbol,timeframe,sum((high<low)::int),sum((high<greatest(open,close))::int),sum((low>least(open,close))::int),
  sum((volume=0)::int),sum((open<=0 or close<=0)::int),sum((high=low)::int),sum((trades_count=0)::int)
FROM ohlcv_candles GROUP BY 1,2 ORDER BY 1,2;
-- 5. partial candles
SELECT symbol,timeframe,open_time,close_time FROM ohlcv_candles
WHERE (timeframe='1h' AND close_time-open_time<>interval '1 hour'-interval '1 millisecond')
   OR (timeframe='4h' AND close_time-open_time<>interval '4 hours'-interval '1 millisecond')
   OR (timeframe='1d' AND close_time-open_time<>interval '1 day'-interval '1 millisecond') ORDER BY 3,1,2;
-- 6. 1h -> 1d consistency (days with 24 hourly bars)
WITH h AS (SELECT symbol,date_trunc('day',open_time AT TIME ZONE 'UTC') d,count(*) n,max(high) hi,min(low) lo,sum(volume) v,
  (array_agg(open ORDER BY open_time))[1] o,(array_agg(close ORDER BY open_time DESC))[1] c
  FROM ohlcv_candles WHERE timeframe='1h' AND is_closed GROUP BY 1,2),
dd AS (SELECT symbol,(open_time AT TIME ZONE 'UTC') d,open,high,low,close,volume FROM ohlcv_candles WHERE timeframe='1d' AND is_closed)
SELECT dd.symbol,count(*) days,sum((h.n=24)::int) full_days,
  sum((h.n=24 AND abs(h.hi-dd.high)>1e-9*dd.high)::int),sum((h.n=24 AND abs(h.lo-dd.low)>1e-9*dd.low)::int),
  sum((h.n=24 AND abs(h.o-dd.open)>1e-9*dd.open)::int),sum((h.n=24 AND abs(h.c-dd.close)>1e-9*dd.close)::int),
  sum((h.n=24 AND abs(h.v-dd.volume)>1e-6*dd.volume)::int)
FROM dd LEFT JOIN h ON h.symbol=dd.symbol AND h.d=dd.d GROUP BY 1 ORDER BY 1;
-- 7. indicators coverage
SELECT count(*) FILTER (WHERE c.id IS NULL), count(*) FILTER (WHERE NOT c.is_closed)
FROM indicators i LEFT JOIN ohlcv_candles c USING (symbol,timeframe,open_time);
-- 8. funding
SELECT symbol,source,count(*),min(funding_time),max(funding_time),round(avg(funding_rate)*10000,4),
  round(min(funding_rate)*10000,2),round(max(funding_rate)*10000,2),sum((mark_price IS NULL)::int)
FROM funding_rates GROUP BY 1,2 ORDER BY 1;
-- 9. order-book snapshots
SELECT market,symbol,source,count(*),min(observed_at),max(observed_at),round(avg(spread_bps),4),min(depth_limit),max(depth_limit)
FROM market_snapshots GROUP BY 1,2,3 ORDER BY 1,2;
-- 10. configuration
SELECT * FROM fee_schedules; SELECT * FROM cost_assumption_sets; SELECT * FROM strategy_configs ORDER BY id;
