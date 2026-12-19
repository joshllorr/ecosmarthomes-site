#!/usr/bin/env python3
"""
scripts/build-seai-benchmarks.py
Zero-dependency streaming aggregator for the official SEAI National BER Research Tool export
(BERPublicsearch.txt, ~1.48M rows). Produces compact static benchmarks for EcoSmartHomes.ie:
  - data/seai-benchmarks.json (+ site/data/seai-benchmarks.json)
  - js/seai-benchmarks.js (+ site/js/seai-benchmarks.js)
  - Idempotent HTML benchmark injection in locations/index.html and all 32 town pages (+ site/)

Usage:
  python scripts/build-seai-benchmarks.py
  python scripts/build-seai-benchmarks.py --input "path/to/BERPublicsearch.txt"
  python scripts/build-seai-benchmarks.py --no-locations
"""

from __future__ import annotations

import argparse
import collections
import datetime
import html
import json
import os
import re
from pathlib import Path
from typing import Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_INPUT = Path(
    os.environ.get(
        "SEAI_BER_FILE",
        r"C:\Users\user1\OneDrive\Documents\Ber Course\BERPublicSearch\BERPublicsearch.txt",
    )
)

CANONICAL_COUNTIES = [
    "Carlow", "Cavan", "Clare", "Cork", "Donegal", "Dublin", "Galway", "Kerry",
    "Kildare", "Kilkenny", "Laois", "Leitrim", "Limerick", "Longford", "Louth",
    "Mayo", "Meath", "Monaghan", "Offaly", "Roscommon", "Sligo", "Tipperary",
    "Waterford", "Westmeath", "Wexford", "Wicklow",
]

DUBLIN_DISTRICT_MAP = {
    f"Dublin {i}": f"D{i:02d}" for i in range(1, 25) if i not in (19, 21, 23)
}
DUBLIN_DISTRICT_MAP["Dublin 6W"] = "D6W"

CITY_DISTRICTS = {"Cork City", "Galway City", "Limerick City", "Waterford City"}

MONTH_MAP = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}

DATE_RE = re.compile(r"([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})")

EXCLUDED_WALLS = {"", "unknown", "other", "n/a", "none"}

ARCHETYPE_LABELS = {
    "bungalow": "1970s Bungalow",
    "semi": "1990s Cavity Semi-D",
    "timber": "2000s Timber-Frame",
    "terrace": "Pre-1960 Solid Terrace",
}


def ber_grade_from_kwh(kwh: float) -> str:
    if kwh <= 25:
        return "A1"
    if kwh <= 50:
        return "A2"
    if kwh <= 75:
        return "A3"
    if kwh <= 100:
        return "B1"
    if kwh <= 125:
        return "B2"
    if kwh <= 150:
        return "B3"
    if kwh <= 175:
        return "C1"
    if kwh <= 200:
        return "C2"
    if kwh <= 225:
        return "C3"
    if kwh <= 260:
        return "D1"
    if kwh <= 300:
        return "D2"
    if kwh <= 340:
        return "E1"
    if kwh <= 380:
        return "E2"
    if kwh <= 450:
        return "F"
    return "G"


def is_grade_d_to_g(grade: str) -> bool:
    if not grade:
        return False
    return grade[0] in ("D", "E", "F", "G")


def is_grade_a_or_b(grade: str) -> bool:
    if not grade:
        return False
    return grade[0] in ("A", "B")


def normalize_county(raw_county: str) -> Tuple[Optional[str], Optional[str]]:
    """Return (canonical_county, optional_district_key)."""
    c = raw_county.strip()
    if not c:
        return None, None
    if c.startswith("Co. "):
        name = c[4:].strip()
        if name in CANONICAL_COUNTIES:
            return name, None
        return None, None
    if c in DUBLIN_DISTRICT_MAP:
        return "Dublin", DUBLIN_DISTRICT_MAP[c]
    if c.startswith("Dublin "):
        return "Dublin", None
    if c in CITY_DISTRICTS:
        city_county = c.replace(" City", "").strip()
        return city_county, c
    return None, None


def fuel_bucket(raw_fuel: str) -> str:
    f = raw_fuel.strip().lower()
    if not f:
        return "other"
    if "oil" in f:
        return "oil"
    if "gas" in f or "lpg" in f:
        return "gas"
    if "electric" in f:
        return "elec"
    return "other"


def clean_fuel_label(raw_fuel: str) -> str:
    f = raw_fuel.strip()
    if not f:
        return ""
    low = f.lower()
    if "wood pellets" in low:
        return "Wood Pellets"
    if "bulk lpg" in low:
        return "Bulk LPG"
    if "bottled lpg" in low:
        return "Bottled LPG"
    if "heating oil" in low:
        return "Heating Oil"
    if "mains gas" in low:
        return "Mains Gas"
    if "electricity" in low:
        return "Electricity"
    if "solid multi-fuel" in low:
        return "Solid Multi-Fuel"
    return f


