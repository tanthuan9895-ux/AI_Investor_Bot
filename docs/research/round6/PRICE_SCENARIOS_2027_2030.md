# Round 6: price scenarios 2027-2030 for BTC, ETH, SOL, BNB

Date 2026-12-28. Paper research only. Nothing in `src/`, the database, Docker, git or the active strategy v12 was
touched. Every number is produced by `research/r6_projection.py` from the frozen snapshot (`research_data/`, manifest
`82729b3d…`); the tables are copied from the generated `research/results/r6/tables.md`.

> ## Read this first
>
> **Nobody can predict crypto prices four years ahead, and this document does not.** It shows *ranges* of prices that
> would be unsurprising if the next four years behave statistically like the last nine. The ranges are enormous: for
> BTC at the end of 2030 the middle 80 % of scenarios runs from about **12,000 to 470,000** USDT. That width is the
> honest result, not a defect of the method.
>
> - The **"median" is not a forecast.** It is the line with half of the scenarios above and half below. The real
>   price will almost certainly not follow it.
> - One scenario in five lies **outside** the P10-P90 range by construction, and when the method was tested on the
>   past it missed more often than that on the upside (section 4).
> - The data cover 9 years, about **two** complete market cycles, and only four coins that **survived**. Hundreds of
>   coins that went to zero are not in the data.
> - Do not size any position, loan or plan on a number from these tables.

## 1. What was asked and what is delivered

The owner asked for a price prediction for the four coins for the next four years, by month and by year. A single
predicted price per month would be invented precision, so the deliverable is, per coin and per month from 2027-01 to
2030-12:

- **P10 / P25 / median / P75 / P90** of a statistical scenario model (section 2.1), and
- the **halving-cycle analog**: what the price would be if the coin repeated, from today, what it did at the same
  point of the two previous cycles (section 2.2).

| | BTC | ETH | SOL | BNB |
|---|---|---|---|---|
| Price now (live DB, 2026-12-28, forming daily bar) | 47,991.76 | 1,534.43 | 58.34 | 454.60 |
| Last daily close in the snapshot (2026-12-21) | 45,047.52 | 1,487.46 | 58.03 | 441.40 |
| Last full month close in the snapshot (2026-11-30) | 59,612.76 | 1,665.49 | 72.57 | 554.72 |
| All-time high (intraday, Binance spot) | 126,199.63 (2025-10-06) | 4,956.78 (2025-08-24) | 295.83 (2025-01-19) | 1,375.11 (2025-10-13) |
| Now versus all-time high | -62.0 % | -69.0 % | -80.3 % | -66.9 % |

**Anchor.** The statistical model learns from complete months only (returns up to 2026-11; the unfinished December is
not in the return sample). The scenarios *start* from the price now, treated as the 2026-12 month-end (three days
remain), because December has already taken about 20 % off the November close and starting from November would put
every table about 20 % too high. Table T9 in the appendix gives the cross-check that starts from the November close.

## 2. Method in plain words

### 2.1 Statistical bands (block bootstrap)

1. Take the month-end closes and compute the monthly percentage changes (log returns).
2. Build one imaginary future by drawing 48 months from that history, with replacement. Months are drawn in
   **blocks** of consecutive months (average block length 6 months, random length), so that runs of good or bad months
   and calm or wild periods stay together. The same calendar months are drawn for every coin, so the coins rise and
   fall together as they did in reality (monthly correlation with BTC: ETH 0.78, BNB 0.61, SOL 0.59).
3. Repeat 20,000 times (seed 7) and read off, for every month, the price below which 10 %, 25 %, 50 %, 75 % and 90 %
   of the imaginary futures lie.

Return history used: BTC, ETH, BNB jointly 2017-12 to 2026-11 (108 months). SOL exists only since 2020-08, so SOL
comes from a second run on the four coins jointly, 2020-09 to 2026-11 (75 months, one and a half cycles).

**Why blocks of 6 months.** Month-to-month returns are weakly positively related at lag 1 (autocorrelation 0.05 to
0.21) and the *size* of moves clusters for several months (autocorrelation of absolute returns 0.1 to 0.24 at lags
up to about 3-11). Six months keeps that; table T8 shows that blocks of 3 or 12 months give nearly the same bands, so
the choice is not critical.

**Three variants of the average trend (drift).** The spread of the bands comes from volatility; where the centre of
the bands goes depends entirely on what average monthly growth is assumed. Historical averages (log return per
month): BTC +1.67 %, ETH +1.26 %, BNB +5.23 %, SOL +3.64 %.

| Variant | Assumption | Median multiple after 48 months |
|---|---|---|
| RAW | every coin keeps its own historical average growth | BTC about 2.1x, ETH 1.7x, SOL 5x, BNB 10.6x |
| **SHRUNK (reference)** | every coin grows at **half of BTC's historical average** (+0.83 % a month, about +10.5 % a year) | about 1.3-1.5x |
| ZERO | no trend at all: only volatility | about 0.9-1.0x |

**Which one is more realistic: SHRUNK, with ZERO as the cautious companion. RAW should not be believed.**

- RAW extrapolates BNB at 10.6x and SOL at 5x in four years (BNB median 4,840, P90 87,300). Those averages come from
  the coins' early years (BNB started at about 1.5 USDT in 2017) and from the fact that these four were chosen
  *because* they survived and grew. A coin worth tens of billions cannot repeat the growth it had when it was tiny.
- The calibration test agrees for the 4-year horizon: with RAW, BNB and SOL ended **below the P10 line in 53-56 %**
  of the past 48-month windows (nominal 10 %), see T6.
- BTC's own growth is clearly slowing from cycle to cycle (section 2.2). Half of the historical BTC average is a
  judgment, not an estimate; it is roughly the growth rate between the last two cycle peaks
  (67.5k to 124.7k in 47 months = +1.3 % a month) discounted for the same slowing.
- Against SHRUNK and ZERO, honestly: in the past they were too **low**. Realised prices ended above their P90 line in
  14-26 % of cases and below P10 almost never (section 4). The past had more growth than these variants assume. If
  the future still has it, the reference tables are too pessimistic; if growth keeps fading, they are about right.

### 2.2 Halving-cycle analog

Bitcoin's issuance halves about every four years (2016-07, 2020-05, 2024-04; next expected about 2028-04). The two
complete cycles in the data both peaked about 18 months after the halving and bottomed about a year later:

| Cycle | Peak (daily close) | Months after halving | Low after the peak | Fall | Peak / previous peak | Peak / previous low |
|---|---|---|---|---|---|---|
| 2016 halving | 19,103 (2017-12-16) | 17 | 3,212 (2018-12-15) | -83.2 % | not in data | not in data |
| 2020 halving | 67,526 (2021-11-08) | 17.9 | 15,781 (2022-11-21) | -76.6 % | 3.53x | 21.0x |
| 2024 halving | 124,659 (2025-10-06) | 17.5 | 43,079 (2026-12-05) *so far* | -65.4 % *so far* | 1.85x | 7.9x |

Today is month 32 after the 2024 halving. The analog takes the two earlier cycles at their month 32 (2019-03 and
2023-01) and applies their *relative* price path (percentage changes, not price levels) to today's price. Because
each cycle has been weaker than the one before (peak-over-low 21.0x then 7.9x: in log terms the second is 0.68 of the
first), every analog is also shown **damped** to 0.68 of its log move. That gives four analog paths per coin (two
cycles x plain / damped); SOL has data for the 2020 cycle only (two paths). The "analog median" is the middle of the
available paths; "analog range" is their minimum and maximum.

Weaknesses that must be kept in mind:

- **Two cycles is not a sample.** The decay factor 0.68 is one observation. With the 2013 peak missing from the data
  nothing about earlier cycles can be checked here.
- **The analogs can only go up.** In both earlier cycles month 32 came *after* the low (months 29 and 30). In this
  cycle the lowest close so far was on 2026-12-05, in month 32 itself, and nothing shows that it is the final low.
  Both analog paths therefore start in a recovery; if the market is not yet at its low, they are too high from the
  first month.
- The 2020 analog needs data up to 2027-01 and stops at 2026-11: for 2030-11 and 2030-12 only the 2016 cycle is
  left (marked `*`; the jump in the analog median there is an artefact), and SOL has none (`n/a`).
- The analog knows nothing about ETFs, regulation, interest rates or anything else that differs from 2019 and 2023.

The analog medians are far above the statistical medians (BTC end of 2028: analog 249,000 against 56,400). That gap is
the difference between "the four-year cycle repeats once more" and "no assumption about the cycle". The data cannot
decide between them.

## 3. Year-end summary

Statistical bands, **SHRUNK** variant, with ZERO and RAW alongside. "P(> today)" = share of scenarios with the
year-end price above the price now; "P(> ATH)" = share above the all-time high *at that year-end*;
"P(< half of today)" = share below 50 % of the price now.

