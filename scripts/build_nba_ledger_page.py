#!/usr/bin/env python3
"""NBA season ledger page: every itemized pick, in units, clickable by day.

Writes ledger/nba/2025-26.json (data) and ledger/nba/index.html (page):
  - season stats in units (1u = 25 $PP; plays are sized 0.8u–4u)
  - running-units chart; tap a point to open that day
  - calendar heat map; tap a day to see every pick with its units, the
    final score, the sim's line vs the book's, and when it was logged
Only SETTLED picks are published (seal-safe: a pick appears here after its
game is final). Rows the owner reinstated after a late log keep a visible
"logged late" tag — the ledger hides nothing.

  python3 scripts/build_nba_ledger_page.py
"""

import csv
import json
import os
import sys
from datetime import datetime
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, "nba_pipeline"))
from utils.constants import ESPN_ABBR_MAP  # noqa: E402
from utils.ledger import compute_profit, row_odds  # noqa: E402

UNIT = 25.0                       # $PP per unit (owner, 2026-10-05: stakes 20/30/50/100 = 0.8/1.2/2/4u)

MODEL_ONLY_FROM = "2026-10-20"


def season_of(d):
    """NBA season label for a game date: Oct-Dec → that year's season."""
    y, m = int(d[:4]), int(d[5:7])
    start = y if m >= 10 else y - 1
    return f"{start}-{str(start + 1)[2:]}"
ET = ZoneInfo("America/New_York")
OUT_DIR = os.path.join(REPO, "ledger", "nba")
NBA_TO_ESPN = {v: k for k, v in ESPN_ABBR_MAP.items()}


def _log_index():
    idx = {}
    path = os.path.join(REPO, "nba_pipeline", "data", "pick_log.json")
    for p in json.load(open(path)) if os.path.exists(path) else []:
        if p.get("sealed") or "side" not in p:
            continue                                   # sealed until tip: no side to match, never settled yet
        sd = p.get("slate_date", "")
        try:
            d = sd[:10] if sd[:1].isdigit() else datetime.strptime(
                f"{sd} {p.get('captured_at', '')[:4]}", "%b %d %Y").strftime("%Y-%m-%d")
        except ValueError:
            continue
        idx[(d, p["matchup"].strip(), p["side"].strip())] = p
    return idx


def grade_spread(r):
    """W/L/P of a spread row from its final score, or None when it can't be graded."""
    try:
        h, a = float(r["home_score"]), float(r["away_score"])
        team, line = r["side"].split()
        away, home = [x.strip() for x in r["matchup"].split("@")]
        x = {home: h - a, away: a - h}[team] + float(line.replace("PK", "0"))
    except (KeyError, TypeError, ValueError):
        return None
    return "W" if x > 0 else "L" if x < 0 else "P"


def _et(ts):
    try:
        return datetime.fromisoformat(str(ts).replace("Z", "+00:00")).astimezone(ET).strftime("%-I:%M %p ET")
    except (TypeError, ValueError):
        return None


