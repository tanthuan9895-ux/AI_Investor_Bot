# Live trading: security plan and step-by-step enablement

Status: **NOT ENABLED.** The bot is paper trading only. Nothing in this document may be
done automatically: each step is done by the owner, guided step by step, and only after
the owner decides to trade real money.

Preconditions before starting (all required):

- A strategy has passed the learning protocol (sealed holdout, forward paper trial with
  enough trades, profit factor > 1 after realistic costs). Today (2026-12) v12 is still a
  paper trial.
- The owner explicitly decides "go live" with a fixed amount of money they can afford to lose.

## Threat model (what we protect against)

| Risk | Defence |
|---|---|
| API key stolen -> funds withdrawn | key has NO withdraw permission; IP whitelist |
| Key stolen -> account trashed by trades | separate sub-account holding only the trading budget; loss limits |
| Bot bug sends wrong / repeated orders | order size caps, kill switch, reconciliation, alerts |
| Laptop stolen / compromised | FileVault, firewall, secrets outside git, local-only dashboard |
| Secret leaks via git, logs, chat | `.env` gitignored, secrets never logged, never pasted into chat |

## Step-by-step (do in order; each step is checked before the next)

### Step 1 - Binance account hygiene
1. Enable 2FA with an authenticator app or passkey/security key (not SMS only).
2. Enable the anti-phishing code and the withdrawal address whitelist on the main account.
3. Check the fee tier (VIP level) and whether fees are paid in BNB; give these to the bot's
   cost model so paper costs match reality.

### Step 2 - Dedicated sub-account
1. Create a sub-account used only by the bot.
2. Transfer only the trading budget into it (start small, e.g. 5-10% of the intended size).
3. The main account keeps everything else; the bot never sees main-account keys.

### Step 3 - API key (on the sub-account)
1. Prefer an Ed25519 key (generated locally; Binance only receives the public key).
2. Permissions: **Enable Reading** + **Enable Spot & Margin Trading** (and Futures only if
   the short book is used). **Withdrawals: OFF. Universal transfer: OFF.**
3. Restrict access to trusted IPs only (the home public IP; a static IP or VPS if it changes).
4. Never paste the key or secret into chat, an issue, a commit, or a screenshot.

### Step 4 - Store the secret on the machine
1. Put it in `src/.env` (already gitignored) with `chmod 600`, or in the macOS Keychain.
2. Verify: `git check-ignore src/.env` prints the path; `git status` does not show it.
3. The app reads it from the environment only; it must never be logged or returned by any API.

### Step 5 - Machine security
1. FileVault ON, macOS firewall ON, automatic security updates ON.
2. Dashboard and API stay bound to `127.0.0.1` (already done for nginx/API).
   Remote access only through a private VPN (e.g. Tailscale), never a public port.
3. Machine user account has a strong password; screen locks quickly.

### Step 6 - Code safeguards (must be implemented and tested before any real order)
1. A separate live execution module behind an explicit `LIVE_TRADING=true` switch,
   default off; paper code stays the default path.
2. Hard limits: max order notional, max open positions, max daily loss, max total
   drawdown -> on breach the bot stops opening positions (kill switch).
3. Manual kill switch: one command / button that cancels open orders and halts trading.
4. Reconciliation: every few minutes compare bot positions with exchange balances and
   orders; any mismatch halts trading and alerts.
5. Idempotent orders (client order IDs) so retries cannot double-submit.
6. Telegram notifications (notify only - owner decision 2026-12-22: **no per-order manual
   approval**; the bot trades on its own within the limits above). Send a message for:
   every entry and exit fill (coin, side, size, price, fees, P&L on exit), order errors or
   rejections, kill switch triggered, reconciliation mismatch, daily summary.
   Bot token stored like the API secret (`.env`, chmod 600, never logged); messages go only
   to the owner's chat ID; a Telegram outage never blocks trading or exits.
7. Tests for all of the above, plus a dry run against the Binance Spot Testnet.

### Step 7 - Phased rollout
1. Testnet run (mechanics only) - 1-2 weeks.
2. Live with a tiny budget - compare real fills/fees with paper for 1 month.
3. Increase the budget only if live results track paper results and no incidents occurred.

### Ongoing
- Rotate the API key every ~90 days and whenever a leak is suspected (delete old key).
- Review the Binance API management page and login history monthly.
- If anything looks wrong: kill switch first, delete the API key, investigate after.