| coin | year-end | P10 | median | P90 | P(> today) | P(> ATH) | P(< half of today) | ZERO P10 / med / P90 | ZERO P(> today) / P(> ATH) | RAW P10 / med / P90 | analog range | analog median |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| BTC | 2027 | 21,100 | 52,100 | 135,000 | 54 % | 11 % | 14 % | 19,100 / 47,100 / 122,000 | 49 % / 9 % | 23,300 / 57,600 / 149,000 | 65,000 – 88,400 | 73,800 |
| BTC | 2028 | 16,100 | 56,400 | 223,000 | 56 % | 23 % | 20 % | 13,200 / 46,100 / 182,000 | 49 % / 18 % | 19,700 / 68,900 / 272,000 | 132,000 – 687,000 | 249,000 |
| BTC | 2029 | 13,400 | 62,700 | 333,000 | 58 % | 29 % | 22 % | 9,940 / 46,400 / 247,000 | 49 % / 22 % | 18,100 / 84,700 / 450,000 | 110,000 – 532,000 | 200,000 |
| BTC | 2030 | 11,700 | 69,200 | 467,000 | 60 % | 34 % | 23 % | 7,820 / 46,400 / 313,000 | 49 % / 25 % | 17,400 / 103,000 / 697,000 | 179,000 – 333,000 (1 cycle) | 244,000 |
| ETH | 2027 | 517 | 1,650 | 5,780 | 53 % | 12 % | 20 % | 468 / 1,500 / 5,230 | 48 % / 11 % | 545 / 1,740 / 6,080 | 1,440 – 2,210 | 1,700 |
| ETH | 2028 | 358 | 1,750 | 10,900 | 54 % | 22 % | 25 % | 293 / 1,430 / 8,920 | 48 % / 18 % | 397 / 1,940 / 12,100 | 2,520 – 20,800 | 5,370 |
| ETH | 2029 | 267 | 1,910 | 18,200 | 56 % | 28 % | 28 % | 197 / 1,410 / 13,400 | 48 % / 23 % | 311 / 2,220 / 21,200 | 2,060 – 35,600 | 5,550 |
| ETH | 2030 | 212 | 2,130 | 26,700 | 57 % | 33 % | 29 % | 142 / 1,430 / 17,900 | 49 % / 26 % | 259 / 2,620 / 32,700 | 8,700 – 19,800 (1 cycle) | 13,100 |
| SOL | 2027 | 10.4 | 53.6 | 530 | 48 % | 17 % | 34 % | 9.16 / 47.1 / 465 | 45 % / 15 % | 14.2 / 72.8 / 719 | 151 – 236 | 189 |
| SOL | 2028 | 5.14 | 68.2 | 1,400 | 53 % | 26 % | 36 % | 3.96 / 52.5 / 1,080 | 48 % / 23 % | 9.47 / 126 / 2,590 | 273 – 565 | 393 |
| SOL | 2029 | 3.13 | 81.4 | 2,810 | 55 % | 31 % | 35 % | 2.12 / 55.0 / 1,900 | 49 % / 26 % | 7.83 / 204 / 7,040 | 160 – 258 | 203 |
| SOL | 2030 | 2.22 | 86.4 | 5,430 | 55 % | 35 % | 35 % | 1.32 / 51.2 / 3,220 | 48 % / 29 % | 7.54 / 294 / 18,400 | n/a | n/a |
| BNB | 2027 | 157 | 404 | 2,420 | 46 % | 17 % | 24 % | 142 / 366 / 2,190 | 42 % / 16 % | 266 / 685 / 4,110 | 325 – 443 | 398 |
| BNB | 2028 | 99.2 | 456 | 4,320 | 50 % | 26 % | 30 % | 81.2 / 373 / 3,540 | 45 % / 22 % | 285 / 1,310 / 12,400 | 770 – 7,840 | 1,760 |
| BNB | 2029 | 72.7 | 521 | 6,960 | 53 % | 31 % | 32 % | 53.8 / 386 / 5,150 | 47 % / 25 % | 354 / 2,540 / 33,900 | 848 – 11,100 | 2,130 |
| BNB | 2030 | 55.0 | 587 | 10,600 | 55 % | 34 % | 32 % | 36.9 / 393 / 7,090 | 47 % / 28 % | 454 / 4,840 / 87,300 | 3,240 – 8,210 (1 cycle) | 5,160 |

How to read one row (BTC, end of 2028): one scenario in ten is below 16,100, half are below 56,400, one in ten is above
223,000. 56 % of scenarios are above today's price, 23 % above the old high, 20 % below half of today's price. The
two-cycle analog says 132,000 to 687,000.

Chance that the price is above the old high, or below half of today's price, at **any** month-end up to that
year-end:

| coin | year-end | ever > ATH (SHRUNK) | ever < half of today (SHRUNK) | ever > ATH (ZERO) | ever < half of today (ZERO) |
|---|---|---|---|---|---|
| BTC | 2027 | 16 % | 22 % | 14 % | 27 % |
| BTC | 2028 | 33 % | 37 % | 28 % | 44 % |
| BTC | 2029 | 44 % | 45 % | 37 % | 53 % |
| BTC | 2030 | 52 % | 50 % | 43 % | 58 % |
| ETH | 2027 | 16 % | 32 % | 14 % | 35 % |
| ETH | 2028 | 33 % | 47 % | 28 % | 52 % |
| ETH | 2029 | 44 % | 54 % | 38 % | 60 % |
| ETH | 2030 | 52 % | 58 % | 44 % | 65 % |
| SOL | 2027 | 24 % | 51 % | 22 % | 54 % |
| SOL | 2028 | 40 % | 65 % | 36 % | 68 % |
| SOL | 2029 | 50 % | 71 % | 45 % | 75 % |
| SOL | 2030 | 57 % | 74 % | 51 % | 78 % |
| BNB | 2027 | 23 % | 37 % | 22 % | 42 % |
| BNB | 2028 | 38 % | 55 % | 36 % | 60 % |
| BNB | 2029 | 48 % | 62 % | 44 % | 67 % |
| BNB | 2030 | 55 % | 66 % | 50 % | 71 % |

For BTC the model gives about the same chance (roughly 50 %) of touching a new all-time high as of trading below
24,000 at some month-end before 2031. For SOL, halving from here at some point is the more likely of the two.

## 4. Calibration: how the method would have done in the past

For each anchor month the same procedure was run with **only the data available at that time** and compared with the
price actually reached 12, 24 and 48 months later. A well-calibrated method has 80 % of outcomes inside P10-P90,
10 % below and 10 % above.

January anchors 2019-2025 (all coins with at least 12 months of history):

| variant | h | n | inside_10_90_pct | below_p10_pct | above_p90_pct | inside_25_75_pct | above_median_pct |
|---|---|---|---|---|---|---|---|
| RAW | 12 | 25 | 72.0 | 16.0 | 12.0 | 48.0 | 56.0 |
| RAW | 24 | 21 | 71.4 | 9.5 | 19.0 | 47.6 | 47.6 |
| RAW | 48 | 13 | 53.8 | 15.4 | 30.8 | 46.2 | 38.5 |
| SHRUNK | 12 | 25 | 76.0 | 8.0 | 16.0 | 48.0 | 72.0 |
| SHRUNK | 24 | 21 | 66.7 | 0.0 | 33.3 | 52.4 | 71.4 |
| SHRUNK | 48 | 13 | 53.8 | 0.0 | 46.2 | 38.5 | 69.2 |
| ZERO | 12 | 25 | 76.0 | 4.0 | 20.0 | 48.0 | 68.0 |
| ZERO | 24 | 21 | 71.4 | 0.0 | 28.6 | 52.4 | 76.2 |
| ZERO | 48 | 13 | 61.5 | 0.0 | 38.5 | 30.8 | 84.6 |

Every monthly anchor (heavily overlapping windows):

| variant | h | n | inside_10_90_pct | below_p10_pct | above_p90_pct | inside_25_75_pct | above_median_pct |
|---|---|---|---|---|---|---|---|
| RAW | 12 | 307 | 78.8 | 7.5 | 13.7 | 46.3 | 45.6 |
| RAW | 24 | 259 | 76.4 | 9.3 | 14.3 | 46.3 | 44.0 |
| RAW | 48 | 163 | 58.3 | 21.5 | 20.2 | 33.7 | 37.4 |
| SHRUNK | 12 | 307 | 83.7 | 2.0 | 14.3 | 61.2 | 58.6 |
| SHRUNK | 24 | 259 | 77.6 | 1.2 | 21.2 | 56.4 | 64.5 |
| SHRUNK | 48 | 163 | 74.2 | 0.0 | 25.8 | 51.5 | 71.8 |
| ZERO | 12 | 307 | 85.0 | 1.3 | 13.7 | 65.1 | 62.2 |
| ZERO | 24 | 259 | 79.9 | 0.0 | 20.1 | 58.3 | 74.9 |
| ZERO | 48 | 163 | 76.7 | 0.0 | 23.3 | 50.9 | 89.6 |