def parse_float(s: str) -> Optional[float]:
    s = s.strip()
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def parse_int(s: str) -> Optional[int]:
    s = s.strip()
    if not s:
        return None
    try:
        return int(float(s))
    except ValueError:
        return None


def parse_date(s: str) -> Optional[datetime.date]:
    m = DATE_RE.search(s)
    if not m:
        return None
    mon = MONTH_MAP.get(m.group(1).lower())
    if not mon:
        return None
    try:
        return datetime.date(int(m.group(3)), mon, int(m.group(2)))
    except ValueError:
        return None


def hist_median(hist: Dict[int, int], scale: float = 1.0) -> Optional[float]:
    total = sum(hist.values())
    if total == 0:
        return None
    target = (total - 1) // 2
    acc = 0
    for k in sorted(hist.keys()):
        acc += hist[k]
        if acc > target:
            return k / scale
    return None


class ArchetypeAgg:
    __slots__ = (
        "n", "ber_hist", "area_hist", "year_hist", "hli_hist", "hli_pass", "hli_n",
        "uwall_hist", "uroof_hist", "uwin_hist", "fuels", "walls", "d_to_g",
    )

    def __init__(self) -> None:
        self.n = 0
        self.ber_hist: Dict[int, int] = collections.Counter()
        self.area_hist: Dict[int, int] = collections.Counter()
        self.year_hist: Dict[int, int] = collections.Counter()
        self.hli_hist: Dict[int, int] = collections.Counter()
        self.hli_pass = 0
        self.hli_n = 0
        self.uwall_hist: Dict[int, int] = collections.Counter()
        self.uroof_hist: Dict[int, int] = collections.Counter()
        self.uwin_hist: Dict[int, int] = collections.Counter()
        self.fuels: Dict[str, int] = collections.Counter()
        self.walls: Dict[str, int] = collections.Counter()
        self.d_to_g = 0

    def add(
        self,
        ber_kwh: Optional[float],
        area: Optional[float],
        year: Optional[int],
        hli: Optional[float],
        uwall: Optional[float],
        uroof: Optional[float],
        uwin: Optional[float],
        fuel_lbl: str,
        wall_desc: str,
        grade: str,
    ) -> None:
        self.n += 1
        if ber_kwh is not None and 0 <= ber_kwh <= 1200:
            self.ber_hist[min(1000, int(round(ber_kwh)))] += 1
        if area is not None and 15 <= area <= 600:
            self.area_hist[int(round(area))] += 1
        if year is not None and 1700 <= year <= 2026:
            self.year_hist[year] += 1
        if hli is not None and 0.1 <= hli <= 10.0:
            self.hli_hist[int(round(hli * 20))] += 1
            self.hli_n += 1
            if hli <= 2.0:
                self.hli_pass += 1
        if uwall is not None and 0.05 <= uwall <= 6.0:
            self.uwall_hist[int(round(uwall * 20))] += 1
        if uroof is not None and 0.05 <= uroof <= 6.0:
            self.uroof_hist[int(round(uroof * 20))] += 1
        if uwin is not None and 0.05 <= uwin <= 6.0:
            self.uwin_hist[int(round(uwin * 20))] += 1
        if fuel_lbl:
            self.fuels[fuel_lbl] += 1
        if wall_desc and wall_desc.lower() not in EXCLUDED_WALLS:
            self.walls[wall_desc] += 1
        if is_grade_d_to_g(grade):
            self.d_to_g += 1

    def to_dict(self) -> Optional[dict]:
        if self.n == 0:
            return None
        med_kwh = hist_median(self.ber_hist, 1.0)
        med_kwh_int = int(round(med_kwh)) if med_kwh is not None else 0
        med_area = hist_median(self.area_hist, 1.0)
        med_year = hist_median(self.year_hist, 1.0)
        med_hli = hist_median(self.hli_hist, 20.0)
        med_uwall = hist_median(self.uwall_hist, 20.0)
        med_uroof = hist_median(self.uroof_hist, 20.0)
        med_uwin = hist_median(self.uwin_hist, 20.0)
        top_fuel = self.fuels.most_common(1)[0][0] if self.fuels else "Heating Oil"
        top_wall = self.walls.most_common(1)[0][0] if self.walls else "300mm Cavity"
        return {
            "n": self.n,
            "medianBerKwh": med_kwh_int,
            "medianBerGrade": ber_grade_from_kwh(med_kwh_int),
            "medianFloorArea": int(round(med_area)) if med_area is not None else 120,
            "medianYear": int(round(med_year)) if med_year is not None else None,
            "medianHli": round(med_hli, 2) if med_hli is not None else None,
            "pctHliPass": round(100.0 * self.hli_pass / self.hli_n, 1) if self.hli_n > 0 else None,
            "pctDtoG": round(100.0 * self.d_to_g / self.n, 1),
            "medianUWall": round(med_uwall, 2) if med_uwall is not None else None,
            "medianURoof": round(med_uroof, 2) if med_uroof is not None else None,
            "medianUWindow": round(med_uwin, 2) if med_uwin is not None else None,
            "topFuel": top_fuel,
            "topWall": top_wall,
        }


