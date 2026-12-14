export interface Candle {
  open_time: string;
  close_time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  quote_volume: number;
  trades_count: number;
}

export interface CandleResponse {
  symbol: string;
  timeframe: string;
  count: number;
  candles: Candle[];
}

export interface IndicatorData {
  open_time: string;
  ema_20: number | null;
  ema_50: number | null;
  ema_200: number | null;
  rsi_14: number | null;
  macd_line: number | null;
  macd_signal: number | null;
  macd_histogram: number | null;
  atr_14: number | null;
  atr_percent: number | null;
  volume_ratio: number | null;
}

export interface IndicatorResponse {
  symbol: string;
  timeframe: string;
  count: number;
  indicators: IndicatorData[];
}

export interface DataStats {
  pairs: Array<{
    symbol: string;
    timeframe: string;
    candles: number;
    indicators: number;
    earliest: string | null;
    latest: string | null;
  }>;
}

export interface SymbolFreshness {
  is_fresh: boolean;
  latest_open_time: string | null;
  staleness_seconds: number;
  max_staleness_seconds?: number;
  message?: string;
}

export type SymbolId = "BTCUSDT" | "ETHUSDT" | "SOLUSDT" | "BNBUSDT";
export type TimeframeId = "1d" | "4h" | "1h";