Honest reading:

- **Counts overstate the evidence.** Twelve-month windows starting one month apart share eleven months, and the four
  coins move together. Nine years contain about 8 independent 12-month windows, 4 independent 24-month windows and
  **2** independent 48-month windows. The percentages above are descriptive, not a statistical validation.
- **Coverage looks near nominal only because the bands are huge.** In these tests the median P90/P10 ratio was 21x at
  12 months, 71x at 24 months and 379x at 48 months.
- **The misses are one-sided for SHRUNK and ZERO:** 14-26 % of outcomes above P90, 0-2 % below P10. They would have
  been systematically too cautious in the past decade. With the January anchors, SHRUNK at 24 months had 67 % inside
  and 33 % above; at 48 months 54 % inside and 46 % above (13 observations).
- **RAW was balanced at 12-24 months but broke at 48 months** (58 % inside, 21.5 % below, 20 % above): too high for
  BNB and SOL (53-56 % below P10), too low for BTC and ETH (29-39 % above P90). Extrapolating each coin's own past
  growth was the least reliable choice at exactly the horizon the owner asks about.
- **Early anchors failed badly.** In 2019-01 and 2020-01 the history was 13-25 months of bear market; nearly every
  24-month outcome was above P90 (BTC from 2019-01: band 791-2,800, realised 28,900). The method learns only what it
  has seen. Today it has seen two bull markets and three bear markets; a regime it has not seen will break it again.
- By coin (T6): SOL's bands are so wide that nothing fell outside them at 24-48 months for ZERO, which says the bands
  are uninformative, not that they are good.

## 5. Monthly tables

SHRUNK variant: P10 / P25 / median / P75 / P90. ZERO variant: P10 and P90 for comparison. Analog: median and range of
the available cycle paths (`*` = only the 2016 cycle is available). All prices in USDT, rounded to three significant
figures. Full precision, the 5 % / 95 % lines, the RAW variant and every single analog path are in
`research/results/r6/monthly_<COIN>.csv`.

### BTC (price now 47,991.76; SHRUNK bands, ZERO P10 / P90 alongside)

| month | P10 | P25 | median | P75 | P90 | ZERO P10 | ZERO P90 | analog median | analog min – max |
|---|---|---|---|---|---|---|---|---|---|
| 2027-01 | 39,200 | 43,600 | 47,800 | 53,400 | 61,900 | 38,900 | 61,400 | 52,400 | 48,000 – 62,200 |
| 2027-02 | 34,600 | 40,900 | 48,600 | 58,100 | 68,000 | 34,000 | 66,900 | 68,300 | 55,300 – 100,000 |
| 2027-03 | 33,600 | 39,900 | 48,400 | 59,200 | 76,500 | 32,800 | 74,600 | 75,100 | 56,300 – 127,000 |
| 2027-04 | 31,300 | 37,800 | 47,700 | 63,300 | 82,100 | 30,300 | 79,400 | 70,600 | 53,600 – 118,000 |
| 2027-05 | 28,700 | 36,000 | 48,500 | 66,300 | 93,100 | 27,500 | 89,300 | 73,500 | 57,900 – 112,000 |
| 2027-06 | 26,900 | 35,300 | 49,000 | 67,800 | 96,600 | 25,500 | 91,900 | 68,500 | 56,300 – 96,900 |
| 2027-07 | 25,300 | 34,300 | 49,700 | 69,600 | 103,000 | 23,900 | 96,800 | 66,700 | 51,900 – 107,000 |
| 2027-08 | 24,000 | 33,800 | 50,900 | 72,600 | 109,000 | 22,500 | 102,000 | 63,700 | 53,300 – 88,200 |
| 2027-09 | 23,200 | 32,400 | 51,400 | 75,200 | 115,000 | 21,500 | 107,000 | 71,100 | 63,100 – 84,100 |
| 2027-10 | 22,400 | 32,400 | 51,800 | 79,100 | 119,000 | 20,600 | 109,000 | 81,100 | 66,900 – 109,000 |
| 2027-11 | 21,900 | 32,000 | 51,800 | 82,000 | 128,000 | 19,900 | 117,000 | 83,200 | 72,300 – 99,700 |
| 2027-12 | 21,100 | 31,700 | 52,100 | 84,700 | 135,000 | 19,100 | 122,000 | 73,800 | 65,000 – 88,400 |
| 2028-01 | 20,500 | 31,100 | 52,300 | 87,000 | 141,000 | 18,400 | 126,000 | 96,700 | 79,400 – 127,000 |
| 2028-02 | 20,000 | 30,800 | 52,800 | 89,400 | 149,000 | 17,800 | 132,000 | 107,000 | 84,500 – 148,000 |
| 2028-03 | 19,200 | 30,100 | 53,200 | 92,400 | 156,000 | 16,900 | 138,000 | 99,400 | 82,600 – 126,000 |
| 2028-04 | 18,900 | 30,000 | 53,800 | 95,500 | 164,000 | 16,500 | 143,000 | 115,000 | 95,700 – 140,000 |
| 2028-05 | 18,500 | 29,800 | 53,600 | 98,500 | 170,000 | 16,000 | 148,000 | 113,000 | 94,500 – 136,000 |
| 2028-06 | 18,100 | 29,500 | 53,400 | 102,000 | 176,000 | 15,600 | 152,000 | 110,000 | 92,400 – 134,000 |
| 2028-07 | 17,900 | 29,300 | 53,700 | 104,000 | 183,000 | 15,300 | 157,000 | 116,000 | 90,600 – 161,000 |
| 2028-08 | 17,600 | 28,900 | 54,300 | 106,000 | 193,000 | 14,900 | 163,000 | 135,000 | 95,100 – 230,000 |
| 2028-09 | 17,200 | 29,000 | 54,700 | 109,000 | 201,000 | 14,400 | 168,000 | 162,000 | 102,000 – 338,000 |
| 2028-10 | 16,900 | 29,000 | 55,400 | 112,000 | 206,000 | 14,000 | 171,000 | 199,000 | 127,000 – 387,000 |
| 2028-11 | 16,500 | 28,900 | 56,000 | 114,000 | 213,000 | 13,600 | 176,000 | 218,000 | 124,000 – 528,000 |
| 2028-12 | 16,100 | 28,700 | 56,400 | 118,000 | 223,000 | 13,200 | 182,000 | 249,000 | 132,000 – 687,000 |
| 2029-01 | 15,800 | 28,500 | 57,000 | 121,000 | 233,000 | 12,800 | 189,000 | 225,000 | 116,000 – 675,000 |
| 2029-02 | 15,500 | 28,200 | 58,000 | 122,000 | 238,000 | 12,500 | 192,000 | 192,000 | 114,000 – 436,000 |
| 2029-03 | 15,300 | 28,100 | 57,700 | 126,000 | 246,000 | 12,200 | 197,000 | 201,000 | 125,000 – 410,000 |
| 2029-04 | 15,100 | 27,800 | 58,100 | 128,000 | 257,000 | 11,900 | 203,000 | 224,000 | 134,000 – 485,000 |
| 2029-05 | 15,000 | 27,800 | 58,900 | 130,000 | 263,000 | 11,800 | 207,000 | 237,000 | 136,000 – 551,000 |
| 2029-06 | 14,700 | 28,000 | 59,500 | 133,000 | 274,000 | 11,400 | 213,000 | 240,000 | 143,000 – 512,000 |
| 2029-07 | 14,400 | 27,700 | 59,900 | 136,000 | 284,000 | 11,100 | 219,000 | 260,000 | 137,000 – 717,000 |
| 2029-08 | 14,200 | 27,600 | 60,600 | 139,000 | 294,000 | 10,900 | 225,000 | 260,000 | 142,000 – 666,000 |
| 2029-09 | 14,000 | 27,600 | 60,800 | 142,000 | 306,000 | 10,600 | 232,000 | 238,000 | 138,000 – 540,000 |
| 2029-10 | 13,800 | 27,200 | 61,300 | 145,000 | 313,000 | 10,400 | 236,000 | 203,000 | 121,000 – 450,000 |
| 2029-11 | 13,600 | 27,000 | 62,200 | 147,000 | 322,000 | 10,200 | 241,000 | 208,000 | 119,000 – 505,000 |
| 2029-12 | 13,400 | 27,000 | 62,700 | 152,000 | 333,000 | 9,940 | 247,000 | 200,000 | 110,000 – 532,000 |
| 2030-01 | 13,200 | 27,000 | 63,100 | 153,000 | 338,000 | 9,730 | 248,000 | 173,000 | 98,800 – 440,000 |
| 2030-02 | 13,000 | 27,000 | 63,400 | 157,000 | 349,000 | 9,480 | 254,000 | 165,000 | 100,000 – 372,000 |
| 2030-03 | 13,000 | 27,000 | 64,600 | 160,000 | 361,000 | 9,380 | 261,000 | 149,000 | 108,000 – 233,000 |
| 2030-04 | 12,800 | 26,800 | 64,900 | 163,000 | 372,000 | 9,190 | 267,000 | 154,000 | 105,000 – 272,000 |
| 2030-05 | 12,500 | 26,800 | 65,300 | 167,000 | 386,000 | 8,880 | 274,000 | 131,000 | 90,300 – 234,000 |
| 2030-06 | 12,400 | 26,600 | 66,100 | 169,000 | 395,000 | 8,730 | 278,000 | 134,000 | 94,700 – 227,000 |
| 2030-07 | 12,200 | 26,400 | 66,500 | 172,000 | 404,000 | 8,510 | 282,000 | 153,000 | 110,000 – 240,000 |
| 2030-08 | 12,100 | 26,500 | 67,200 | 174,000 | 414,000 | 8,380 | 287,000 | 148,000 | 115,000 – 201,000 |
| 2030-09 | 12,100 | 26,600 | 67,600 | 177,000 | 431,000 | 8,300 | 296,000 | 141,000 | 109,000 – 193,000 |
| 2030-10 | 11,900 | 26,400 | 67,900 | 181,000 | 441,000 | 8,100 | 300,000 | 139,000 | 91,300 – 270,000 |
| 2030-11 | 11,900 | 26,400 | 68,700 | 187,000 | 453,000 | 8,020 | 306,000 | 205,000* | 155,000 – 271,000 |
| 2030-12 | 11,700 | 26,100 | 69,200 | 190,000 | 467,000 | 7,820 | 313,000 | 244,000* | 179,000 – 333,000 |