class AreaAgg:
    def __init__(self) -> None:
        self.n = 0
        self.existing_n = 0
        self.ber_hist: Dict[int, int] = collections.Counter()
        self.area_hist: Dict[int, int] = collections.Counter()
        self.hli_hist: Dict[int, int] = collections.Counter()
        self.hli_n = 0
        self.hli_pass = 0
        self.d_to_g = 0
        self.a_or_b = 0
        self.fuel_buckets: Dict[str, int] = collections.Counter()
        self.fuel_labels: Dict[str, int] = collections.Counter()
        self.walls: Dict[str, int] = collections.Counter()
        self.pv_n = 0
        self.batt_n = 0
        self.pv_out_hist: Dict[int, int] = collections.Counter()
        self.pv_kwp_hist: Dict[int, int] = collections.Counter()
        self.pv_panels_hist: Dict[int, int] = collections.Counter()
        self.pv_yield_hist: Dict[int, int] = collections.Counter()
        self.archetypes: Dict[str, ArchetypeAgg] = {k: ArchetypeAgg() for k in ARCHETYPE_LABELS}
        self.timber_fallback = ArchetypeAgg()

    def add_row(
        self,
        is_existing: bool,
        grade: str,
        ber_kwh: Optional[float],
        area: Optional[float],
        year: Optional[int],
        hli: Optional[float],
        uwall: Optional[float],
        uroof: Optional[float],
        uwin: Optional[float],
        fuel_bkt: str,
        fuel_lbl: str,
        wall_desc: str,
        dtype: str,
        storeys: Optional[int],
        pv_kwh: Optional[float],
        has_batt: bool,
        total_kwp: float,
        total_panels: int,
    ) -> None:
        self.n += 1
        if is_existing:
            self.existing_n += 1
        if ber_kwh is not None and 0 <= ber_kwh <= 1200:
            self.ber_hist[min(1000, int(round(ber_kwh)))] += 1
        if area is not None and 15 <= area <= 600:
            self.area_hist[int(round(area))] += 1
        if hli is not None and 0.1 <= hli <= 10.0:
            self.hli_hist[int(round(hli * 20))] += 1
            self.hli_n += 1
            if hli <= 2.0:
                self.hli_pass += 1
        if is_grade_d_to_g(grade):
            self.d_to_g += 1
        if is_grade_a_or_b(grade):
            self.a_or_b += 1
        self.fuel_buckets[fuel_bkt] += 1
        if fuel_lbl:
            self.fuel_labels[fuel_lbl] += 1
        if wall_desc and wall_desc.lower() not in EXCLUDED_WALLS:
            self.walls[wall_desc] += 1

        if pv_kwh is not None and pv_kwh > 0:
            self.pv_n += 1
            if has_batt:
                self.batt_n += 1
            if 100 <= pv_kwh <= 25000:
                self.pv_out_hist[int(round(pv_kwh / 50.0) * 50)] += 1
            if 0.4 <= total_kwp <= 25.0:
                self.pv_kwp_hist[int(round(total_kwp * 10))] += 1
                yld = pv_kwh / total_kwp
                if 400 <= yld <= 1500:
                    self.pv_yield_hist[int(round(yld / 10.0) * 10)] += 1
            if 1 <= total_panels <= 60:
                self.pv_panels_hist[total_panels] += 1

        if is_existing and year is not None:
            if storeys == 1 and dtype in ("Detached house", "House") and 1950 <= year <= 1989:
                self.archetypes["bungalow"].add(ber_kwh, area, year, hli, uwall, uroof, uwin, fuel_lbl, wall_desc, grade)
            elif dtype == "Semi-detached house" and 1980 <= year <= 2002:
                self.archetypes["semi"].add(ber_kwh, area, year, hli, uwall, uroof, uwin, fuel_lbl, wall_desc, grade)
            elif dtype in ("Mid-terrace house", "End of terrace house") and 1750 <= year <= 1969:
                self.archetypes["terrace"].add(ber_kwh, area, year, hli, uwall, uroof, uwin, fuel_lbl, wall_desc, grade)

            if 2000 <= year <= 2014:
                if wall_desc.lower() == "timber frame":
                    self.archetypes["timber"].add(ber_kwh, area, year, hli, uwall, uroof, uwin, fuel_lbl, wall_desc, grade)
                elif dtype in ("Semi-detached house", "Detached house"):
                    self.timber_fallback.add(ber_kwh, area, year, hli, uwall, uroof, uwin, fuel_lbl, wall_desc, grade)

    def to_summary(self, include_archetypes: bool = True) -> dict:
        med_kwh = hist_median(self.ber_hist, 1.0)
        med_kwh_int = int(round(med_kwh)) if med_kwh is not None else 0
        med_area = hist_median(self.area_hist, 1.0)
        med_hli = hist_median(self.hli_hist, 20.0)
        med_pv_out = hist_median(self.pv_out_hist, 1.0)
        med_pv_kwp = hist_median(self.pv_kwp_hist, 10.0)
        med_pv_panels = hist_median(self.pv_panels_hist, 1.0)
        med_pv_yield = hist_median(self.pv_yield_hist, 1.0)

        denom = self.n or 1
        out = {
            "n": self.n,
            "medianBerKwh": med_kwh_int,
            "medianBerGrade": ber_grade_from_kwh(med_kwh_int),
            "medianFloorArea": int(round(med_area)) if med_area is not None else None,
            "pctDtoG": round(100.0 * self.d_to_g / denom, 1),
            "pctAorB": round(100.0 * self.a_or_b / denom, 1),
            "medianHli": round(med_hli, 2) if med_hli is not None else None,
            "pctHliPass": round(100.0 * self.hli_pass / self.hli_n, 1) if self.hli_n > 0 else None,
            "oilPct": round(100.0 * self.fuel_buckets["oil"] / denom, 1),
            "gasPct": round(100.0 * self.fuel_buckets["gas"] / denom, 1),
            "elecPct": round(100.0 * self.fuel_buckets["elec"] / denom, 1),
            "topFuel": self.fuel_labels.most_common(1)[0][0] if self.fuel_labels else "Heating Oil",
            "topWall": self.walls.most_common(1)[0][0] if self.walls else "300mm Cavity",
            "solarPvCount": self.pv_n,
            "solarPvPct": round(100.0 * self.pv_n / denom, 1),
            "batteryPctOfPv": round(100.0 * self.batt_n / self.pv_n, 1) if self.pv_n > 0 else 0.0,
            "solarMedianOutputKwh": int(round(med_pv_out)) if med_pv_out is not None else None,
            "solarMedianKwp": round(med_pv_kwp, 1) if med_pv_kwp is not None else None,
            "solarMedianPanels": int(round(med_pv_panels)) if med_pv_panels is not None else None,
            "solarMedianYieldPerKwp": int(round(med_pv_yield)) if med_pv_yield is not None else None,
        }

        if include_archetypes:
            arch_out = {}
            for k in ARCHETYPE_LABELS:
                agg = self.archetypes[k]
                if k == "timber" and agg.n < 25 and self.timber_fallback.n >= 25:
                    d = self.timber_fallback.to_dict()
                    if d:
                        d["note"] = "2000s Semi/Detached baseline"
                        arch_out[k] = d
                else:
                    d = agg.to_dict()
                    if d and d["n"] >= 15:
                        arch_out[k] = d
            out["archetypes"] = arch_out

        return out


