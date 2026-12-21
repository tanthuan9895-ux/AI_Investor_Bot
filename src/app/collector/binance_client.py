"""Binance public market-data HTTP client with rate-limit handling."""

import asyncio
from datetime import datetime, timezone

import httpx
import structlog

from app.config import settings

logger = structlog.get_logger()

# Binance kline intervals
TIMEFRAME_MAP = {
    "1h": "1h",
    "4h": "4h",
    "1d": "1d",
}

# Max candles per request (Binance limit)
MAX_KLINES_PER_REQUEST = 1000

# Rate limit: conservative — max 10 requests per second
REQUEST_DELAY = 0.12  # seconds between requests


class BinanceClientError(Exception):
    pass


class BinanceRateLimited(BinanceClientError):
    """Raised on HTTP 429 — weight limit exceeded."""

    def __init__(self, retry_after: int = 60):
        self.retry_after = retry_after
        super().__init__(f"Rate limited, retry after {retry_after}s")


class BinanceBanned(BinanceClientError):
    """Raised on HTTP 418 — IP ban."""

    def __init__(self, retry_after: int = 300):
        self.retry_after = retry_after
        super().__init__(f"IP banned, retry after {retry_after}s")


class BinanceClient:
    """Async HTTP client for Binance public market data."""

    def __init__(self):
        self.base_url = settings.binance_base_url
        self.futures_base_url = settings.binance_futures_base_url
        self._client: httpx.AsyncClient | None = None
        self._futures_client: httpx.AsyncClient | None = None

    async def _get_client(self, futures: bool = False) -> httpx.AsyncClient:
        attr = "_futures_client" if futures else "_client"
        client = getattr(self, attr)
        if client is None or client.is_closed:
            client = httpx.AsyncClient(
                base_url=self.futures_base_url if futures else self.base_url,
                timeout=httpx.Timeout(30.0),
                headers={"Accept": "application/json"},
            )
            setattr(self, attr, client)
        return client

    async def close(self):
        for client in (self._client, self._futures_client):
            if client and not client.is_closed:
                await client.aclose()

    async def _request(self, path: str, params: dict, futures: bool = False) -> list:
        """Make a GET request with rate-limit and error handling (public endpoints only)."""
        client = await self._get_client(futures)

        for attempt in range(3):
            try:
                resp = await client.get(path, params=params)

                if resp.status_code == 200:
                    return resp.json()

                if resp.status_code == 429:
                    retry_after = int(resp.headers.get("Retry-After", 60))
                    logger.warning("Binance rate limited", retry_after=retry_after, attempt=attempt)
                    await asyncio.sleep(retry_after)
                    continue

                if resp.status_code == 418:
                    retry_after = int(resp.headers.get("Retry-After", 300))
                    logger.error("Binance IP ban", retry_after=retry_after)
                    raise BinanceBanned(retry_after)

                logger.error("Binance API error", status=resp.status_code, body=resp.text[:200])
                raise BinanceClientError(f"HTTP {resp.status_code}: {resp.text[:200]}")

            except httpx.TimeoutException:
                logger.warning("Binance request timeout", attempt=attempt)
                if attempt == 2:
                    raise BinanceClientError("Request timed out after 3 attempts")
                await asyncio.sleep(2 ** attempt)

            except httpx.RequestError as e:
                logger.warning("Binance request error", error=str(e), attempt=attempt)
                if attempt == 2:
                    raise BinanceClientError(f"Network error: {e}")
                await asyncio.sleep(2 ** attempt)

        raise BinanceClientError("Max retries exceeded")

    async def fetch_klines(
        self,
        symbol: str,
        interval: str,
        start_time: int | None = None,
        end_time: int | None = None,
        limit: int = MAX_KLINES_PER_REQUEST,
    ) -> list[dict]:
        """
        Fetch OHLCV klines from Binance.

        Args:
            symbol: e.g. "BTCUSDT"
            interval: e.g. "1h", "4h", "1d"
            start_time: Start time in milliseconds (UTC)
            end_time: End time in milliseconds (UTC)
            limit: Max candles (up to 1000)

        Returns:
            List of candle dicts with parsed fields.
        """
        params = {
            "symbol": symbol,
            "interval": TIMEFRAME_MAP.get(interval, interval),
            "limit": min(limit, MAX_KLINES_PER_REQUEST),
        }
        if start_time is not None:
            params["startTime"] = start_time
        if end_time is not None:
            params["endTime"] = end_time

        raw = await self._request("/api/v3/klines", params)
        await asyncio.sleep(REQUEST_DELAY)

        candles = []
        for k in raw:
            candles.append({
                "open_time": datetime.fromtimestamp(k[0] / 1000, tz=timezone.utc),
                "open": float(k[1]),
                "high": float(k[2]),
                "low": float(k[3]),
                "close": float(k[4]),
                "volume": float(k[5]),
                "close_time": datetime.fromtimestamp(k[6] / 1000, tz=timezone.utc),
                "quote_volume": float(k[7]),
                "trades_count": int(k[8]),
            })

        return candles

    async def fetch_all_klines(
        self,
        symbol: str,
        interval: str,
        start_time: int,
        end_time: int | None = None,
    ) -> list[dict]:
        """
        Fetch all klines between start_time and end_time, paginating automatically.

        Args:
            start_time: Start time in milliseconds (UTC)
            end_time: End time in milliseconds (UTC), defaults to now
        """
        if end_time is None:
            end_time = int(datetime.now(timezone.utc).timestamp() * 1000)

        all_candles = []
        current_start = start_time

        while current_start < end_time:
            batch = await self.fetch_klines(
                symbol=symbol,
                interval=interval,
                start_time=current_start,
                end_time=end_time,
                limit=MAX_KLINES_PER_REQUEST,
            )

            if not batch:
                break

            all_candles.extend(batch)

            # Move start to after the last candle's open_time
            last_open_ms = int(batch[-1]["open_time"].timestamp() * 1000)
            if last_open_ms <= current_start:
                break  # No progress — avoid infinite loop
            current_start = last_open_ms + 1

            logger.info(
                "Fetched klines batch",
                symbol=symbol,
                interval=interval,
                batch_size=len(batch),
                total=len(all_candles),
            )

        return all_candles

    async def fetch_depth(self, symbol: str, limit: int = 50) -> dict:
        """Public order book snapshot (GET /api/v3/depth, no API key).

        Returns {"lastUpdateId", "bids": [[price, qty], ...], "asks": [...]} with prices and
        quantities kept as the exact decimal strings Binance sends.
        """
        if limit not in (5, 10, 20, 50, 100, 500, 1000, 5000):
            raise ValueError(f"unsupported depth limit {limit}")
        return await self._request("/api/v3/depth", {"symbol": symbol, "limit": limit})

    async def fetch_futures_depth(self, symbol: str, limit: int = 50) -> dict:
        """Public USD-M perpetual order book (GET /fapi/v1/depth, no API key)."""
        if limit not in (5, 10, 20, 50, 100, 500, 1000):
            raise ValueError(f"unsupported futures depth limit {limit}")
        return await self._request("/fapi/v1/depth", {"symbol": symbol, "limit": limit}, futures=True)

    async def fetch_funding_rates(self, symbol: str, start_time: int | None = None,
                                  limit: int = 1000) -> list[dict]:
        """Public funding rate history (GET /fapi/v1/fundingRate, no API key), oldest first.

        Returns [{"funding_time", "funding_rate" (str), "mark_price" (str or None)}].
        """
        params = {"symbol": symbol, "limit": min(limit, 1000)}
        if start_time is not None:
            params["startTime"] = start_time
        raw = await self._request("/fapi/v1/fundingRate", params, futures=True)
        await asyncio.sleep(REQUEST_DELAY)
        return [{
            "funding_time": datetime.fromtimestamp(r["fundingTime"] / 1000, tz=timezone.utc),
            "funding_rate": r["fundingRate"],
            "mark_price": r.get("markPrice") or None,
        } for r in raw]

    async def get_server_time(self) -> datetime:
        """Get Binance server time for clock sync verification."""
        data = await self._request("/api/v3/time", {})
        return datetime.fromtimestamp(data["serverTime"] / 1000, tz=timezone.utc)