### ETH (price now 1,534.43; SHRUNK bands, ZERO P10 / P90 alongside)

| month | P10 | P25 | median | P75 | P90 | ZERO P10 | ZERO P90 | analog median | analog min – max |
|---|---|---|---|---|---|---|---|---|---|
| 2027-01 | 1,190 | 1,280 | 1,540 | 1,810 | 2,250 | 1,180 | 2,230 | 1,620 | 1,550 – 1,760 |
| 2027-02 | 1,010 | 1,220 | 1,560 | 2,040 | 2,560 | 990 | 2,520 | 2,040 | 1,690 – 2,910 |
| 2027-03 | 903 | 1,130 | 1,610 | 2,070 | 2,840 | 881 | 2,770 | 2,130 | 1,720 – 3,180 |
| 2027-04 | 803 | 1,120 | 1,600 | 2,290 | 3,060 | 776 | 2,960 | 1,930 | 1,720 – 2,370 |
| 2027-05 | 757 | 1,070 | 1,630 | 2,380 | 3,280 | 726 | 3,150 | 1,810 | 1,750 – 1,870 |
| 2027-06 | 707 | 1,020 | 1,640 | 2,500 | 3,580 | 673 | 3,400 | 1,810 | 1,710 – 1,960 |
| 2027-07 | 680 | 1,000 | 1,640 | 2,540 | 3,960 | 641 | 3,740 | 1,700 | 1,570 – 1,980 |
| 2027-08 | 610 | 996 | 1,650 | 2,640 | 4,310 | 571 | 4,030 | 1,610 | 1,590 – 1,640 |
| 2027-09 | 571 | 970 | 1,650 | 2,700 | 4,630 | 530 | 4,290 | 1,560 | 1,400 – 1,760 |
| 2027-10 | 555 | 943 | 1,660 | 2,820 | 4,980 | 511 | 4,580 | 1,890 | 1,810 – 1,990 |
| 2027-11 | 544 | 925 | 1,670 | 2,860 | 5,420 | 497 | 4,940 | 2,130 | 1,960 – 2,360 |
| 2027-12 | 517 | 898 | 1,650 | 2,950 | 5,780 | 468 | 5,230 | 1,700 | 1,440 – 2,210 |
| 2028-01 | 504 | 885 | 1,650 | 3,060 | 5,990 | 453 | 5,370 | 2,390 | 1,980 – 3,230 |
| 2028-02 | 486 | 886 | 1,660 | 3,160 | 6,330 | 432 | 5,640 | 2,610 | 2,150 – 3,530 |
| 2028-03 | 469 | 853 | 1,660 | 3,250 | 6,790 | 414 | 5,990 | 2,410 | 2,110 – 2,920 |
| 2028-04 | 460 | 844 | 1,670 | 3,360 | 7,210 | 403 | 6,310 | 3,200 | 2,760 – 3,760 |
| 2028-05 | 443 | 827 | 1,650 | 3,450 | 7,750 | 385 | 6,730 | 3,310 | 2,600 – 4,710 |
| 2028-06 | 430 | 815 | 1,670 | 3,570 | 8,110 | 370 | 6,980 | 3,010 | 2,490 – 3,910 |
| 2028-07 | 420 | 810 | 1,680 | 3,660 | 8,500 | 358 | 7,250 | 2,720 | 2,100 – 4,190 |
| 2028-08 | 413 | 792 | 1,690 | 3,800 | 9,010 | 350 | 7,620 | 3,240 | 2,150 – 6,690 |
| 2028-09 | 399 | 782 | 1,710 | 3,950 | 9,480 | 335 | 7,960 | 3,390 | 2,100 – 7,990 |
| 2028-10 | 384 | 774 | 1,710 | 4,060 | 9,900 | 319 | 8,240 | 5,000 | 2,730 – 14,200 |
| 2028-11 | 371 | 760 | 1,740 | 4,200 | 10,400 | 306 | 8,620 | 4,870 | 2,540 – 15,400 |
| 2028-12 | 358 | 760 | 1,750 | 4,320 | 10,900 | 293 | 8,920 | 5,370 | 2,520 – 20,800 |
| 2029-01 | 347 | 751 | 1,770 | 4,450 | 11,600 | 282 | 9,400 | 5,010 | 1,940 – 30,100 |
| 2029-02 | 337 | 734 | 1,790 | 4,590 | 12,000 | 271 | 9,690 | 4,480 | 1,690 – 29,400 |
| 2029-03 | 331 | 724 | 1,780 | 4,730 | 12,400 | 265 | 9,920 | 4,190 | 1,670 – 24,700 |
| 2029-04 | 326 | 726 | 1,780 | 4,830 | 13,000 | 258 | 10,300 | 5,160 | 2,110 – 27,500 |
| 2029-05 | 320 | 727 | 1,790 | 4,990 | 13,500 | 251 | 10,600 | 5,670 | 2,080 – 37,200 |
| 2029-06 | 310 | 716 | 1,810 | 5,120 | 14,000 | 242 | 10,900 | 6,610 | 2,730 – 32,600 |
| 2029-07 | 303 | 703 | 1,820 | 5,250 | 14,700 | 234 | 11,300 | 8,130 | 3,060 – 46,500 |
| 2029-08 | 294 | 695 | 1,840 | 5,370 | 15,200 | 225 | 11,700 | 8,110 | 2,950 – 50,300 |
| 2029-09 | 289 | 689 | 1,860 | 5,580 | 15,900 | 220 | 12,100 | 7,230 | 2,800 – 39,900 |
| 2029-10 | 278 | 682 | 1,880 | 5,700 | 16,700 | 209 | 12,600 | 5,730 | 2,360 – 29,200 |
| 2029-11 | 273 | 666 | 1,900 | 5,780 | 17,100 | 204 | 12,800 | 5,870 | 2,350 – 31,700 |
| 2029-12 | 267 | 668 | 1,910 | 5,940 | 18,200 | 197 | 13,400 | 5,550 | 2,060 – 35,600 |
| 2030-01 | 264 | 665 | 1,940 | 6,010 | 18,500 | 194 | 13,600 | 4,670 | 1,770 – 29,600 |
| 2030-02 | 259 | 660 | 1,960 | 6,150 | 19,300 | 188 | 14,000 | 4,300 | 1,860 – 21,100 |
| 2030-03 | 251 | 657 | 1,970 | 6,390 | 19,900 | 182 | 14,400 | 3,640 | 1,950 – 11,600 |
| 2030-04 | 246 | 655 | 1,990 | 6,570 | 20,700 | 176 | 14,800 | 4,000 | 1,800 – 18,200 |
| 2030-05 | 243 | 658 | 1,980 | 6,760 | 21,300 | 173 | 15,100 | 3,450 | 1,520 – 16,900 |
| 2030-06 | 239 | 653 | 2,000 | 6,810 | 22,000 | 168 | 15,500 | 3,560 | 1,710 – 14,400 |
| 2030-07 | 233 | 646 | 2,020 | 6,960 | 22,900 | 163 | 16,000 | 4,340 | 2,070 – 17,100 |
| 2030-08 | 228 | 639 | 2,050 | 7,210 | 23,300 | 158 | 16,200 | 4,240 | 2,190 – 14,000 |
| 2030-09 | 226 | 637 | 2,080 | 7,340 | 23,900 | 155 | 16,400 | 3,780 | 1,950 – 13,000 |
| 2030-10 | 222 | 639 | 2,080 | 7,460 | 24,800 | 151 | 16,900 | 3,570 | 1,590 – 17,200 |
| 2030-11 | 216 | 629 | 2,110 | 7,680 | 25,600 | 146 | 17,300 | 11,800* | 7,990 – 17,400 |
| 2030-12 | 212 | 624 | 2,130 | 7,850 | 26,700 | 142 | 17,900 | 13,100* | 8,700 – 19,800 |

