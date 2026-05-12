"""
REAL DATA INTEGRATION MODULE
Connects to:
1. EIA API - Real US oil & gas production data (free, no key needed for v2)
2. Kansas Geological Survey - Real LAS well log files
3. Texas RRC - Real Texas well production data
"""

import asyncio
import csv
import io
import json
import os
import re
import zipfile
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional, Any

import httpx
import numpy as np

# ─── EIA API ─────────────────────────────────────────────────────────────────
# Free API: https://api.eia.gov/v2/
# Get free key at: https://www.eia.gov/opendata/register.php
EIA_API_KEY = os.getenv("EIA_API_KEY", "DEMO_KEY")  # DEMO_KEY works for basic requests
EIA_BASE = "https://api.eia.gov/v2"

async def fetch_eia_production(region: str = "PER") -> Dict:
    """
    Fetch real oil production data from EIA.
    Regions: PER=Permian, BAK=Bakken, EAG=Eagle Ford, ANA=Anadarko
    """
    async with httpx.AsyncClient(timeout=30) as client:
        # Drilling productivity report - real monthly production by basin
        url = f"{EIA_BASE}/petroleum/drilling/rigs/"
        params = {
            "api_key": EIA_API_KEY,
            "frequency": "monthly",
            "data[]": "value",
            "facets[series][]": f"RIG_COUNT_{region}",
            "sort[0][column]": "period",
            "sort[0][direction]": "desc",
            "length": 12,
            "offset": 0
        }
        try:
            resp = await client.get(url, params=params)
            if resp.status_code == 200:
                return resp.json()
        except Exception as e:
            print(f"EIA rig count error: {e}")

        # Fallback: DPR (Drilling Productivity Report) - most useful dataset
        url2 = f"{EIA_BASE}/petroleum/drilling/productivity/"
        params2 = {
            "api_key": EIA_API_KEY,
            "frequency": "monthly",
            "data[]": ["oilProduction", "gasProduction", "rigCount", "newWellOilProduction"],
            "facets[region][]": region,
            "sort[0][column]": "period",
            "sort[0][direction]": "desc",
            "length": 24,
        }
        try:
            resp2 = await client.get(url2, params=params2)
            if resp2.status_code == 200:
                return resp2.json()
        except Exception as e:
            print(f"EIA productivity error: {e}")

    return {}


async def fetch_eia_oil_price() -> List[Dict]:
    """Fetch real WTI crude oil price history from EIA."""
    async with httpx.AsyncClient(timeout=30) as client:
        url = f"{EIA_BASE}/petroleum/pri/spt/data/"
        params = {
            "api_key": EIA_API_KEY,
            "frequency": "daily",
            "data[]": "value",
            "facets[series][]": "RWTC",  # WTI Cushing spot price
            "sort[0][column]": "period",
            "sort[0][direction]": "desc",
            "length": 90,
            "offset": 0
        }
        try:
            resp = await client.get(url, params=params)
            if resp.status_code == 200:
                data = resp.json()
                prices = data.get("response", {}).get("data", [])
                return [{"date": p["period"], "price_usd": float(p["value"])} for p in prices if p.get("value")]
        except Exception as e:
            print(f"EIA price error: {e}")
    return []


async def fetch_eia_basin_production() -> Dict:
    """Fetch real monthly production by major US basin from EIA DPR."""
    basins = {
        "Permian": "PER",
        "Eagle Ford": "EAG",
        "Bakken": "BAK",
        "Anadarko": "ANA",
        "Appalachia": "APP",
        "Niobrara": "NIB"
    }
    results = {}
    async with httpx.AsyncClient(timeout=30) as client:
        for basin_name, basin_code in basins.items():
            url = f"{EIA_BASE}/petroleum/drilling/productivity/data/"
            params = {
                "api_key": EIA_API_KEY,
                "frequency": "monthly",
                "data[]": ["oilProduction", "rigCount", "newWellOilProduction"],
                "facets[region][]": basin_code,
                "sort[0][column]": "period",
                "sort[0][direction]": "desc",
                "length": 13,
            }
            try:
                resp = await client.get(url, params=params)
                if resp.status_code == 200:
                    data = resp.json().get("response", {}).get("data", [])
                    if data:
                        latest = data[0]
                        results[basin_name] = {
                            "period": latest.get("period"),
                            "oil_production_bopd": float(latest.get("oilProduction", 0)) * 1000,
                            "rig_count": int(latest.get("rigCount", 0)),
                            "new_well_ip_bopd": float(latest.get("newWellOilProduction", 0))
                        }
            except Exception as e:
                print(f"EIA {basin_name} error: {e}")
                continue
    return results


async def fetch_eia_henry_hub_gas() -> List[Dict]:
    """Fetch real Henry Hub natural gas prices."""
    async with httpx.AsyncClient(timeout=30) as client:
        url = f"{EIA_BASE}/natural-gas/pri/sum/data/"
        params = {
            "api_key": EIA_API_KEY,
            "frequency": "monthly",
            "data[]": "value",
            "facets[series][]": "N9190US3",
            "sort[0][column]": "period",
            "sort[0][direction]": "desc",
            "length": 24,
        }
        try:
            resp = await client.get(url, params=params)
            if resp.status_code == 200:
                data = resp.json().get("response", {}).get("data", [])
                return [{"period": d["period"], "price_mmbtu": float(d["value"])} for d in data if d.get("value")]
        except Exception as e:
            print(f"EIA gas price error: {e}")
    return []


