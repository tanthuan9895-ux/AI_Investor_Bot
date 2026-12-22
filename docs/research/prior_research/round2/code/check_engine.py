"""Engine check (no new trial): reproduce the previous study's F1b-01 numbers with the new simulator.
Old study selection window = 2017-08-17..2023-12-31 -> uses a panel ending 2024-01-01 (already-seen data, baseline only)."""
from lib import *
import sys
end = TS(sys.argv[1]) if len(sys.argv) > 1 else TS('2024-01-01')
P = Panel(end); up = (P.C > P.sma(50)).values
for sc in ('cons', 'norm', 'stress'):
    D, ep, _ = sim(P, up, ~up, twl=P.tw(), scen=sc)
    print(sc, summarize(D, ep, T0, end))