### SOL (price now 58.34; SHRUNK bands, ZERO P10 / P90 alongside)

| month | P10 | P25 | median | P75 | P90 | ZERO P10 | ZERO P90 | analog median | analog min – max |
|---|---|---|---|---|---|---|---|---|---|
| 2027-01 | 39.2 | 46.0 | 56.8 | 71.3 | 91.6 | 38.8 | 90.6 | 54.2 | 53.4 – 54.9 |
| 2027-02 | 29.8 | 43.9 | 54.9 | 77.6 | 122 | 29.1 | 119 | 52.6 | 51.6 – 53.7 |
| 2027-03 | 25.8 | 37.2 | 54.2 | 86.7 | 158 | 25.0 | 153 | 55.9 | 55.5 – 56.4 |
| 2027-04 | 21.6 | 35.1 | 54.1 | 90.0 | 211 | 20.7 | 202 | 51.9 | 50.8 – 53.1 |
| 2027-05 | 20.2 | 32.7 | 52.3 | 101 | 252 | 19.1 | 239 | 47.8 | 46.0 – 49.6 |
| 2027-06 | 16.3 | 30.1 | 52.8 | 115 | 316 | 15.3 | 296 | 58.0 | 57.9 – 58.0 |
| 2027-07 | 15.5 | 27.9 | 51.4 | 126 | 318 | 14.3 | 295 | 49.7 | 48.1 – 51.2 |
| 2027-08 | 15.1 | 26.1 | 52.4 | 138 | 391 | 13.8 | 359 | 53.1 | 52.1 – 54.0 |
| 2027-09 | 13.2 | 25.0 | 51.2 | 143 | 418 | 12.0 | 379 | 86.8 | 80.5 – 93.7 |
| 2027-10 | 12.5 | 24.3 | 52.1 | 161 | 444 | 11.2 | 398 | 125 | 108 – 145 |
| 2027-11 | 11.2 | 23.3 | 53.8 | 178 | 477 | 9.97 | 423 | 197 | 156 – 248 |
| 2027-12 | 10.4 | 22.1 | 53.6 | 189 | 530 | 9.16 | 465 | 189 | 151 – 236 |
| 2028-01 | 9.72 | 21.2 | 54.5 | 201 | 604 | 8.43 | 524 | 235 | 180 – 307 |
| 2028-02 | 9.08 | 20.5 | 56.5 | 215 | 680 | 7.80 | 584 | 350 | 249 – 494 |
| 2028-03 | 8.42 | 19.7 | 57.7 | 223 | 762 | 7.15 | 647 | 237 | 181 – 309 |
| 2028-04 | 7.87 | 19.1 | 59.7 | 234 | 839 | 6.61 | 705 | 296 | 217 – 404 |
| 2028-05 | 7.36 | 18.4 | 61.5 | 246 | 902 | 6.12 | 750 | 267 | 200 – 358 |
| 2028-06 | 6.98 | 18.0 | 61.9 | 256 | 983 | 5.74 | 808 | 305 | 222 – 419 |
| 2028-07 | 6.65 | 17.7 | 62.8 | 265 | 1,050 | 5.41 | 854 | 250 | 189 – 330 |
| 2028-08 | 6.24 | 17.7 | 65.2 | 279 | 1,110 | 5.02 | 889 | 276 | 205 – 372 |
| 2028-09 | 5.93 | 17.0 | 66.0 | 288 | 1,190 | 4.71 | 949 | 301 | 220 – 411 |
| 2028-10 | 5.63 | 16.5 | 67.0 | 301 | 1,280 | 4.43 | 1,010 | 401 | 277 – 579 |
| 2028-11 | 5.33 | 16.1 | 67.0 | 312 | 1,330 | 4.15 | 1,030 | 331 | 238 – 462 |
| 2028-12 | 5.14 | 15.8 | 68.2 | 326 | 1,400 | 3.96 | 1,080 | 393 | 273 – 565 |
| 2029-01 | 4.88 | 15.3 | 70.4 | 333 | 1,470 | 3.72 | 1,120 | 270 | 201 – 361 |
| 2029-02 | 4.68 | 15.2 | 70.7 | 349 | 1,560 | 3.53 | 1,170 | 233 | 179 – 304 |
| 2029-03 | 4.50 | 15.0 | 71.5 | 363 | 1,660 | 3.35 | 1,240 | 269 | 201 – 360 |
| 2029-04 | 4.30 | 15.0 | 73.1 | 378 | 1,800 | 3.17 | 1,330 | 282 | 209 – 382 |
| 2029-05 | 4.13 | 14.9 | 73.9 | 394 | 1,940 | 3.01 | 1,410 | 280 | 207 – 378 |
| 2029-06 | 3.92 | 14.7 | 75.1 | 399 | 2,060 | 2.83 | 1,490 | 306 | 223 – 420 |
| 2029-07 | 3.74 | 14.1 | 75.4 | 412 | 2,170 | 2.67 | 1,550 | 348 | 247 – 489 |
| 2029-08 | 3.61 | 14.1 | 77.0 | 425 | 2,280 | 2.55 | 1,610 | 360 | 254 – 509 |
| 2029-09 | 3.55 | 14.0 | 77.5 | 435 | 2,410 | 2.48 | 1,680 | 328 | 236 – 457 |
| 2029-10 | 3.45 | 14.0 | 79.6 | 449 | 2,580 | 2.38 | 1,780 | 247 | 187 – 326 |
| 2029-11 | 3.27 | 13.8 | 81.6 | 469 | 2,700 | 2.23 | 1,840 | 233 | 179 – 304 |
| 2029-12 | 3.13 | 13.5 | 81.4 | 491 | 2,810 | 2.12 | 1,900 | 203 | 160 – 258 |
| 2030-01 | 3.06 | 13.2 | 81.5 | 509 | 2,980 | 2.04 | 1,990 | 168 | 137 – 206 |
| 2030-02 | 2.93 | 13.1 | 81.2 | 518 | 3,220 | 1.94 | 2,130 | 166 | 136 – 203 |
| 2030-03 | 2.89 | 13.1 | 82.2 | 544 | 3,350 | 1.89 | 2,190 | 166 | 136 – 203 |
| 2030-04 | 2.76 | 13.0 | 82.2 | 555 | 3,580 | 1.79 | 2,320 | 165 | 135 – 201 |
| 2030-05 | 2.65 | 12.9 | 81.8 | 570 | 3,740 | 1.70 | 2,390 | 150 | 125 – 180 |
| 2030-06 | 2.64 | 12.8 | 84.5 | 605 | 4,040 | 1.67 | 2,560 | 149 | 124 – 178 |
| 2030-07 | 2.55 | 12.9 | 83.8 | 620 | 4,240 | 1.60 | 2,660 | 199 | 157 – 251 |
| 2030-08 | 2.48 | 12.8 | 83.7 | 645 | 4,340 | 1.53 | 2,690 | 223 | 173 – 288 |
| 2030-09 | 2.37 | 12.5 | 85.3 | 664 | 4,560 | 1.45 | 2,790 | 187 | 149 – 233 |
| 2030-10 | 2.36 | 12.5 | 85.6 | 680 | 4,880 | 1.43 | 2,960 | 148 | 124 – 177 |
| 2030-11 | 2.31 | 12.2 | 86.9 | 708 | 5,140 | 1.39 | 3,080 | n/a | n/a |
| 2030-12 | 2.22 | 12.0 | 86.4 | 730 | 5,430 | 1.32 | 3,220 | n/a | n/a |

### BNB (price now 454.60; SHRUNK bands, ZERO P10 / P90 alongside)

