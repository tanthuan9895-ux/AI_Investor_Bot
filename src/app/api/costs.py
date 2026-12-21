"""Trading Cost Engine API (read/estimate only — never places orders)."""

from datetime import datetime
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, model_validator
from sqlalchemy.orm import Session

from app.collector.binance_client import BinanceClient
from app.costs import service as S
from app.database.database import get_db
from app.database.models import MARKETS, MARKET_SPOT, CostAssumptionSet, FeeSchedule, MarketSnapshot

router = APIRouter(prefix="/api/costs", tags=["costs"])

_STATUS = {"BAD_SYMBOL": 400, "BAD_TIMEFRAME": 400, "BAD_REQUEST": 400,
           "NO_FEE_SCHEDULE": 503, "NO_ASSUMPTION_SET": 404, "NO_MARKET_DATA": 503,
           "ASSUMPTIONS_TAMPERED": 500}


def _raise(e: S.CostConfigError):
    # string detail, like the rest of the API, so the frontend error parser understands it
    raise HTTPException(_STATUS.get(e.code, 400), f"{e.code}: {e}")


class _Base(BaseModel):
    symbol: str
    scenario: Literal["OPTIMISTIC", "NORMAL", "CONSERVATIVE"] = "NORMAL"
    assumption_set_id: int | None = None
    timeframe: Literal["1h", "4h", "1d"] = "1h"
    at: datetime | None = Field(None, description="Price as of this time (default now)")
    quantity: Decimal | None = Field(None, gt=0)
    notional_quote: Decimal | None = Field(None, gt=0)
    reference_mid: Decimal | None = Field(None, gt=0, description="Used only without a snapshot")

    @model_validator(mode="after")
    def _one_size(self):
        if (self.quantity is None) == (self.notional_quote is None):
            raise ValueError("give exactly one of quantity or notional_quote")
        return self


class EstimateRequest(_Base):
    side: Literal["BUY", "SELL"]
    order_type: Literal["MARKET", "LIMIT"] = "MARKET"
    limit_price: Decimal | None = Field(None, gt=0)
    record: bool = Field(False, description="Persist as an ESTIMATE trade_cost_record")


class RoundTripRequest(_Base):
    direction: Literal["LONG", "SHORT"] = "LONG"
    exit_mid: Decimal = Field(gt=0)


def _fee_dict(r: FeeSchedule) -> dict:
    return {"id": r.id, "market": r.market, "symbol": r.symbol, "account_tier": r.account_tier,
            "maker_rate": str(r.maker_rate), "taker_rate": str(r.taker_rate),
            "bnb_discount_rate": str(r.bnb_discount_rate),
            "effective_from": r.effective_from.isoformat(),
            "effective_to": r.effective_to.isoformat() if r.effective_to else None,
            "source": r.source, "is_confirmed": r.is_confirmed, "provenance": "CONFIGURED"}


def _snap_dict(s: MarketSnapshot, levels: bool = False) -> dict:
    d = {"id": s.id, "market": s.market, "symbol": s.symbol, "observed_at": s.observed_at.isoformat(),
         "source": s.source, "best_bid": str(s.best_bid), "best_ask": str(s.best_ask),
         "bid_qty": str(s.bid_qty), "ask_qty": str(s.ask_qty), "mid": str(s.mid),
         "spread_bps": str(round(s.spread_bps, 6)), "depth_limit": s.depth_limit,
         "last_update_id": s.last_update_id, "provenance": "OBSERVED"}
    if levels:
        d |= {"bids": s.bids, "asks": s.asks}
    return d


@router.get("/fee-schedules")
def list_fee_schedules(db: Session = Depends(get_db)):
    rows = db.query(FeeSchedule).order_by(FeeSchedule.market, FeeSchedule.symbol,
                                          FeeSchedule.effective_from).all()
    return {"fee_schedules": [_fee_dict(r) for r in rows]}


@router.get("/assumption-sets")
def list_assumption_sets(db: Session = Depends(get_db)):
    rows = db.query(CostAssumptionSet).order_by(CostAssumptionSet.scenario,
                                                CostAssumptionSet.version).all()
    out = []
    for r in rows:
        try:
            S.verify_assumption_set(r)
            ok = True
        except S.CostConfigError:
            ok = False
        out.append({"id": r.id, "name": r.name, "version": r.version, "scenario": r.scenario,
                    "params": r.params, "params_hash": r.params_hash, "hash_valid": ok,
                    "is_active": r.is_active, "description": r.description})
    return {"assumption_sets": out}


@router.get("/snapshots/{symbol}")
def get_snapshots(symbol: str, limit: int = Query(20, ge=1, le=500),
                  levels: bool = False, market: str = Query(MARKET_SPOT),
                  db: Session = Depends(get_db)):
    try:
        symbol = S._check_symbol(symbol)
        if market not in MARKETS:
            raise S.CostConfigError("BAD_MARKET", f"market must be one of {MARKETS}")
    except S.CostConfigError as e:
        _raise(e)
    rows = (db.query(MarketSnapshot).filter_by(symbol=symbol, market=market)
            .order_by(MarketSnapshot.observed_at.desc()).limit(limit).all())
    return {"symbol": symbol, "market": market, "snapshots": [_snap_dict(r, levels) for r in rows]}


@router.get("/snapshots/{symbol}/stats")
def get_spread_stats(symbol: str, hours: int = Query(24, ge=1, le=24 * 90),
                     db: Session = Depends(get_db)):
    try:
        return S.spread_stats(db, symbol, hours)
    except S.CostConfigError as e:
        _raise(e)


@router.post("/snapshots/capture")
async def capture_snapshots(symbol: str | None = None, db: Session = Depends(get_db)):
    """Fetch public order books from Binance now (no API key; read-only market data)."""
    client = BinanceClient()
    try:
        if symbol:
            try:
                snap = await S.capture_snapshot(db, client, symbol)
            except S.CostConfigError as e:
                _raise(e)
            return {"captured": {snap.symbol: _snap_dict(snap)}}
        return {"captured": await S.capture_all_snapshots(db, client)}
    finally:
        await client.close()


@router.post("/estimate")
def estimate(req: EstimateRequest, db: Session = Depends(get_db)):
    try:
        leg = S.price(db, symbol=req.symbol, side=req.side, quantity=req.quantity,
                      notional_quote=req.notional_quote, order_type=req.order_type,
                      limit_price=req.limit_price, scenario=req.scenario,
                      assumption_set_id=req.assumption_set_id, timeframe=req.timeframe,
                      at=req.at, reference_mid=req.reference_mid)
    except S.CostConfigError as e:
        _raise(e)
    out = leg.to_dict()
    if req.record:
        rec = S.record_leg(db, leg, context="ESTIMATE", priced_at=S._utc(req.at))
        db.commit()
        out["record_id"] = rec.id
    return out


@router.post("/round-trip")
def round_trip(req: RoundTripRequest, db: Session = Depends(get_db)):
    try:
        return S.round_trip(db, symbol=req.symbol, direction=req.direction,
                            quantity=req.quantity, notional_quote=req.notional_quote,
                            exit_mid=req.exit_mid, scenario=req.scenario,
                            assumption_set_id=req.assumption_set_id, timeframe=req.timeframe,
                            at=req.at, reference_mid=req.reference_mid)
    except S.CostConfigError as e:
        _raise(e)
