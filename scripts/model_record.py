#!/usr/bin/env python3
"""The NBA model's own record: every pick it logged, sent to members or not.

Model picks only, at the model's stakes (owner rule, 2027-01-02): a pick the
owner added by hand or took live does not count, and a stake he changed goes
back to the grade's. Picks kept back from members are graded all the same. The
ledger page (build_nba_ledger_page.py) uses the same rules.

  python3 scripts/model_record.py            # print the record
  python3 scripts/model_record.py --write    # also save ledger/nba/model.json for the site

Only games with a final score are counted, so nothing pre-tip is exposed.
Units: picks.json stores stake in $ at $25 = 1u; a win pays at the logged
odds (-110 when missing).
"""

import argparse
import json
import os
from collections import defaultdict
from datetime import date, timedelta

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PICKS = os.path.join(REPO, "picks", "nba.json")
OUT = os.path.join(REPO, "ledger", "nba", "model.json")  # the homepage reads /ledger/nba/model.json
UNIT = 25.0
# Current model build went live for this window (owner's running count).
SINCE = "2026-11-14"
SEASON_START = "2026-10-20"  # 2026-27 opening night


def _payout(odds):
    try:
        o = float(odds)
    except (TypeError, ValueError):
        o = -110.0
    return 100.0 / -o if o < 0 else o / 100.0


# The model's stake per grade, in $PP (¼u ½u 1u 1u 2u; C9-C10 were 2u / 4u through Oct 22).
LADDER = {6: 6.25, 7: 12.5, 8: 25.0, 9: 25.0, 10: 50.0}
RISKS = {6.25, 12.5, 25.0, 50.0, 100.0}


def is_model(p):
    """False for a pick the owner added by hand or took live: those carry no sim number."""
    return bool(p.get("sim_projection")) and not str(p.get("live") or "").strip()


def model_risk(p):
    """The model's stake in $PP: an owner's own stake (off the ladder) goes back to the grade's."""
    risk = float(p.get("units") or 0)
    return risk if risk in RISKS else LADDER.get(int(p.get("conf") or 0), risk)


def grade(p):
    """'W'/'L'/'P' from the final score, or None when not final / not gradable."""
    res, side, line = p.get("result"), p.get("side"), p.get("line")
    if not res or not side or line is None or p.get("bet_type") != "spread":
        return None
    try:
        home_pts, away_pts = (int(x) for x in str(res).split("-"))
    except ValueError:
        return None
    if side == p.get("home"):
        margin = home_pts - away_pts
    elif side == p.get("away"):
        margin = away_pts - home_pts
    else:
        return None
    x = margin + float(line)
    return "W" if x > 0 else "L" if x < 0 else "P"


class Tally:
    def __init__(self):
        self.w = self.l = self.p = 0
        self.u = 0.0

    def add(self, g, p):
        stake = model_risk(p) / UNIT
        if g == "W":
            self.w += 1
            self.u += stake * _payout(p.get("odds"))
        elif g == "L":
            self.l += 1
            self.u -= stake
        else:
            self.p += 1

    def text(self):
        rec = f"{self.w}-{self.l}" + (f"-{self.p}" if self.p else "")
        return f"{rec} ({self.u:+.1f}u)"

    def as_dict(self):
        return {"w": self.w, "l": self.l, "p": self.p, "units": round(self.u, 2)}


def load(path=PICKS):
    with open(path) as f:
        d = json.load(f)
    return d if isinstance(d, list) else d.get("picks", [])


def build(picks, today=None, since=SINCE):
    today = today or date.today().isoformat()
    week_start = (date.fromisoformat(today) - timedelta(days=7)).isoformat()
    yday = (date.fromisoformat(today) - timedelta(days=1)).isoformat()
    t = defaultdict(Tally)
    yday_lines = []
    rows = []
    for p in sorted(picks, key=lambda p: (p.get("date") or "", p.get("matchup") or "")):
        d = p.get("date") or ""
        g = grade(p)
        if not is_model(p) or g is None or d >= today or d < SEASON_START:
            continue
        t["season"].add(g, p)
        if d < since:
            continue
        sent = p.get("status") in ("win", "loss", "push")
        t["window"].add(g, p)
        t["sent" if sent else "unsent"].add(g, p)
        t[f"C{p.get('conf')}"].add(g, p)
        rows.append({"date": d, "matchup": p.get("matchup"), "pick": p.get("pick_text"),
                     "conf": p.get("conf"), "units": round(model_risk(p) / UNIT, 2),
                     "final": p.get("result"), "grade": g, "sent": sent})
        if d >= week_start:
            t["7d"].add(g, p)
        if d == yday:
            t["yday"].add(g, p)
            yday_lines.append(f"{p.get('pick_text')} C{p.get('conf')} {g}" + ("" if sent else " (unsent)"))
    return t, yday_lines, rows


def summary_lines(t, yday_lines, rows=None):
    out = [f"🤖 Model record (every pick, sent or not) since {SINCE}: {t['window'].text()}"]
    if t["yday"].w + t["yday"].l + t["yday"].p:
        out.append(f"  Yesterday {t['yday'].text()}: " + ", ".join(yday_lines))
    out.append(f"  Last 7 days {t['7d'].text()}")
    grades = [f"C{c} {t[f'C{c}'].text()}" for c in (10, 9, 8, 7, 6) if f"C{c}" in t]
    if grades:
        out.append("  " + " · ".join(grades))
    if "sent" in t:
        out.append(f"  Sent {t['sent'].text()} · unsent {t['unsent'].text()}")
    else:
        out.append("  None of these were sent to members.")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--today")
    a = ap.parse_args()
    t, yl, rows = build(load(), a.today)
    print("\n".join(summary_lines(t, yl)))
    if a.write:
        os.makedirs(os.path.dirname(OUT), exist_ok=True)
        with open(OUT, "w") as f:
            json.dump({"since": SINCE, "as_of": a.today or date.today().isoformat(),
                       **{k: v.as_dict() for k, v in sorted(t.items())}, "picks": rows}, f, indent=1)
            f.write("\n")


if __name__ == "__main__":
    main()
