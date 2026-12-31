#!/usr/bin/env python3
"""Render the day's NBA picks as one slate card (scripts/templates/slate_card.html), 1080x1350.

Sent on Telegram with the single-pick notes (pick_alerts.py): every pick of the day with its
tip time, line, grade and stake, each row over its home arena's engraving. The owner's copy
tags each pick SENT / HELD / AWAITING; the members' copy lists only picks he sent.

  python3 scripts/render_slate_card.py [--date YYYY-MM-DD] [--out file.png]
"""

import argparse
import json
import os
import subprocess
import sys
import tempfile
import threading
import urllib.parse
import functools
import http.server
from datetime import datetime

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import picks_store  # noqa: E402
import render_pick_note as note  # noqa: E402


def _row(p, tag=None):
    """One pick's row, or None for anything that is not an NBA spread with a known team."""
    d = note.note_data(p)
    if not d:
        return None
    abbr = d["abbr"]
    away, _, home = (p.get("matchup") or "").partition(" @ ")
    away, home = p.get("away") or away, p.get("home") or home
    opp = away if abbr == home else home
    o, _ = note._team(opp)
    h, _ = note._team(home)
    venue = (h or {}).get("venue") or ""
    when = p.get("game_time") or picks_store.start_label(p) or d["tip"]
    return {
        "tip": str(when).replace(" ET", "").strip(), "abbr": abbr, "line": d["line"],
        "odds": str(p.get("odds") or "−110").replace("-", "−"), "logo": d["logo"],
        "tc": d["tc"], "tc2": d["tc2"], "nick": d["nick"],
        "vs": f"{'vs' if abbr == home else 'at'} {(o or {}).get('name', opp)}", "venue": venue,
        "tier": d["tier"], "stake": d["stake"], **({"art": d["art"]} if d.get("art") else {}),
        **({"tag": tag} if tag else {}),
    }


def slate_data(picks, date, tags=None, kicker="Tonight's card"):
    """The template's fields for a day's picks; tags maps pick id -> SENT / HELD / AWAITING."""
    def start(p):
        t = picks_store.start_time(p)
        return (t.isoformat() if t else "9", p.get("matchup") or "")
    rows, units, c10 = [], 0.0, 0
    for p in sorted(picks, key=start):
        r = _row(p, (tags or {}).get(p["id"]))
        if not r:
            continue
        rows.append(r)
        if (tags or {}).get(p["id"]) != "HELD":
            units += note.stake_units(p)[0]
        c10 += r["tier"] == 10
    day = datetime.strptime(date, "%Y-%m-%d").strftime("%a · %b %-d").upper()
    return {"day": day, "kicker": kicker, "n": len(rows), "units": f"{units:g}U",
            "top": f"{c10} × C10" if c10 else "", "picks": rows}


def render(picks, date, out_path, tags=None, kicker="Tonight's card"):
    """Write the slate PNG to out_path. Returns the path, or None (no Chrome, no rows, render failed)."""
    data = slate_data(picks, date, tags, kicker)
    chrome = note._chrome()
    if not data["picks"] or not chrome:
        return None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(note._Quiet, directory=REPO))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = (f"http://127.0.0.1:{srv.server_address[1]}/scripts/templates/slate_card.html#"
           + urllib.parse.quote(json.dumps(data, ensure_ascii=False)))
    try:
        with tempfile.TemporaryDirectory() as prof:
            subprocess.run([chrome, "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
                            f"--user-data-dir={prof}", "--window-size=1080,1500", "--virtual-time-budget=9000",
                            "--force-device-scale-factor=1", f"--screenshot={out_path}", url],
                           check=True, timeout=90, capture_output=True)
    except (subprocess.SubprocessError, OSError) as e:
        print(f"  WARN slate card render failed: {type(e).__name__}")
        return None
    finally:
        srv.shutdown()
    if not os.path.exists(out_path) or os.path.getsize(out_path) < 20000:
        return None
    from PIL import Image
    Image.open(out_path).crop((0, 0, 1080, 1350)).save(out_path)
    return out_path


def main():
    from zoneinfo import ZoneInfo
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=datetime.now(ZoneInfo("America/New_York")).strftime("%Y-%m-%d"))
    ap.add_argument("--out")
    a = ap.parse_args()
    picks = [p for p in picks_store.load_picks(os.path.join(REPO, "picks", "nba.json"))
             if p.get("date") == a.date and int(p.get("conf") or 0) >= 6 and not picks_store.is_raw_sealed(p)]
    print(render(picks, a.date, a.out or os.path.join(tempfile.gettempdir(), f"slate-{a.date}.png")) or "not rendered")


if __name__ == "__main__":
    main()