def format_month_year(iso_date: str) -> str:
    try:
        dt = datetime.date.fromisoformat(iso_date)
        return dt.strftime("%b %Y")
    except ValueError:
        return iso_date


def inject_between_markers(content: str, marker_name: str, new_block: str, fallback_anchor: Optional[str] = None) -> Tuple[str, bool]:
    start_tag = f"<!-- {marker_name}-START -->"
    end_tag = f"<!-- {marker_name}-END -->"
    nl = "\r\n" if "\r\n" in content else "\n"
    wrapped = f"{start_tag}{nl}{new_block}{nl}{end_tag}"

    pattern = re.compile(re.escape(start_tag) + r"[\s\S]*?" + re.escape(end_tag))
    if pattern.search(content):
        return pattern.sub(lambda _: wrapped, content, count=1), True

    if fallback_anchor and fallback_anchor in content:
        return content.replace(fallback_anchor, wrapped + nl + nl + fallback_anchor, 1), True

    return content, False


def build_locations_index_dashboard(data: dict) -> str:
    nat = data["national"]
    month_yr = format_month_year(data["meta"]["latestAssessmentDate"])
    rows_html = []
    for county in sorted(data["counties"].keys()):
        c = data["counties"][county]
        hli_str = f"{c['pctHliPass']:.0f}%" if c["pctHliPass"] is not None else "—"
        hli_color = "#047857" if (c["pctHliPass"] or 0) >= 40 else "#b45309"
        rows_html.append(
            f'<tr style="border-bottom:1px solid #e2e8f0;">'
            f'<td style="padding:9px 10px;font-weight:700;color:#003f2d;">Co. {html.escape(county)}</td>'
            f'<td style="padding:9px 10px;text-align:right;font-variant-numeric:tabular-nums;">{c["n"]:,}</td>'
            f'<td style="padding:9px 10px;text-align:center;"><span style="background:#ecfdf5;color:#065f46;font-weight:800;padding:2px 8px;border-radius:6px;font-family:monospace;">{c["medianBerGrade"]}</span> <span style="font-size:0.75rem;color:#64748b;">({c["medianBerKwh"]})</span></td>'
            f'<td style="padding:9px 10px;text-align:right;color:#b45309;font-weight:700;">{c["pctDtoG"]:.0f}%</td>'
            f'<td style="padding:9px 10px;text-align:right;color:{hli_color};font-weight:700;">{hli_str}</td>'
            f'<td style="padding:9px 10px;color:#334155;">{html.escape(c["topFuel"])}</td>'
            f'<td style="padding:9px 10px;text-align:right;font-variant-numeric:tabular-nums;">{c["solarPvCount"]:,}</td>'
            f'</tr>'
        )

    return f"""<section id="seai-national-benchmarks" aria-label="SEAI National BER Register Benchmarks" style="background:#ffffff;border:1.5px solid #10b981;border-radius:14px;padding:24px;margin-bottom:32px;box-shadow:0 6px 20px rgba(0,63,45,0.08);">
  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px;">
    <div>
      <span style="display:inline-block;background:#ecfdf5;color:#047857;border:1px solid #10b981;padding:3px 10px;border-radius:999px;font-size:0.72rem;font-weight:800;text-transform:uppercase;letter-spacing:0.04em;">Official SEAI National BER Register · Updated {html.escape(month_yr)}</span>
      <h2 style="margin:8px 0 0 0;font-size:1.45rem;color:#003f2d;font-weight:900;">Live Irish County BER &amp; Heat Pump Readiness Benchmarks</h2>
    </div>
    <a href="/#prop-audit-input" style="background:#003f2d;color:#34f5c5;font-weight:800;font-size:0.84rem;padding:10px 16px;border-radius:8px;text-decoration:none;white-space:nowrap;">⚡ Audit Your Eircode →</a>
  </div>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:20px;">
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;text-align:center;">
      <div style="font-size:1.55rem;font-weight:900;color:#003f2d;font-variant-numeric:tabular-nums;">{nat["n"]:,}</div>
      <div style="font-size:0.75rem;color:#475569;font-weight:700;text-transform:uppercase;">SEAI Assessed Homes</div>
    </div>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;text-align:center;">
      <div style="font-size:1.55rem;font-weight:900;color:#b45309;">{nat["medianBerGrade"]} <span style="font-size:0.85rem;color:#64748b;">({nat["medianBerKwh"]})</span></div>
      <div style="font-size:0.75rem;color:#475569;font-weight:700;text-transform:uppercase;">National Median BER</div>
    </div>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;text-align:center;">
      <div style="font-size:1.55rem;font-weight:900;color:#047857;">{nat["pctHliPass"]:.1f}%</div>
      <div style="font-size:0.75rem;color:#475569;font-weight:700;text-transform:uppercase;">Pass HLI ≤ 2.0 Test</div>
    </div>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;text-align:center;">
      <div style="font-size:1.55rem;font-weight:900;color:#0284c7;font-variant-numeric:tabular-nums;">{nat["solarPvCount"]:,}</div>
      <div style="font-size:0.75rem;color:#475569;font-weight:700;text-transform:uppercase;">Homes with Solar PV</div>
    </div>
  </div>
  <div style="overflow-x:auto;">
    <table style="width:100%;border-collapse:collapse;font-size:0.85rem;text-align:left;">
      <thead>
        <tr style="background:#003f2d;color:#ffffff;">
          <th style="padding:10px;">County</th>
          <th style="padding:10px;text-align:right;">BERs</th>
          <th style="padding:10px;text-align:center;">Median BER (kWh/m²/yr)</th>
          <th style="padding:10px;text-align:right;">D1–G %</th>
          <th style="padding:10px;text-align:right;">HLI ≤ 2.0</th>
          <th style="padding:10px;">Top Fuel</th>
          <th style="padding:10px;text-align:right;">Solar PV</th>
        </tr>
      </thead>
      <tbody>
        {"".join(rows_html)}
      </tbody>
    </table>
  </div>
  <p style="font-size:0.74rem;color:#64748b;margin:12px 0 0 0;">Source: SEAI National BER Research Tool (anonymised public dataset, assessments through {html.escape(data["meta"]["latestAssessmentDate"])}).</p>
</section>"""