# ─── LAS FILE PARSER ──────────────────────────────────────────────────────────

def parse_las_file(content: str) -> Dict:
    """
    Parse LAS 2.0 well log files.
    Download real files from: http://www.kgs.ku.edu/Magellan/WellLogs/
    """
    sections = {"VERSION": {}, "WELL": {}, "CURVE": {}, "DATA": []}
    current_section = None
    header_lines = []
    data_lines = []
    in_data = False

    for line in content.split('\n'):
        line = line.strip()
        if not line or line.startswith('#'):
            continue

        # Section headers
        if line.startswith('~V') or line.startswith('~v'):
            current_section = "VERSION"; continue
        elif line.startswith('~W') or line.startswith('~w'):
            current_section = "WELL"; continue
        elif line.startswith('~C') or line.startswith('~c'):
            current_section = "CURVE"; continue
        elif line.startswith('~A') or line.startswith('~a'):
            current_section = "DATA"; in_data = True; continue
        elif line.startswith('~'):
            current_section = "OTHER"; continue

        if in_data:
            try:
                vals = [float(x) for x in line.split()]
                data_lines.append(vals)
            except:
                pass
        elif current_section in ("VERSION", "WELL", "CURVE"):
            # Parse mnemonic: unit  value  :description
            if ':' in line:
                parts = line.split(':', 1)
                left = parts[0].strip()
                desc = parts[1].strip() if len(parts) > 1 else ""
                sub = left.split('.')
                mnemonic = sub[0].strip()
                unit_val = sub[1].strip() if len(sub) > 1 else ""
                unit_parts = unit_val.split()
                unit = unit_parts[0] if unit_parts else ""
                value = " ".join(unit_parts[1:]) if len(unit_parts) > 1 else ""
                sections[current_section][mnemonic] = {
                    "unit": unit, "value": value, "desc": desc
                }

    # Extract curve names from CURVE section
    curve_names = list(sections["CURVE"].keys())

    # Build data arrays
    data_array = np.array(data_lines) if data_lines else np.array([])
    result = {
        "well_name": sections["WELL"].get("WELL", {}).get("value", "Unknown Well"),
        "uwi": sections["WELL"].get("UWI", {}).get("value", ""),
        "field": sections["WELL"].get("FLD", {}).get("value", ""),
        "county": sections["WELL"].get("CTRY", {}).get("value", ""),
        "lat": sections["WELL"].get("LAT", {}).get("value", ""),
        "lon": sections["WELL"].get("LONG", {}).get("value", ""),
        "curve_names": curve_names,
        "data_points": len(data_lines),
        "curves": {}
    }

    # Map standard curve names
    standard_map = {
        "GR": ["GR", "CGR", "SGR", "GRGC", "GRC"],
        "RT": ["RT", "ILD", "LLD", "HDRS", "RESS", "RESD", "AT90"],
        "RHOB": ["RHOB", "DEN", "RHOZ", "ZDEN"],
        "NPHI": ["NPHI", "TNPH", "DPHI", "PHIN", "CNCF"],
        "DEPTH": ["DEPT", "DEPTH", "MD"]
    }

    if data_array.size > 0:
        for std_name, aliases in standard_map.items():
            for i, cn in enumerate(curve_names):
                if cn.upper() in aliases and i < data_array.shape[1]:
                    col = data_array[:, i]
                    null_val = float(sections["WELL"].get("NULL", {}).get("value", -9999))
                    col = np.where(col == null_val, np.nan, col)
                    result["curves"][std_name] = col[~np.isnan(col)].tolist()
                    break

        # Depth is always first column typically
        if "DEPTH" not in result["curves"] and data_array.shape[1] > 0:
            result["curves"]["DEPTH"] = data_array[:, 0].tolist()

    return result


# ─── TEXAS RRC DATA PARSER ────────────────────────────────────────────────────