| month | P10 | P25 | median | P75 | P90 | ZERO P10 | ZERO P90 | analog median | analog min – max |
|---|---|---|---|---|---|---|---|---|---|
| 2027-01 | 343 | 397 | 442 | 516 | 589 | 340 | 584 | 486 | 439 – 571 |
| 2027-02 | 300 | 368 | 435 | 535 | 669 | 295 | 658 | 567 | 459 – 852 |
| 2027-03 | 281 | 343 | 429 | 541 | 775 | 274 | 756 | 581 | 480 – 832 |
| 2027-04 | 248 | 320 | 418 | 581 | 1,110 | 240 | 1,070 | 528 | 447 – 719 |
| 2027-05 | 228 | 298 | 410 | 613 | 1,410 | 218 | 1,350 | 443 | 350 – 546 |
| 2027-06 | 218 | 290 | 399 | 644 | 1,560 | 207 | 1,480 | 396 | 351 – 424 |
| 2027-07 | 204 | 278 | 401 | 674 | 1,760 | 193 | 1,660 | 419 | 316 – 516 |
| 2027-08 | 191 | 263 | 399 | 736 | 1,880 | 179 | 1,760 | 379 | 313 – 422 |
| 2027-09 | 178 | 254 | 399 | 789 | 1,950 | 165 | 1,810 | 360 | 330 – 385 |
| 2027-10 | 171 | 248 | 393 | 811 | 2,150 | 157 | 1,980 | 414 | 332 – 473 |
| 2027-11 | 165 | 239 | 400 | 841 | 2,250 | 150 | 2,060 | 469 | 454 – 498 |
| 2027-12 | 157 | 230 | 404 | 889 | 2,420 | 142 | 2,190 | 398 | 325 – 443 |
| 2028-01 | 149 | 227 | 406 | 931 | 2,610 | 134 | 2,340 | 489 | 439 – 582 |
| 2028-02 | 144 | 223 | 412 | 977 | 2,820 | 128 | 2,510 | 565 | 443 – 884 |
| 2028-03 | 138 | 219 | 416 | 1,030 | 2,950 | 122 | 2,610 | 536 | 399 – 843 |
| 2028-04 | 132 | 217 | 422 | 1,070 | 3,060 | 115 | 2,680 | 614 | 508 – 865 |
| 2028-05 | 127 | 212 | 422 | 1,110 | 3,230 | 110 | 2,810 | 645 | 549 – 848 |
| 2028-06 | 122 | 207 | 432 | 1,170 | 3,420 | 105 | 2,950 | 723 | 644 – 840 |
| 2028-07 | 118 | 203 | 436 | 1,230 | 3,570 | 101 | 3,050 | 695 | 632 – 776 |
| 2028-08 | 114 | 199 | 434 | 1,270 | 3,690 | 96.6 | 3,130 | 746 | 676 – 827 |
| 2028-09 | 110 | 196 | 441 | 1,320 | 3,840 | 92.1 | 3,220 | 799 | 690 – 968 |
| 2028-10 | 107 | 194 | 446 | 1,370 | 3,940 | 88.6 | 3,280 | 901 | 751 – 1,150 |
| 2028-11 | 102 | 191 | 453 | 1,410 | 4,120 | 84.5 | 3,400 | 1,580 | 789 – 5,450 |
| 2028-12 | 99.2 | 189 | 456 | 1,450 | 4,320 | 81.2 | 3,540 | 1,760 | 770 – 7,840 |
| 2029-01 | 96.3 | 186 | 458 | 1,500 | 4,450 | 78.1 | 3,620 | 2,100 | 699 – 16,100 |
| 2029-02 | 93.0 | 185 | 465 | 1,530 | 4,560 | 74.9 | 3,670 | 1,750 | 713 – 9,160 |
| 2029-03 | 89.7 | 183 | 468 | 1,560 | 4,760 | 71.6 | 3,800 | 1,660 | 709 – 7,870 |
| 2029-04 | 88.5 | 181 | 468 | 1,600 | 4,940 | 70.0 | 3,910 | 1,790 | 755 – 8,620 |
| 2029-05 | 86.8 | 178 | 474 | 1,630 | 5,120 | 68.2 | 4,020 | 2,010 | 754 – 12,000 |
| 2029-06 | 84.2 | 178 | 481 | 1,650 | 5,330 | 65.5 | 4,150 | 2,060 | 849 – 10,000 |
| 2029-07 | 83.8 | 176 | 487 | 1,710 | 5,560 | 64.7 | 4,290 | 2,390 | 903 – 13,600 |
| 2029-08 | 82.6 | 174 | 489 | 1,750 | 5,760 | 63.2 | 4,410 | 2,750 | 1,010 – 16,100 |
| 2029-09 | 79.4 | 170 | 499 | 1,770 | 6,010 | 60.3 | 4,560 | 2,670 | 1,060 – 13,300 |
| 2029-10 | 76.9 | 169 | 504 | 1,800 | 6,380 | 57.9 | 4,810 | 2,150 | 916 – 9,700 |
| 2029-11 | 74.8 | 167 | 513 | 1,860 | 6,650 | 55.8 | 4,970 | 2,180 | 908 – 10,300 |
| 2029-12 | 72.7 | 165 | 521 | 1,900 | 6,960 | 53.8 | 5,150 | 2,130 | 848 – 11,100 |
| 2030-01 | 70.2 | 164 | 526 | 1,930 | 7,200 | 51.6 | 5,290 | 1,810 | 722 – 9,770 |
| 2030-02 | 68.8 | 163 | 532 | 1,990 | 7,470 | 50.1 | 5,440 | 1,720 | 723 – 8,320 |
| 2030-03 | 66.7 | 162 | 537 | 2,030 | 7,720 | 48.2 | 5,580 | 1,510 | 721 – 5,690 |
| 2030-04 | 65.6 | 161 | 544 | 2,050 | 7,890 | 47.0 | 5,650 | 1,760 | 795 – 7,350 |
| 2030-05 | 64.4 | 160 | 549 | 2,080 | 8,080 | 45.8 | 5,740 | 1,540 | 665 – 7,240 |
| 2030-06 | 62.5 | 158 | 555 | 2,150 | 8,300 | 44.0 | 5,850 | 1,610 | 698 – 7,380 |
| 2030-07 | 61.1 | 157 | 563 | 2,200 | 8,650 | 42.7 | 6,040 | 1,820 | 780 – 8,440 |
| 2030-08 | 58.7 | 155 | 561 | 2,270 | 8,930 | 40.7 | 6,190 | 1,870 | 839 – 7,790 |
| 2030-09 | 58.0 | 154 | 575 | 2,280 | 9,300 | 39.8 | 6,390 | 1,670 | 790 – 6,380 |
| 2030-10 | 56.7 | 153 | 576 | 2,320 | 9,650 | 38.6 | 6,580 | 1,610 | 672 – 8,090 |
| 2030-11 | 55.3 | 151 | 584 | 2,410 | 10,000 | 37.4 | 6,790 | 4,950* | 3,140 – 7,810 |
| 2030-12 | 55.0 | 152 | 587 | 2,440 | 10,600 | 36.9 | 7,090 | 5,160* | 3,240 – 8,210 |

## 6. Limitations

1. **Survivorship.** BTC, ETH, SOL and BNB are in the bot because they are large today. Their historical growth is
   not what a coin picked in 2017 or 2020 would have earned on average, and the model has no scenario in which a coin
   fails outright (exchange collapse, chain failure, regulatory ban, delisting). BNB depends on one company; SOL
   fell 96 % from 2021-11 to 2022-12. The true lower tail is fatter than P10 shows.
2. **Only about two cycles.** 108 months of joint data (75 for SOL). Four-year statements rest on two non-overlapping
   four-year periods. No statistics can make that reliable.
3. **Regime changes.** Spot ETFs, institutional holders, regulation, the level of interest rates, the stablecoin
   system and the shrinking size of the halving relative to trading volume all differ from 2017-2022. Volatility has
   been falling as the market grew; if that continues the bands are too wide, and the growth assumptions too high.
4. **Diminishing returns.** Measured once (peak multiples 3.53x then 1.85x). The SHRUNK variant and the damped analog
   are two different rough ways of allowing for it; neither is estimated with any precision.
5. **Fat tails and month-end sampling.** Monthly closes hide intramonth extremes (BTC's intraday high 126,200 against
   the highest daily close 124,659; crashes such as 2020-03 were deeper inside the month). Probabilities of touching a
   level intramonth are higher than the month-end figures in T2. The bootstrap can only replay months that happened;
   a month worse than the worst in the data (BTC 2022-06: -37 %) has probability zero in the model, not in
   reality.
6. **No fundamentals.** No on-chain data, no macro data, no valuation, no supply schedule beyond the halving dates.
   Price history only.
7. **Starting price.** The start is the live price of 2026-12-28 treated as the December close; the snapshot's own
   last bar is 2026-12-21. Starting from the November close instead moves every line up by about 24 % for BTC (T9),
   which is small next to the width of the bands.