def build_county_inline_strip(county_name: str, c: dict, month_yr: str) -> str:
    hli_txt = f"{c['pctHliPass']:.0f}%" if c["pctHliPass"] is not None else "—"
    pv_out = f"{c['solarMedianOutputKwh']:,} kWh/yr" if c["solarMedianOutputKwh"] else "—"
    return (
        f'<p style="margin:-8px 0 14px 0;font-size:0.82rem;color:#475569;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:7px 12px;">'
        f'<strong style="color:#065f46;">SEAI {html.escape(month_yr)} ({html.escape(county_name)}):</strong> '
        f'{c["n"]:,} assessed homes · Median BER <strong>{c["medianBerGrade"]}</strong> ({c["medianBerKwh"]} kWh/m²/yr) · '
        f'<strong>{c["pctDtoG"]:.0f}%</strong> rated D1–G · '
        f'<strong>{hli_txt}</strong> pass HLI ≤ 2.0 · '
        f'<strong>{c["solarPvCount"]:,}</strong> Solar PV homes (median {pv_out})'
        f'</p>'
    )


def build_town_county_card(county_name: str, c: dict, latest_date: str) -> str:
    month_yr = format_month_year(latest_date)
    hli_med = f"{c['medianHli']:.2f} W/K/m²" if c["medianHli"] is not None else "—"
    hli_pass = f"{c['pctHliPass']:.0f}%" if c["pctHliPass"] is not None else "—"
    pv_out = f"{c['solarMedianOutputKwh']:,} kWh/yr" if c["solarMedianOutputKwh"] else "—"
    return f"""<div style="background:#f0fdf4;border:1.5px solid #10b981;border-radius:12px;padding:22px;margin-bottom:35px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
          <div>
            <span style="display:inline-block;background:#003f2d;color:#34f5c5;padding:3px 10px;border-radius:999px;font-size:0.72rem;font-weight:800;text-transform:uppercase;letter-spacing:0.04em;">SEAI National BER Register · {html.escape(month_yr)}</span>
            <h3 style="color:#003f2d;font-size:1.25rem;margin:8px 0 0 0;font-weight:900;">Co. {html.escape(county_name)} Real Housing &amp; Heat Pump Benchmarks</h3>
          </div>
          <a href="/#prop-audit-input" style="background:#003f2d;color:#34f5c5;font-weight:800;font-size:0.82rem;padding:9px 14px;border-radius:8px;text-decoration:none;white-space:nowrap;">⚡ Audit Your Eircode →</a>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;margin-bottom:12px;">
          <div style="background:#ffffff;border:1px solid #bbf7d0;border-radius:8px;padding:10px 12px;">
            <div style="font-size:0.7rem;color:#475569;font-weight:700;text-transform:uppercase;">County BER Records</div>
            <div style="font-size:1.25rem;font-weight:900;color:#003f2d;font-variant-numeric:tabular-nums;">{c["n"]:,}</div>
          </div>
          <div style="background:#ffffff;border:1px solid #bbf7d0;border-radius:8px;padding:10px 12px;">
            <div style="font-size:0.7rem;color:#475569;font-weight:700;text-transform:uppercase;">Median BER</div>
            <div style="font-size:1.25rem;font-weight:900;color:#b45309;">{c["medianBerGrade"]} <span style="font-size:0.75rem;color:#64748b;">({c["medianBerKwh"]})</span></div>
          </div>
          <div style="background:#ffffff;border:1px solid #bbf7d0;border-radius:8px;padding:10px 12px;">
            <div style="font-size:0.7rem;color:#475569;font-weight:700;text-transform:uppercase;">Rated D1–G</div>
            <div style="font-size:1.25rem;font-weight:900;color:#b45309;">{c["pctDtoG"]:.0f}%</div>
          </div>
          <div style="background:#ffffff;border:1px solid #bbf7d0;border-radius:8px;padding:10px 12px;">
            <div style="font-size:0.7rem;color:#475569;font-weight:700;text-transform:uppercase;">HLI ≤ 2.0 Ready</div>
            <div style="font-size:1.25rem;font-weight:900;color:#047857;">{hli_pass} <span style="font-size:0.72rem;color:#64748b;">(med {hli_med})</span></div>
          </div>
        </div>
        <div style="font-size:0.84rem;color:#1e293b;line-height:1.55;">
          <strong>Top Fuel:</strong> {html.escape(c["topFuel"])} ({c["oilPct"]:.0f}% oil / {c["gasPct"]:.0f}% gas / {c["elecPct"]:.0f}% elec) &nbsp;·&nbsp;
          <strong>Dominant Wall:</strong> {html.escape(c["topWall"])} &nbsp;·&nbsp;
          <strong>Solar PV:</strong> {c["solarPvCount"]:,} homes ({c["solarPvPct"]:.1f}%, median {pv_out}, {c["batteryPctOfPv"]:.0f}% with battery).
        </div>
        <div style="font-size:0.72rem;color:#64748b;margin-top:8px;">Source: SEAI National BER Research Tool (anonymised county aggregates through {html.escape(latest_date)}).</div>
      </div>"""


