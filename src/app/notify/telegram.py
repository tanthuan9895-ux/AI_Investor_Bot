"""Telegram notifications for paper-trade entries and exits (notify only).

One-way: the bot sends messages, it never reads commands or approvals from Telegram.
Disabled unless both TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set. Sending runs on a
daemon thread with a short timeout; every failure is logged and swallowed, so a Telegram
outage can never block or break trading.
"""

import threading

import httpx
import structlog

from app.config import settings

logger = structlog.get_logger()

API_URL = "https://api.telegram.org/bot{token}/sendMessage"
TIMEOUT_SECONDS = 10

EXIT_LABEL = {
    "SL": "chạm dừng lỗ", "SL_GAP": "chạm dừng lỗ (giá nhảy qua)",
    "TP": "chạm chốt lời", "TP_GAP": "chạm chốt lời (giá nhảy qua)",
    "MANUAL": "đóng tay", "TIME": "hết thời gian giữ lệnh",
    "SIGNAL": "tín hiệu thoát theo SMA", "REGIME": "thị trường chuyển sang tăng",
}


def enabled() -> bool:
    return bool(settings.telegram_bot_token and settings.telegram_chat_id)


def _post(text: str) -> bool:
    try:
        r = httpx.post(API_URL.format(token=settings.telegram_bot_token),
                       json={"chat_id": settings.telegram_chat_id, "text": text,
                             "disable_web_page_preview": True},
                       timeout=TIMEOUT_SECONDS)
        if r.status_code != 200:
            logger.warning("Telegram send failed", status=r.status_code, body=r.text[:200])
            return False
        return True
    except Exception as e:  # network errors must never reach the caller
        logger.warning("Telegram send failed", error=type(e).__name__)
        return False


def send(text: str, *, background: bool = True) -> bool:
    """Send `text`; returns False when disabled. In background mode returns True once queued."""
    if not enabled():
        return False
    if not background:
        return _post(text)
    threading.Thread(target=_post, args=(text,), daemon=True).start()
    return True


def _side(direction: str) -> str:
    return "Long" if direction == "LONG" else "Short giả định"


def _px(v) -> str:
    if v is None:
        return "—"
    v = float(v)
    return f"{v:,.2f}" if v >= 100 else f"{v:,.4f}"


def entry_message(trade) -> str:
    return "\n".join([
        f"🟢 Bot vừa vào lệnh (PAPER): {_side(trade.direction)} {trade.symbol}",
        f"Giá vào: {_px(trade.actual_entry)}",
        f"Số tiền: {trade.notional_usdt:,.2f} USDT",
        f"Dừng lỗ: {_px(trade.stop_loss)} | Chốt lời: {_px(trade.take_profit)}",
        f"Rủi ro dự kiến: {trade.planned_risk_usdt:,.2f} USDT" if trade.planned_risk_usdt else "Rủi ro dự kiến: —",
    ])


def exit_message(trade) -> str:
    net = trade.net_pnl or 0.0
    icon = "✅" if net > 0 else "🔴"
    pct = f" ({trade.net_pnl_pct:+.2f}%)" if trade.net_pnl_pct is not None else ""
    rr = f" | {trade.realized_rr:+.2f}R" if trade.realized_rr is not None else ""
    hours = trade.hold_duration_hours
    held = f"{hours / 24:.1f} ngày" if hours is not None and hours >= 24 else (
        f"{hours:.1f} giờ" if hours is not None else "—")
    return "\n".join([
        f"{icon} Bot vừa đóng lệnh (PAPER): {_side(trade.direction)} {trade.symbol}",
        f"Lý do: {EXIT_LABEL.get(trade.exit_reason, trade.exit_reason)}",
        f"Giá vào: {_px(trade.actual_entry)} → Giá ra: {_px(trade.exit_price)}",
        f"Lời/lỗ ròng: {net:+,.2f} USDT{pct}{rr}",
        f"Thời gian giữ: {held}",
    ])


def notify_entry(trade) -> None:
    try:
        send(entry_message(trade))
    except Exception as e:
        logger.warning("Telegram entry notice failed", error=str(e))


def notify_exit(trade) -> None:
    try:
        send(exit_message(trade))
    except Exception as e:
        logger.warning("Telegram exit notice failed", error=str(e))