def parse_texas_rrc_production(csv_content: str) -> List[Dict]:
    """
    Parse Texas RRC production data CSV.
    Download from: https://www.rrc.texas.gov/resource-center/research/data-sets-available-for-download/
    File: OIL_GAS_WELL_PROD_DATA (oil-gas-well-prod-data.zip)
    """
    wells = []
    reader = csv.DictReader(io.StringIO(csv_content))

    for i, row in enumerate(reader):
        if i > 5000:  # Limit to 5000 wells for performance
            break
        try:
            oil_prod = float(row.get("OIL_PROD", row.get("Oil_Prod", row.get("oil_prod", 0))) or 0)
            gas_prod = float(row.get("GAS_PROD", row.get("Gas_Prod", row.get("gas_prod", 0))) or 0)
            water_prod = float(row.get("WATER_PROD", row.get("water_prod", 0)) or 0)

            wells.append({
                "api": row.get("API_NO", row.get("API", row.get("api_no", ""))),
                "well_name": row.get("WELL_NAME", row.get("Well_Name", row.get("well_name", "Unknown"))),
                "operator": row.get("OPERATOR_NAME", row.get("Operator", row.get("operator", ""))),
                "county": row.get("COUNTY_NAME", row.get("County", row.get("county", ""))),
                "district": row.get("DISTRICT_NO", row.get("district", "")),
                "field": row.get("FIELD_NAME", row.get("Field", row.get("field", ""))),
                "formation": row.get("FORMATION", row.get("formation", "")),
                "oil_bbl": oil_prod,
                "gas_mcf": gas_prod,
                "water_bbl": water_prod,
                "status": row.get("WELL_STATUS", row.get("Status", "A")),
                "depth_ft": float(row.get("TOTAL_DEPTH", row.get("total_depth", 0)) or 0),
                "year": row.get("YEAR", row.get("year", "")),
                "month": row.get("MONTH", row.get("month", "")),
            })
        except (ValueError, KeyError):
            continue

    return wells


def parse_texas_rrc_wells(csv_content: str) -> List[Dict]:
    """
    Parse Texas RRC well master CSV.
    Download: WELL_MASTER file from RRC downloads page
    """
    wells = []
    reader = csv.DictReader(io.StringIO(csv_content))
    for i, row in enumerate(reader):
        if i > 3000:
            break
        try:
            wells.append({
                "api": row.get("API_NO", ""),
                "well_name": row.get("WELL_NAME", ""),
                "operator": row.get("OPERATOR_NAME", ""),
                "county": row.get("COUNTY_NAME", ""),
                "field": row.get("FIELD_NAME", ""),
                "formation": row.get("PRODUCING_FORMATION", ""),
                "latitude": float(row.get("SURFACE_LATITUDE", 0) or 0),
                "longitude": float(row.get("SURFACE_LONGITUDE", 0) or 0),
                "depth_ft": float(row.get("TOTAL_DEPTH", 0) or 0),
                "status": row.get("WELL_BORE_STATUS", ""),
                "completion_date": row.get("COMPLETION_DATE", ""),
            })
        except (ValueError, KeyError):
            continue
    return wells


# ─── KGS (KANSAS) LAS DOWNLOADER ─────────────────────────────────────────────

async def fetch_kgs_well_list(county: str = "ELLIS") -> List[Dict]:
    """
    Fetch well list from Kansas Geological Survey.
    Real LAS files available for download.
    """
    async with httpx.AsyncClient(timeout=30) as client:
        url = f"https://www.kgs.ku.edu/Magellan/WellLogs/index.html"
        # KGS has a search API
        search_url = "https://www.kgs.ku.edu/Magellan/WellLogs/browseLogs.cgi"
        params = {
            "county": county,
            "operator": "",
            "lease": "",
            "well": "",
            "twp": "",
            "rng": "",
            "sect": "",
            "kgsc": "",
            "gor": "G",
        }
        try:
            resp = await client.get(search_url, params=params, timeout=15)
            # Parse the HTML response to find well UWIs
            wells = []
            if resp.status_code == 200:
                text = resp.text
                # Find UWI patterns
                uwis = re.findall(r'(\d{3}-\d{3}-\d{5}-\d{4})', text)
                names = re.findall(r'<td[^>]*>([A-Z\s]+\s+#\d+)</td>', text)
                for i, uwi in enumerate(uwis[:20]):
                    wells.append({
                        "uwi": uwi,
                        "name": names[i] if i < len(names) else f"Well {uwi}",
                        "las_url": f"https://www.kgs.ku.edu/Magellan/WellLogs/getLAS.cgi?uwi={uwi}"
                    })
            return wells
        except Exception as e:
            print(f"KGS fetch error: {e}")
    return []


async def download_kgs_las(uwi: str) -> Optional[str]:
    """Download a real LAS file from Kansas Geological Survey."""
    async with httpx.AsyncClient(timeout=30) as client:
        url = f"https://www.kgs.ku.edu/Magellan/WellLogs/getLAS.cgi"
        params = {"uwi": uwi, "type": "LAS"}
        try:
            resp = await client.get(url, params=params)
            if resp.status_code == 200:
                return resp.text
        except Exception as e:
            print(f"KGS LAS download error: {e}")
    return None


# ─── USGS MINERAL RESOURCES ───────────────────────────────────────────────────

async def fetch_usgs_wells(lat: float = 31.5, lon: float = -102.3, radius_km: float = 50) -> List[Dict]:
    """Fetch real well data from USGS National Oil and Gas Assessment."""
    async with httpx.AsyncClient(timeout=30) as client:
        # USGS has a REST API for well data
        url = "https://mrdata.usgs.gov/api/site/"
        params = {
            "north": lat + 0.5,
            "south": lat - 0.5,
            "east": lon + 0.5,
            "west": lon - 0.5,
            "type": "well",
            "format": "json"
        }
        try:
            resp = await client.get(url, params=params)
            if resp.status_code == 200:
                data = resp.json()
                return data.get("features", [])
        except Exception as e:
            print(f"USGS fetch error: {e}")
    return []