def inject_locations(data: dict) -> None:
    month_yr = format_month_year(data["meta"]["latestAssessmentDate"])
    latest_date = data["meta"]["latestAssessmentDate"]
    loc_dir = ROOT / "locations"
    site_loc_dir = ROOT / "site" / "locations"

    # 1. locations/index.html
    idx_path = loc_dir / "index.html"
    if idx_path.exists():
        raw = idx_path.read_text(encoding="utf-8")
        dash = build_locations_index_dashboard(data)
        updated, ok = inject_between_markers(
            raw,
            "SEAI-BENCHMARK",
            dash,
            fallback_anchor='<div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 25px; margin-bottom: 25px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">',
        )
        # Inject inline county strips right under each county <h2> header
        for slug in ("limerick", "dublin", "cork", "galway", "kildare", "wicklow", "waterford", "kerry"):
            cname = slug.capitalize()
            cdata = data["counties"].get(cname)
            if not cdata:
                continue
            marker = f"SEAI-COUNTY-{slug.upper()}"
            strip = build_county_inline_strip(f"Co. {cname}", cdata, month_yr)
            start_tag = f"<!-- {marker}-START -->"
            end_tag = f"<!-- {marker}-END -->"
            nl = "\r\n" if "\r\n" in updated else "\n"
            wrapped = f"{start_tag}{nl}{strip}{nl}{end_tag}"
            pat = re.compile(re.escape(start_tag) + r"[\s\S]*?" + re.escape(end_tag))
            if pat.search(updated):
                updated = pat.sub(lambda _: wrapped, updated, count=1)
            else:
                h2_pat = re.compile(rf'(<h2[^>]*id="{slug}"[^>]*>[\s\S]*?</h2>)')
                updated = h2_pat.sub(lambda m: f"{m.group(1)}{nl}{wrapped}", updated, count=1)

        if updated != raw:
            idx_path.write_text(updated, encoding="utf-8", newline="")
            (site_loc_dir / "index.html").write_text(updated, encoding="utf-8", newline="")
        print(f"Updated locations/index.html (dashboard injected={ok})")

    # 2. All 32 town pages
    town_count = 0
    for county_dir in sorted(p for p in loc_dir.iterdir() if p.is_dir()):
        cname = county_dir.name.capitalize()
        cdata = data["counties"].get(cname)
        if not cdata:
            continue
        card = build_town_county_card(cname, cdata, latest_date)
        for html_file in sorted(county_dir.glob("*.html")):
            raw = html_file.read_text(encoding="utf-8")
            updated, ok = inject_between_markers(
                raw,
                "SEAI-BENCHMARK",
                card,
                fallback_anchor="<!-- Grant Rates Matrix -->",
            )
            if ok:
                town_count += 1
                if updated != raw:
                    html_file.write_text(updated, encoding="utf-8", newline="")
                    mirror_file = site_loc_dir / county_dir.name / html_file.name
                    mirror_file.parent.mkdir(parents=True, exist_ok=True)
                    mirror_file.write_text(updated, encoding="utf-8", newline="")
    print(f"Processed {town_count} town pages with SEAI county benchmark cards.")