8. **Drift choice is a judgment.** The centre of every band is set by an assumption (half of BTC's past growth), not
   by evidence. Section 4 shows the past decade was better than that assumption.
9. **Not a trading input.** Nothing here was selected, optimised or tested as a strategy; it does not consume the
   research budgets (registry entry `PROJ-R6-FULL`, kind `engine_check`, cumulative N stays 403) and gives no reason
   to change v12 or the DCA conclusions of round 5.

## 7. Practical meaning for the owner

- The statistics say about **55-60 %** that each coin is above today's price at the end of 2030 and about **one in
  three** that it is above its old high; and about **one in four to one in three** that it is below half of today's
  price. That is a description of uncertainty, close to a coin flip with a large stake either way.
- The cycle analog is more optimistic (BTC 110,000-690,000 in 2028-2029), but it is two observations and assumes the
  low is already in.
- This supports what round 5 concluded: for a long-term pot, small regular purchases (plain DCA) that do not depend
  on any forecast; position sizes that survive a further halving of the price.

## Appendix

### A1. January anchors in detail (SHRUNK)

| anchor | coin | months ahead | history (months) | start price | P10 | median | P90 | realised | where |
|---|---|---|---|---|---|---|---|---|---|
| 2019-01 | BTC | 12 | 13 | 3,700 | 1,460 | 2,350 | 3,810 | 7,200 | above_p90 |
| 2019-01 | BTC | 24 | 13 | 3,700 | 791 | 1,490 | 2,800 | 28,900 | above_p90 |
| 2019-01 | BTC | 48 | 13 | 3,700 | 262 | 606 | 1,400 | 16,500 | above_p90 |
| 2019-01 | ETH | 12 | 13 | 131 | 24.3 | 86.5 | 296 | 129 | inside |
| 2019-01 | ETH | 24 | 13 | 131 | 11.7 | 54.0 | 270 | 736 | above_p90 |
| 2019-01 | ETH | 48 | 13 | 131 | 2.64 | 20.4 | 178 | 1,200 | above_p90 |
| 2019-01 | BNB | 12 | 13 | 6.11 | 0.693 | 4.09 | 21.3 | 13.7 | inside |
| 2019-01 | BNB | 24 | 13 | 6.11 | 0.305 | 2.55 | 24.2 | 37.4 | above_p90 |
| 2019-01 | BNB | 48 | 13 | 6.11 | 0.0567 | 0.946 | 18.3 | 246 | above_p90 |
| 2020-01 | BTC | 12 | 25 | 7,200 | 2,720 | 5,940 | 17,900 | 28,900 | above_p90 |
| 2020-01 | BTC | 24 | 25 | 7,200 | 1,740 | 6,050 | 24,100 | 46,200 | above_p90 |
| 2020-01 | BTC | 48 | 25 | 7,200 | 990 | 5,220 | 32,500 | 42,300 | above_p90 |
| 2020-01 | ETH | 12 | 25 | 129 | 33.7 | 126 | 410 | 736 | above_p90 |
| 2020-01 | ETH | 24 | 25 | 129 | 21.3 | 112 | 562 | 3,680 | above_p90 |
| 2020-01 | ETH | 48 | 25 | 129 | 10.5 | 95.2 | 860 | 2,280 | above_p90 |
| 2020-01 | BNB | 12 | 25 | 13.7 | 2.64 | 13.1 | 58.9 | 37.4 | inside |
| 2020-01 | BNB | 24 | 25 | 13.7 | 1.53 | 11.7 | 92.8 | 511 | above_p90 |
| 2020-01 | BNB | 48 | 25 | 13.7 | 0.661 | 9.89 | 167 | 312 | above_p90 |
| 2021-01 | BTC | 12 | 37 | 28,900 | 11,900 | 35,300 | 98,100 | 46,200 | inside |
| 2021-01 | BTC | 24 | 37 | 28,900 | 10,600 | 40,200 | 168,000 | 16,500 | inside |
| 2021-01 | BTC | 48 | 37 | 28,900 | 8,910 | 58,000 | 371,000 | 93,600 | inside |
| 2021-01 | ETH | 12 | 37 | 736 | 186 | 934 | 4,090 | 3,680 | inside |
| 2021-01 | ETH | 24 | 37 | 736 | 132 | 1,120 | 8,350 | 1,200 | inside |
| 2021-01 | ETH | 48 | 37 | 736 | 84.3 | 1,440 | 26,300 | 3,340 | inside |
| 2021-01 | BNB | 12 | 37 | 37.4 | 9.39 | 37.3 | 248 | 511 | above_p90 |
| 2021-01 | BNB | 24 | 37 | 37.4 | 6.53 | 51.9 | 507 | 246 | inside |
| 2021-01 | BNB | 48 | 37 | 37.4 | 3.82 | 65.9 | 1,510 | 702 | inside |
| 2022-01 | BTC | 12 | 49 | 46,200 | 20,000 | 53,300 | 173,000 | 16,500 | below_p10 |
| 2022-01 | BTC | 24 | 49 | 46,200 | 15,500 | 67,000 | 314,000 | 42,300 | inside |
| 2022-01 | BTC | 48 | 49 | 46,200 | 12,300 | 98,700 | 849,000 | 87,600 | inside |
| 2022-01 | ETH | 12 | 49 | 3,680 | 925 | 4,770 | 20,300 | 1,200 | inside |
| 2022-01 | ETH | 24 | 49 | 3,680 | 587 | 5,700 | 51,900 | 2,280 | inside |
| 2022-01 | ETH | 48 | 49 | 3,680 | 332 | 8,160 | 183,000 | 2,970 | inside |
| 2022-01 | BNB | 12 | 49 | 511 | 109 | 558 | 3,720 | 246 | inside |
| 2022-01 | BNB | 24 | 49 | 511 | 62.7 | 736 | 8,770 | 312 | inside |
| 2022-01 | BNB | 48 | 49 | 511 | 37.2 | 1,070 | 37,500 | 864 | inside |
| 2022-01 | SOL | 12 | 16 | 170 | 24.6 | 273 | 3,280 | 9.97 | below_p10 |
| 2022-01 | SOL | 24 | 16 | 170 | 19.9 | 482 | 10,000 | 102 | inside |
| 2022-01 | SOL | 48 | 16 | 170 | 21.4 | 1,410 | 81,500 | 125 | inside |
| 2023-01 | BTC | 12 | 61 | 16,500 | 5,810 | 15,800 | 58,000 | 42,300 | inside |
| 2023-01 | BTC | 24 | 61 | 16,500 | 3,860 | 16,700 | 90,500 | 93,600 | above_p90 |
| 2023-01 | ETH | 12 | 61 | 1,200 | 287 | 1,170 | 5,870 | 2,280 | inside |
| 2023-01 | ETH | 24 | 61 | 1,200 | 173 | 1,230 | 11,100 | 3,340 | inside |
| 2023-01 | BNB | 12 | 61 | 246 | 53.2 | 219 | 1,570 | 312 | inside |
| 2023-01 | BNB | 24 | 61 | 246 | 31.2 | 236 | 2,650 | 702 | inside |
| 2023-01 | SOL | 12 | 28 | 9.97 | 0.478 | 10.7 | 357 | 102 | inside |
| 2023-01 | SOL | 24 | 28 | 9.97 | 0.178 | 13.3 | 1,010 | 189 | inside |
| 2024-01 | BTC | 12 | 73 | 42,300 | 17,000 | 46,500 | 140,000 | 93,600 | inside |
| 2024-01 | BTC | 24 | 73 | 42,300 | 13,200 | 51,100 | 227,000 | 87,600 | inside |
| 2024-01 | ETH | 12 | 73 | 2,280 | 636 | 2,460 | 11,100 | 3,340 | inside |
| 2024-01 | ETH | 24 | 73 | 2,280 | 408 | 2,580 | 22,100 | 2,970 | inside |
| 2024-01 | BNB | 12 | 73 | 312 | 81.0 | 260 | 2,190 | 702 | inside |
| 2024-01 | BNB | 24 | 73 | 312 | 42.0 | 321 | 4,840 | 864 | inside |
| 2024-01 | SOL | 12 | 40 | 102 | 11.0 | 107 | 1,790 | 189 | inside |
| 2024-01 | SOL | 24 | 40 | 102 | 4.47 | 151 | 5,240 | 125 | inside |
| 2025-01 | BTC | 12 | 85 | 93,600 | 40,100 | 112,000 | 306,000 | 87,600 | inside |
| 2025-01 | ETH | 12 | 85 | 3,340 | 1,050 | 4,030 | 15,600 | 2,970 | inside |
| 2025-01 | BNB | 12 | 85 | 702 | 213 | 653 | 4,870 | 864 | inside |
| 2025-01 | SOL | 12 | 52 | 189 | 24.7 | 244 | 2,690 | 125 | inside |

### A2. Calibration by coin, every monthly anchor

| variant | h | coin | n | inside_10_90_pct | below_p10_pct | above_p90_pct |
|---|---|---|---|---|---|---|
| RAW | 12 | BNB | 85 | 82.4 | 8.2 | 9.4 |
| RAW | 12 | BTC | 85 | 72.9 | 5.9 | 21.2 |
| RAW | 12 | ETH | 85 | 78.8 | 2.4 | 18.8 |
| RAW | 12 | SOL | 52 | 82.7 | 17.3 | 0.0 |
| RAW | 24 | BNB | 73 | 83.6 | 16.4 | 0.0 |
| RAW | 24 | BTC | 73 | 71.2 | 5.5 | 23.3 |
| RAW | 24 | ETH | 73 | 72.6 | 0.0 | 27.4 |
| RAW | 24 | SOL | 40 | 80.0 | 20.0 | 0.0 |
| RAW | 48 | BNB | 49 | 46.9 | 53.1 | 0.0 |
| RAW | 48 | BTC | 49 | 71.4 | 0.0 | 28.6 |
| RAW | 48 | ETH | 49 | 61.2 | 0.0 | 38.8 |
| RAW | 48 | SOL | 16 | 43.8 | 56.2 | 0.0 |
| SHRUNK | 12 | BNB | 85 | 84.7 | 0.0 | 15.3 |
| SHRUNK | 12 | BTC | 85 | 75.3 | 3.5 | 21.2 |
| SHRUNK | 12 | ETH | 85 | 84.7 | 0.0 | 15.3 |
| SHRUNK | 12 | SOL | 52 | 94.2 | 5.8 | 0.0 |
| SHRUNK | 24 | BNB | 73 | 72.6 | 0.0 | 27.4 |
| SHRUNK | 24 | BTC | 73 | 76.7 | 0.0 | 23.3 |
| SHRUNK | 24 | ETH | 73 | 75.3 | 0.0 | 24.7 |
| SHRUNK | 24 | SOL | 40 | 92.5 | 7.5 | 0.0 |
| SHRUNK | 48 | BNB | 49 | 73.5 | 0.0 | 26.5 |
| SHRUNK | 48 | BTC | 49 | 69.4 | 0.0 | 30.6 |
| SHRUNK | 48 | ETH | 49 | 71.4 | 0.0 | 28.6 |
| SHRUNK | 48 | SOL | 16 | 100.0 | 0.0 | 0.0 |
| ZERO | 12 | BNB | 85 | 85.9 | 0.0 | 14.1 |
| ZERO | 12 | BTC | 85 | 78.8 | 2.4 | 18.8 |
| ZERO | 12 | ETH | 85 | 83.5 | 0.0 | 16.5 |
| ZERO | 12 | SOL | 52 | 96.2 | 3.8 | 0.0 |
| ZERO | 24 | BNB | 73 | 75.3 | 0.0 | 24.7 |
| ZERO | 24 | BTC | 73 | 76.7 | 0.0 | 23.3 |
| ZERO | 24 | ETH | 73 | 76.7 | 0.0 | 23.3 |
| ZERO | 24 | SOL | 40 | 100.0 | 0.0 | 0.0 |
| ZERO | 48 | BNB | 49 | 75.5 | 0.0 | 24.5 |
| ZERO | 48 | BTC | 49 | 73.5 | 0.0 | 26.5 |
| ZERO | 48 | ETH | 49 | 73.5 | 0.0 | 26.5 |
| ZERO | 48 | SOL | 16 | 100.0 | 0.0 | 0.0 |

### A3. Block-length sensitivity (SHRUNK, year-end P10 / median / P90)

| coin | year-end | block 3 | block 6 (used) | block 12 |
|---|---|---|---|---|
| BTC | 2027 | 22,100 / 51,800 / 131,000 | 21,100 / 52,100 / 135,000 | 21,400 / 52,800 / 133,000 |
| BTC | 2028 | 16,500 / 57,300 / 210,000 | 16,100 / 56,400 / 223,000 | 16,100 / 55,600 / 221,000 |
| BTC | 2029 | 13,700 / 63,600 / 316,000 | 13,400 / 62,700 / 333,000 | 13,600 / 64,500 / 317,000 |
| BTC | 2030 | 11,800 / 70,300 / 439,000 | 11,700 / 69,200 / 467,000 | 11,700 / 70,800 / 435,000 |
| ETH | 2027 | 525 / 1,680 / 5,440 | 517 / 1,650 / 5,780 | 523 / 1,640 / 6,260 |
| ETH | 2028 | 361 / 1,860 / 9,800 | 358 / 1,750 / 10,900 | 364 / 1,660 / 12,800 |
| ETH | 2029 | 271 / 2,040 / 15,700 | 267 / 1,910 / 18,200 | 290 / 1,800 / 18,500 |
| ETH | 2030 | 216 / 2,250 / 24,400 | 212 / 2,130 / 26,700 | 229 / 1,990 / 26,500 |
| SOL | 2027 | 10.7 / 57.1 / 503 | 10.4 / 53.6 / 530 | 10.3 / 50.0 / 487 |
| SOL | 2028 | 5.41 / 66.8 / 1,290 | 5.14 / 68.2 / 1,400 | 5.61 / 71.6 / 1,130 |
| SOL | 2029 | 3.35 / 77.4 / 2,800 | 3.13 / 81.4 / 2,810 | 4.03 / 86.2 / 2,020 |
| SOL | 2030 | 2.12 / 87.9 / 5,700 | 2.22 / 86.4 / 5,430 | 3.11 / 87.3 / 3,590 |
| BNB | 2027 | 150 / 412 / 2,280 | 157 / 404 / 2,420 | 164 / 404 / 2,470 |
| BNB | 2028 | 91.1 / 467 / 4,280 | 99.2 / 456 / 4,320 | 108 / 447 / 3,750 |
| BNB | 2029 | 64.2 / 518 / 7,360 | 72.7 / 521 / 6,960 | 86.6 / 529 / 5,220 |
| BNB | 2030 | 47.1 / 581 / 11,600 | 55.0 / 587 / 10,600 | 69.4 / 588 / 8,080 |

### A4. Cross-check: scenarios started from the last full month close (2026-11-30), SHRUNK

Here the model's own first step is December 2026; year-end figures are P10 / median / P90.

| coin | start | 2027 | 2028 | 2029 | 2030 |
|---|---|---|---|---|---|
| BTC | 59,613 | 25,500 / 64,900 / 175,000 | 19,600 / 70,800 / 290,000 | 16,400 / 78,400 / 420,000 | 14,400 / 86,700 / 599,000 |
| ETH | 1,665.5 | 547 / 1,800 / 6,500 | 377 / 1,920 / 12,600 | 287 / 2,110 / 20,100 | 231 / 2,340 / 29,900 |
| SOL | 72.570 | 12.1 / 67.8 / 751 | 6.07 / 87.5 / 1,830 | 3.80 / 101 / 3,710 | 2.70 / 109 / 7,100 |
| BNB | 554.72 | 182 / 495 / 3,180 | 117 / 559 / 5,440 | 85.7 / 642 / 8,790 | 66.0 / 715 / 13,500 |

### A5. Individual analog paths at year-end

| coin | year-end | 2016 cycle | 2016 damped | 2020 cycle | 2020 damped |
|---|---|---|---|---|---|
| BTC | 2027 | 75,000 | 65,000 | 88,400 | 72,600 |
| BTC | 2028 | 687,000 | 292,000 | 213,000 | 132,000 |
| BTC | 2029 | 532,000 | 246,000 | 163,000 | 110,000 |
| BTC | 2030 | 333,000 | 179,000 | n/a | n/a |
| ETH | 2027 | 1,440 | 1,470 | 2,210 | 1,970 |
| ETH | 2028 | 20,800 | 9,020 | 3,200 | 2,520 |
| ETH | 2029 | 35,600 | 13,000 | 2,370 | 2,060 |
| ETH | 2030 | 19,800 | 8,700 | n/a | n/a |
| SOL | 2027 | n/a | n/a | 236 | 151 |
| SOL | 2028 | n/a | n/a | 565 | 273 |
| SOL | 2029 | n/a | n/a | 258 | 160 |
| SOL | 2030 | n/a | n/a | n/a | n/a |
| BNB | 2027 | 325 | 362 | 438 | 443 |
| BNB | 2028 | 7,840 | 3,140 | 987 | 770 |
| BNB | 2029 | 11,100 | 3,980 | 1,140 | 848 |
| BNB | 2030 | 8,210 | 3,240 | n/a | n/a |

### A6. Reproduce

```
python research/r6_projection.py          # writes research/results/r6/ (CSV per coin, summary.json, tables.md)
pytest research/tests/test_r6.py
```

Settings: 20,000 paths, stationary bootstrap with mean block 6 months, seed 7, horizon 48 months, SHRUNK drift =
0.5 x BTC mean monthly log return (0.834 % a month). Calibration: 4,000 paths per anchor, seed 7 + month ordinal,
minimum 12 months of joint history. Environment: Python 3.12, numpy 2.2.1, pandas 2.2.3.
