"""Export the FireSeason app's numbers to static JSON for the website.

Runs the data/function part of app.py (everything before the sidebar) once per
dataset with a stand-in for streamlit, then evaluates the same functions for
each preset region and writes the results.

usage: python export_fireseason.py REPO_DIR OUT_DIR
"""
import ast
import json
import os
import sys
import types

import numpy as np
import pandas as pd

REPO, OUT = map(os.path.abspath, sys.argv[1:3])


class _State(dict):
    def __getattr__(self, k):
        return self[k]


def fake_streamlit(choice):
    st = types.ModuleType("streamlit")

    def cache_data(fn=None, **_):
        return fn if fn is not None else (lambda f: f)

    st.cache_data = cache_data
    st.set_page_config = lambda **_: None
    st.session_state = _State(region_choice=choice)
    return st


def load_app(choice):
    sys.modules["streamlit"] = fake_streamlit(choice)
    sys.modules["streamlit_folium"] = types.SimpleNamespace(st_folium=None)
    src = open(os.path.join(REPO, "app.py")).read()
    tree = ast.parse(src)
    stop = next(n.lineno for n in tree.body
                if isinstance(n, ast.Expr) and "sidebar" in ast.unparse(n))
    body = [n for n in tree.body if n.lineno < stop]
    ns = {"__name__": "fireseason_export"}
    cwd = os.getcwd()
    os.chdir(REPO)
    try:
        exec(compile(ast.Module(body=body, type_ignores=[]), "app.py", "exec"), ns)
    finally:
        os.chdir(cwd)
    return ns


def r(x, n=1):
    return None if x is None or not np.isfinite(x) else round(float(x), n)


def cells_out(cells):
    """Only the squares the map draws: judged, reliable and not 'about normal'."""
    if cells is None:
        return [], None
    known = cells[cells["cls"].notna() & ~cells["lowq"]]
    show = known[known["cls"] != 0]
    if "v" in show:
        rows = [[int(a), int(b), int(c), round(float(v)), round(float(n))] for a, b, c, v, n in
                show[["lat_i", "lon_i", "cls", "v", "normal"]].itertuples(index=False)]
    else:
        rows = [[int(a), int(b), int(c), t] for a, b, c, t in
                show[["lat_i", "lon_i", "cls", "tip"]].itertuples(index=False)]
    stats = dict(known=int(len(known)), skip=int(cells["cls"].isna().sum()),
                 lowq=int((cells["cls"].notna() & cells["lowq"]).sum()),
                 hi=r((known["cls"] > 0).mean(), 4) if len(known) else None,
                 lo=r((known["cls"] < 0).mean(), 4) if len(known) else None)
    return rows, stats