def process_ber_file(input_path: Path) -> dict:
    if not input_path.exists():
        raise FileNotFoundError(f"SEAI BER file not found: {input_path}")

    national = AreaAgg()
    counties: Dict[str, AreaAgg] = {c: AreaAgg() for c in CANONICAL_COUNTIES}
    districts: Dict[str, AreaAgg] = {}
    latest_date: Optional[datetime.date] = None
    total_rows = 0

    with open(input_path, "r", encoding="utf-8", errors="replace") as f:
        header = f.readline().rstrip("\r\n").split("\t")
        idx = {name: i for i, name in enumerate(header)}

        def col(name: str) -> int:
            return idx.get(name, -1)

        i_county = col("CountyName")
        i_dtype = col("DwellingTypeDescr")
        i_year = col("Year_of_Construction")
        i_tor = col("TypeofRating")
        i_rating = col("EnergyRating")
        i_ber = col("BerRating")
        i_area = col("GroundFloorArea(sq m)")
        i_uwall = col("UValueWall")
        i_uroof = col("UValueRoof")
        i_uwin = col("UValueWindow")
        i_storeys = col("NoStoreys")
        i_fuel = col("MainSpaceHeatingFuel")
        i_wall = col("FirstWallType_Description")
        i_hli = col("HeatLossIndicator")
        i_date = col("DateOfAssessment")
        i_pv_out = col("SolarPVEnergyOutput")
        i_batt = col("IsSolarPVBatteryPresent")

        pv_pairs = []
        for prefix in ("First", "Second", "Third", "Fourth", "Fifth"):
            n_col = col(f"{prefix}SolarPVNoPanels")
            p_col = col(f"{prefix}SolarPVPeakPowerPerPanel")
            if n_col >= 0 and p_col >= 0:
                pv_pairs.append((n_col, p_col))

        max_needed = max(i_county, i_dtype, i_year, i_rating, i_ber, i_hli, i_pv_out, i_batt)

        for line in f:
            parts = line.rstrip("\r\n").split("\t")
            if len(parts) <= max_needed:
                continue
            total_rows += 1

            cname, dkey = normalize_county(parts[i_county])
            if not cname:
                continue

            tor = parts[i_tor].strip().lower() if i_tor >= 0 and i_tor < len(parts) else ""
            is_existing = tor.startswith("existing")
            grade = parts[i_rating].strip().upper()
            ber_kwh = parse_float(parts[i_ber])
            area = parse_float(parts[i_area]) if i_area >= 0 else None
            year = parse_int(parts[i_year]) if i_year >= 0 else None
            hli = parse_float(parts[i_hli]) if i_hli >= 0 else None
            uwall = parse_float(parts[i_uwall]) if i_uwall >= 0 else None
            uroof = parse_float(parts[i_uroof]) if i_uroof >= 0 else None
            uwin = parse_float(parts[i_uwin]) if i_uwin >= 0 else None
            storeys = parse_int(parts[i_storeys]) if i_storeys >= 0 else None
            dtype = parts[i_dtype].strip()
            raw_fuel = parts[i_fuel].strip() if i_fuel >= 0 else ""
            f_bkt = fuel_bucket(raw_fuel)
            f_lbl = clean_fuel_label(raw_fuel)
            wall_desc = parts[i_wall].strip() if i_wall >= 0 else ""

            if i_date >= 0 and i_date < len(parts):
                dt = parse_date(parts[i_date])
                max_valid_date = datetime.date.today() + datetime.timedelta(days=31)
                if dt and datetime.date(2005, 1, 1) <= dt <= max_valid_date:
                    if latest_date is None or dt > latest_date:
                        latest_date = dt

            pv_kwh = parse_float(parts[i_pv_out]) if i_pv_out >= 0 and i_pv_out < len(parts) else None
            has_batt = False
            total_kwp = 0.0
            total_panels = 0
            if pv_kwh is not None and pv_kwh > 0:
                bval = parts[i_batt].strip().lower() if i_batt >= 0 and i_batt < len(parts) else ""
                has_batt = bval in ("1", "yes", "true")
                for n_col, p_col in pv_pairs:
                    if n_col < len(parts) and p_col < len(parts):
                        np = parse_int(parts[n_col])
                        pp = parse_float(parts[p_col])
                        if np and np > 0 and pp and pp > 0:
                            kw_per = pp / 1000.0 if pp > 10.0 else pp
                            total_panels += np
                            total_kwp += np * kw_per

            national.add_row(
                is_existing, grade, ber_kwh, area, year, hli, uwall, uroof, uwin,
                f_bkt, f_lbl, wall_desc, dtype, storeys, pv_kwh, has_batt, total_kwp, total_panels,
            )
            counties[cname].add_row(
                is_existing, grade, ber_kwh, area, year, hli, uwall, uroof, uwin,
                f_bkt, f_lbl, wall_desc, dtype, storeys, pv_kwh, has_batt, total_kwp, total_panels,
            )
            if dkey:
                if dkey not in districts:
                    districts[dkey] = AreaAgg()
                districts[dkey].add_row(
                    is_existing, grade, ber_kwh, area, year, hli, uwall, uroof, uwin,
                    f_bkt, f_lbl, wall_desc, dtype, storeys, pv_kwh, has_batt, total_kwp, total_panels,
                )

    payload = {
        "meta": {
            "source": "SEAI National BER Research Tool (Public Search Export)",
            "totalRecords": total_rows,
            "latestAssessmentDate": latest_date.isoformat() if latest_date else "",
            "generatedAt": datetime.date.today().isoformat(),
            "countyCount": len(CANONICAL_COUNTIES),
        },
        "national": national.to_summary(include_archetypes=True),
        "counties": {
            c: counties[c].to_summary(include_archetypes=True)
            for c in CANONICAL_COUNTIES
            if counties[c].n > 0
        },
        "districts": {
            d: districts[d].to_summary(include_archetypes=False)
            for d in sorted(districts.keys())
            if districts[d].n >= 100
        },
    }
    return payload