def build():
    teams = json.load(open(os.path.join(REPO, "data", "reference", "nba_teams_espn_2026.json")))["teams"]
    colors = {}
    for espn, t in teams.items():
        nba = ESPN_ABBR_MAP.get(espn, espn)
        colors[nba] = {"c": t["color"], "name": t["name"]}
    logs = _log_index()
    import model_record
    # 2026-27 on is the model's record only (owner rule, 2027-01-02): model_record.is_model / model_risk
    contract = {(p["date"], p.get("matchup"), p.get("pick_text")): p for p in model_record.load()}
    rows = []
    for r in csv.DictReader(open(os.path.join(REPO, "nba_pipeline", "data", "picks.csv"))):
        cp = contract.get((r["date"], r["matchup"].strip(), r["side"].strip())) if r["date"] >= MODEL_ONLY_FROM else None
        if r["date"] >= MODEL_ONLY_FROM and (cp is None or not model_record.is_model(cp)):
            continue                                   # the owner's own pick, or not readable yet
        if cp:
            risk = model_record.model_risk(cp)
            if risk != float(r["risk"] or 0):
                r = dict(r, risk=str(risk), profit=str(compute_profit(r["result"], risk, row_odds(r))))
        # Owner (2027-01-02): every pick the sim logged is on the page, including those it kept
        # back from members (void as NOT RELEASED in picks.csv, which stays as it is), graded on
        # the final. Any other void stays off.
        unsent = (r.get("void_reason") or "").startswith("NOT RELEASED")
        if unsent:
            r = dict(r, result=grade_spread(r) or "V")
            r["profit"] = compute_profit(r["result"], float(r["risk"] or 0), row_odds(r))
        if r["result"] not in ("W", "L", "P"):
            continue                                   # pending/void never published here
        away, home = [x.strip() for x in r["matchup"].split("@")]
        lg = logs.get((r["date"], r["matchup"].strip(), r["side"].strip()), {})
        risk = float(r["risk"] or 0)
        profit = float(r["profit"] or 0)
        try:
            final = f"{away} {int(float(r['away_score']))} – {home} {int(float(r['home_score']))}"
        except (TypeError, ValueError):
            final = ""
        rows.append({
            "date": r["date"], "away": away, "home": home,
            "pick": r["side"], "type": r["type"],
            "odds": r.get("odds") or ("-110" if r["type"] == "spread" else ""),
            "result": r["result"], "stake_u": round(risk / UNIT, 2), "units": round(profit / UNIT, 2),
            "final": final, "logged": _et(r.get("captured_at")),
            "unsent": unsent,
            "late": (r.get("void_reason") or "").startswith("REINSTATED"),
            "live": (r.get("live") or "").strip() or None,   # owner /live: score and clock when taken
            "conf": lg.get("conf_1_10"),
            # sim margin for the picked side = edge - line (verified on every
            # logged pick: NYK +5.0 with 6.0 edge -> sim NYK by 1.0)
            "edge": lg.get("spread_edge"),
            "sim_margin": (round(float(lg["spread_edge"]) - float(lg["line_value"]), 1)
                           if r["type"] == "spread" and lg.get("spread_edge") is not None
                           and lg.get("line_value") is not None else None),
        })
    rows.sort(key=lambda x: (x["date"], x["away"]))
    os.makedirs(OUT_DIR, exist_ok=True)
    seasons = sorted({season_of(r["date"]) for r in rows})
    for season in seasons:
        rs = [r for r in rows if season_of(r["date"]) == season]
        w = sum(x["result"] == "W" for x in rs)
        l = sum(x["result"] == "L" for x in rs)
        p = sum(x["result"] == "P" for x in rs)
        risked = sum(x["stake_u"] for x in rs if x["result"] != "P")
        units = sum(x["units"] for x in rs)
        data = {
            "season": season, "unit_pp": UNIT,
            "generated": datetime.now(ET).strftime("%Y-%m-%d %H:%M ET"),
            "summary": {"w": w, "l": l, "p": p, "units": round(units, 2), "risked_u": round(risked, 2),
                        "roi": round(100 * units / risked, 1) if risked else 0, "picks": len(rs),
                        "unsent": sum(x["unsent"] for x in rs),
                        "first": rs[0]["date"], "last": rs[-1]["date"]},
            "teams": colors, "picks": rs,
        }
        with open(os.path.join(OUT_DIR, f"{season}.json"), "w") as f:
            json.dump(data, f, separators=(",", ":"))
        print(f"ledger/nba/{season}: {len(rs)} picks, {w}-{l}-{p}, {units:+.1f}u on {risked:.1f}u")
    with open(os.path.join(OUT_DIR, "seasons.json"), "w") as f:
        json.dump(seasons, f)
    tpl = open(os.path.join(HERE, "templates", "nba_ledger.html")).read()
    with open(os.path.join(OUT_DIR, "index.html"), "w") as f:
        f.write(tpl.replace("__SEASON__", seasons[-1] if seasons else ""))


if __name__ == "__main__":
    build()