def export_region(name):
    A = load_app(name)
    os.chdir(REPO)
    box, prefer = A["REGIONS"][name], name
    cal, val = A["cal"], A["val"]
    s, _ = A["box_series"](box, prefer)
    h = A["headline_numbers"](s)
    base = A["season_facts"](s)
    anom, _ = A["anomalies"](s, "harmonized")
    mtd = A["month_to_date"](box, prefer)
    shift = A["area_shift"](s)
    note = A["small_fire_note"](box, base["peak"]) if base else ""
    rel = A["reliability_line"](box, [name])
    qual = A["area_quality"](box, [name])
    day = pd.Timestamp(cal["last_data_day"])
    A["day"] = day
    prelim = int(cal["fit_end"][:4]) + 1
    A["PRELIM_TAG"] = f"{prelim}: preliminary"

    seasons, profiles, season_cells = {}, {}, {}
    vbox = A["view_box"](box, prefer)
    fine_m = A["fine_table"](prefer, vbox, "monthly")
    for y in (base["seasons"] if base else []):
        f = A["season_facts"](s, y)
        if not f or not f["last"]:
            continue
        L = f["last"]
        t = fine_m[fine_m["cm"].isin(f["peak"])].copy()
        t["season"] = np.where(f["wraps"] & (t["cm"] < f["peak"][0]), t["year"] - 1, t["year"])
        maps = {}
        for col in ("harm", "naive"):
            wide = t.pivot_table(index=["lat_i", "lon_i"], columns="season", values=col, aggfunc="sum",
                                 fill_value=0.0).reindex(columns=f["seasons"], fill_value=0.0)
            cells = A["flag_low_quality"](A["classify_vs_normal"](wide, L["year"], L["label"]), [name])
            maps[col] = cells_out(cells)
        seasons[str(y)] = dict(
            label=L["label"], value=r(L["value"], 0), normal=r(L["normal"], 0), rank=L["rank"], n=L["n"],
            hist=L["hist"], is_latest=bool(L["is_latest"]), caveat=bool(L["caveat"]),
            vs=A["vs_normal"](L["value"], L["normal"]),
            stats=maps["harm"][1], raw_hi=maps["naive"][1]["hi"] if maps["naive"][1] else None)
        season_cells[str(y)] = maps["harm"][0]
        profiles[str(y)] = A["fire_profile_html"](name, f, s, mtd, shift, note, rel + ". " + qual, h)

    # this month so far, per square
    rng_days = f"1–{day.day} {A['MONTHS'][day.month - 1]}"
    mt = A["fine_table"](prefer, vbox, "mtd")
    mtd_map = {}
    for col in ("harm", "naive"):
        wide = mt.pivot_table(index=["lat_i", "lon_i"], columns="year", values=col, aggfunc="sum", fill_value=0.0)
        wide = wide.reindex(columns=range(int(cal["first_month"][:4]) + 1, day.year + 1), fill_value=0.0)
        cells = A["flag_low_quality"](A["classify_vs_normal"](wide, day.year, f"{rng_days} {day.year}"), [name])
        mtd_map[col] = cells_out(cells)
    shift_map = {}
    for col in ("harm", "naive"):
        cells = A["flag_low_quality"](A["season_shift"](prefer, vbox, col), [name])
        shift_map[col] = cells_out(cells)

    cur, hist = float(mtd.iloc[-1]), mtd.iloc[:-1]
    lastfull = s.loc[cal["latest_full_month"]]
    hist_full = s[(s["cm"] == lastfull["cm"]) & (s.index < cal["latest_full_month"])]["harmonized"]
    extent = A["squares_extent"](A["flag_low_quality"](A["season_shift"](prefer, vbox, "harm"), [name]), box)

    geo = os.path.join(REPO, "data", "geo", f"{name.lower()}.geojson")
    out = dict(
        name=name, box=list(box), extent=[float(x) for x in extent], fine=A["FINE"],
        calendar=cal, prelim_year=prelim,
        months=list(s.index),
        modis=[r(x) for x in s["modis"]], viirs=[r(x) for x in s["viirs"]],
        harmonized=[r(x) for x in s["harmonized"]], naive=[r(x) for x in s["naive"]],
        partial=[bool(x) for x in s["is_partial"]], anomaly=[bool(x) for x in anom],
        events=A["EVENTS"].get(name, []),
        facts=None if not base else dict(
            peak=base["peak"], share=r(base["share"], 4), span=base["span"], span_long=base["span_long"],
            busiest=base["busiest"], month_share={str(k): r(v, 4) for k, v in base["month_share"].items()},
            seasons=base["seasons"]),
        seasons=seasons,
        small_fire_note=note.strip(), reliability=rel, quality=qual, shift=shift,
        headline=dict(pre=h["pre"], post=h["post"], inflation=r(h["inflation"], 2),
                      viirs_x=r(h["median"]["viirs_post_x"], 2), harm_x=r(h["median"]["harm_post_x"], 2),
                      modis_x=r(h["median"]["modis_post_x"], 2)),
        now=dict(mtd=r(cur, 0), mtd_normal=r(float(hist.median()), 0), mtd_from=hist.index[0][:4],
                 mtd_to=hist.index[-1][:4], last_month=cal["latest_full_month"],
                 last_value=r(float(lastfull["harmonized"]), 0), last_normal=r(float(hist_full.median()), 0)),
        maps=dict(mtd=dict(cells=mtd_map["harm"][0], stats=mtd_map["harm"][1],
                           raw_hi=mtd_map["naive"][1]["hi"] if mtd_map["naive"][1] else None),
                  shift=dict(cells=shift_map["harm"][0], stats=shift_map["harm"][1],
                             raw_hi=shift_map["naive"][1]["hi"] if shift_map["naive"][1] else None)),
        outline=json.load(open(geo)) if os.path.exists(geo) else None,
    )
    os.makedirs(OUT, exist_ok=True)
    slug = name.lower()
    with open(os.path.join(OUT, f"{slug}.json"), "w") as fh:
        json.dump(out, fh, separators=(",", ":"), ensure_ascii=False)
    with open(os.path.join(OUT, f"{slug}-seasonmaps.json"), "w") as fh:
        json.dump(season_cells, fh, separators=(",", ":"))
    with open(os.path.join(OUT, f"{slug}-profiles.json"), "w") as fh:
        json.dump(profiles, fh, separators=(",", ":"), ensure_ascii=False)
    print(name, len(s), "months,", len(seasons), "seasons")


if __name__ == "__main__":
    for region in ("Greece", "California", "Europe", "USA"):
        export_region(region)