def main() -> None:
    parser = argparse.ArgumentParser(description="Build compact SEAI BER benchmark data for EcoSmartHomes.ie")
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT, help="Path to BERPublicsearch.txt")
    parser.add_argument("--no-locations", action="store_true", help="Skip injecting benchmarks into /locations HTML files")
    args = parser.parse_args()

    print(f"Streaming SEAI dataset: {args.input}")
    data = process_ber_file(args.input)

    json_str = json.dumps(data, separators=(",", ":"), ensure_ascii=False)
    js_str = (
        "/* Auto-generated from SEAI National BER Research Tool by scripts/build-seai-benchmarks.py */\n"
        f"window.SEAI_BENCHMARKS={json_str};\n"
    )

    for rel, content in (
        ("data/seai-benchmarks.json", json_str),
        ("site/data/seai-benchmarks.json", json_str),
        ("js/seai-benchmarks.js", js_str),
        ("site/js/seai-benchmarks.js", js_str),
    ):
        out_path = ROOT / rel
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(content, encoding="utf-8")
        print(f"Wrote {rel} ({len(content.encode('utf-8')) / 1024:.1f} KB)")

    if not args.no_locations:
        inject_locations(data)

    nat = data["national"]
    print(
        f"\nDONE! Records: {data['meta']['totalRecords']:,} | "
        f"Latest: {data['meta']['latestAssessmentDate']} | "
        f"Counties: {len(data['counties'])} | Districts: {len(data['districts'])} | "
        f"Median BER: {nat['medianBerGrade']} ({nat['medianBerKwh']}) | "
        f"HLI<=2.0: {nat['pctHliPass']}% | Solar PV: {nat['solarPvCount']:,}"
    )


if __name__ == "__main__":
    main()
