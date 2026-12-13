"""Player fitness / form ranking from box-score and on-court data (no tracking feed).

stats.nba.com (distance and speed per game) blocks cloud servers, so this ranks
what we can measure for every player from espn_player_games:

  load_7d      minutes in the last 7 days (and games played in them)
  load_ratio   last-3-games minutes vs the player's season average
  form         last-5 vs season, per 36 minutes: points+assists+rebounds,
               true shooting, on-court net rating (each as a z-like ratio)
  fitness      the form score minus a penalty for heavy recent load

  python3 nba_pipeline/scripts/fitness_rank.py [--db PATH] [--asof YYYY-MM-DD] [--min-mpg 20] [--out CSV]

Only games before --asof count, so it can be backtested the same way as the model."""
import argparse
import csv
import datetime as dt
import math
import os
import sqlite3
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DB = os.path.join(HERE, "..", "db", "nba_sim.db")


def per36(rows):
    m = sum(r["min"] for r in rows)
    if m <= 0:
        return None
    pra = sum(r["pts"] + r["ast"] + r["reb"] for r in rows) / m * 36
    tsa = sum(r["fga"] + 0.44 * r["fta"] for r in rows)
    ts = sum(r["pts"] for r in rows) / (2 * tsa) if tsa > 0 else None
    poss = sum(r["poss"] for r in rows)
    net = 100 * sum(r["on_net"] for r in rows) / poss if poss > 0 else None
    return {"pra36": pra, "ts": ts, "net": net, "min": m}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=DEFAULT_DB)
    ap.add_argument("--season", default="2026-27")
    ap.add_argument("--asof", default=dt.date.today().isoformat())
    ap.add_argument("--min-mpg", type=float, default=20.0)
    ap.add_argument("--out")
    a = ap.parse_args()

    c = sqlite3.connect(a.db)
    names = dict(c.execute("SELECT player_id, full_name FROM players"))
    abbr = dict(c.execute("SELECT team_id, abbreviation FROM teams"))
    games = {}
    for (pid, tid, d, sec, pts, ast, reb, fga, fta, onp, onop, offp, defp) in c.execute(
            """SELECT player_id, team_id, game_date, sec, pts, ast, reb, fga, fta, on_pts, on_opp_pts,
                      off_poss, def_poss
               FROM espn_player_games WHERE season_id=? AND counts_regular=1 AND dnp=0 AND sec>0
                 AND game_date < ? ORDER BY game_date""", (a.season, a.asof)):
        games.setdefault(pid, []).append({
            "team": tid, "date": d, "min": sec / 60.0, "pts": pts or 0, "ast": ast or 0, "reb": reb or 0,
            "fga": fga or 0, "fta": fta or 0, "on_net": (onp or 0) - (onop or 0),
            "poss": ((offp or 0) + (defp or 0)) / 2.0})

    asof = dt.date.fromisoformat(a.asof)
    week_ago = (asof - dt.timedelta(days=7)).isoformat()
    out = []
    for pid, g in games.items():
        if len(g) < 6:
            continue
        mpg = sum(r["min"] for r in g) / len(g)
        if mpg < a.min_mpg:
            continue
        season, last5 = per36(g), per36(g[-5:])
        if not season or not last5:
            continue
        wk = [r for r in g if r["date"] >= week_ago]
        if not wk:
            continue  # hasn't played in a week: out or injured, not a form read
        load_7d = sum(r["min"] for r in wk)
        load_ratio = (sum(r["min"] for r in g[-3:]) / 3) / mpg if mpg else 1.0
        f_pra = last5["pra36"] / season["pra36"] - 1 if season["pra36"] else 0.0
        f_ts = (last5["ts"] - season["ts"]) * 10 if last5["ts"] is not None and season["ts"] else 0.0
        f_net = (last5["net"] - season["net"]) / 20 if last5["net"] is not None and season["net"] is not None else 0.0
        form = 100 * (0.45 * f_pra + 0.35 * f_ts + 0.20 * f_net)
        # heavy load: 7-day minutes above 4 x 36, or last 3 games well above his norm
        load_pen = max(0.0, (load_7d - 144) / 10) + max(0.0, (load_ratio - 1.15) * 20)
        fitness = form - load_pen
        out.append({
            "player": names.get(pid, pid), "team": abbr.get(g[-1]["team"], ""), "gp": len(g),
            "mpg": round(mpg, 1), "games_7d": len(wk), "min_7d": round(load_7d),
            "last3_vs_avg": f"{load_ratio:.2f}", "pra36_last5_vs_season": f"{f_pra:+.0%}",
            "ts_last5": f"{last5['ts']:.3f}" if last5["ts"] is not None else "",
            "ts_season": f"{season['ts']:.3f}" if season["ts"] else "",
            "net_last5": round(last5["net"], 1) if last5["net"] is not None else "",
            "net_season": round(season["net"], 1) if season["net"] is not None else "",
            "form": round(form, 1), "load_penalty": round(load_pen, 1), "fitness": round(fitness, 1)})
    out.sort(key=lambda r: -r["fitness"])
    for i, r in enumerate(out, 1):
        r["rank"] = i
    if a.out:
        with open(a.out, "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["rank"] + [k for k in out[0] if k != "rank"])
            w.writeheader()
            w.writerows(out)
    print(f"{len(out)} players (>= {a.min_mpg} mpg, >= 6 games) as of {a.asof}")
    cols = ["rank", "player", "team", "mpg", "min_7d", "last3_vs_avg", "pra36_last5_vs_season", "ts_last5", "ts_season",
            "net_last5", "net_season", "fitness"]
    for label, rows in (("TOP 15", out[:15]), ("BOTTOM 15", out[-15:])):
        print(f"\n{label}")
        for r in rows:
            print("  " + " | ".join(str(r[k]) for k in cols))
    return 0


if __name__ == "__main__":
    sys.exit(main())
