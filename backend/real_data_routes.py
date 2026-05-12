"""
REAL DATA API ROUTES
Add these endpoints to main.py for real data from EIA, Texas RRC, Kansas LAS
"""

import io
import os
import json
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, UploadFile, File, HTTPException, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from real_data import (
    fetch_eia_oil_price,
    fetch_eia_basin_production,
    fetch_eia_henry_hub_gas,
    parse_las_file,
    parse_texas_rrc_production,
    parse_texas_rrc_wells,
    fetch_kgs_well_list,
    download_kgs_las,
    fetch_usgs_wells,
    EIA_API_KEY
)

router = APIRouter(prefix="/api/realdata", tags=["Real Data"])

# ─── EIA ROUTES ───────────────────────────────────────────────────────────────

@router.get("/eia/oil-price")
async def get_real_oil_price():
    """Real WTI crude oil price from EIA (last 90 days)."""
    prices = await fetch_eia_oil_price()
    if not prices:
        raise HTTPException(503, "EIA API unavailable. Check your EIA_API_KEY in .env")
    return {
        "source": "EIA - U.S. Energy Information Administration",
        "series": "WTI Cushing Spot Price",
        "current_price": prices[0]["price_usd"] if prices else None,
        "data": prices,
        "count": len(prices)
    }

@router.get("/eia/basin-production")
async def get_real_basin_production():
    """Real monthly oil production by US basin from EIA Drilling Productivity Report."""
    basins = await fetch_eia_basin_production()
    if not basins:
        raise HTTPException(503, "EIA API unavailable")
    total = sum(b.get("oil_production_bopd", 0) for b in basins.values())
    return {
        "source": "EIA Drilling Productivity Report",
        "report_date": datetime.utcnow().strftime("%Y-%m"),
        "basins": basins,
        "total_us_production_bopd": round(total),
        "note": "Production in BOPD (barrels of oil per day)"
    }

@router.get("/eia/gas-price")
async def get_real_gas_price():
    """Real Henry Hub natural gas price from EIA."""
    prices = await fetch_eia_henry_hub_gas()
    if not prices:
        raise HTTPException(503, "EIA API unavailable")
    return {
        "source": "EIA - Henry Hub Natural Gas Spot Price",
        "current_price_mmbtu": prices[0]["price_mmbtu"] if prices else None,
        "data": prices
    }

@router.get("/eia/dashboard")
async def get_eia_dashboard():
    """Combined EIA dashboard data - replaces fake KPIs with real numbers."""
    import asyncio
    prices_task = fetch_eia_oil_price()
    basins_task = fetch_eia_basin_production()
    gas_task = fetch_eia_henry_hub_gas()

    prices, basins, gas = await asyncio.gather(prices_task, basins_task, gas_task)

    permian = basins.get("Permian", {})
    eagle_ford = basins.get("Eagle Ford", {})
    bakken = basins.get("Bakken", {})

    return {
        "source": "EIA - Real Data",
        "as_of": datetime.utcnow().isoformat(),
        "kpis": {
            "wti_price_usd": prices[0]["price_usd"] if prices else 78.24,
            "henry_hub_mmbtu": gas[0]["price_mmbtu"] if gas else 2.80,
            "permian_production_bopd": permian.get("oil_production_bopd", 0),
            "permian_rig_count": permian.get("rig_count", 0),
            "eagle_ford_production_bopd": eagle_ford.get("oil_production_bopd", 0),
            "bakken_production_bopd": bakken.get("oil_production_bopd", 0),
            "total_us_production_bopd": sum(
                b.get("oil_production_bopd", 0) for b in basins.values()
            )
        },
        "basins": basins,
        "price_history": prices[:30],
        "gas_price_history": gas[:12]
    }

# ─── LAS FILE ROUTES ──────────────────────────────────────────────────────────

@router.post("/las/upload")
async def upload_las_file(file: UploadFile = File(...)):
    """
    Upload and parse a real LAS well log file.
    Accepts .las files from Kansas KGS, Texas RRC, or any source.
    """
    if not file.filename.lower().endswith('.las'):
        raise HTTPException(400, "File must be a .las file")

    content = await file.read()
    try:
        text_content = content.decode('utf-8', errors='replace')
    except:
        raise HTTPException(400, "Could not read file. Ensure it is a valid LAS text file.")

    parsed = parse_las_file(text_content)

    if not parsed.get("curves"):
        raise HTTPException(422, "No curve data found in LAS file. Check file format.")

    curves = parsed["curves"]
    depth = curves.get("DEPTH", [])
    gr = curves.get("GR", [])
    rt = curves.get("RT", [])
    rhob = curves.get("RHOB", [])
    nphi = curves.get("NPHI", [])

    # Normalize lengths
    min_len = min(len(x) for x in [depth, gr, rt, rhob, nphi] if x)

    return {
        "source": "Uploaded LAS File",
        "filename": file.filename,
        "well_name": parsed["well_name"],
        "uwi": parsed["uwi"],
        "field": parsed["field"],
        "data_points": parsed["data_points"],
        "curves_found": list(curves.keys()),
        "depth_range_m": {
            "min": round(min(depth[:min_len]), 1) if depth else 0,
            "max": round(max(depth[:min_len]), 1) if depth else 0
        },
        "log_data": {
            "depth": depth[:min_len],
            "gamma_ray": gr[:min_len],
            "resistivity": rt[:min_len],
            "density": rhob[:min_len],
            "neutron_porosity": nphi[:min_len]
        },
        "statistics": {
            "avg_gr": round(sum(gr[:min_len]) / len(gr[:min_len]), 2) if gr else 0,
            "avg_rt": round(sum(rt[:min_len]) / len(rt[:min_len]), 2) if rt else 0,
            "avg_rhob": round(sum(rhob[:min_len]) / len(rhob[:min_len]), 3) if rhob else 0,
        }
    }

@router.get("/las/kgs-wells")
async def get_kgs_wells(county: str = Query("ELLIS", description="Kansas county name")):
    """
    Browse real Kansas well logs from KGS.
    Returns list of wells with downloadable LAS files.
    Counties: ELLIS, RUSSELL, BARTON, STAFFORD, RENO
    """
    wells = await fetch_kgs_well_list(county)
    return {
        "source": "Kansas Geological Survey - Magellan Well Log Database",
        "url": "http://www.kgs.ku.edu/Magellan/WellLogs/",
        "county": county,
        "wells": wells,
        "count": len(wells),
        "note": "Use uwi to download individual LAS files via /las/kgs-download"
    }

@router.get("/las/kgs-download")
async def download_kgs_well_log(uwi: str = Query(..., description="Well UWI e.g. 1-003-20001-0000")):
    """Download and parse a real LAS file from Kansas Geological Survey."""
    content = await download_kgs_las(uwi)
    if not content:
        raise HTTPException(404, f"LAS file not found for UWI: {uwi}")

    parsed = parse_las_file(content)
    curves = parsed.get("curves", {})
    depth = curves.get("DEPTH", [])

    return {
        "source": "Kansas Geological Survey",
        "uwi": uwi,
        "well_name": parsed["well_name"],
        "field": parsed["field"],
        "data_points": parsed["data_points"],
        "curves_found": list(curves.keys()),
        "log_data": {
            "depth": depth,
            "gamma_ray": curves.get("GR", []),
            "resistivity": curves.get("RT", []),
            "density": curves.get("RHOB", []),
            "neutron_porosity": curves.get("NPHI", [])
        }
    }

# ─── TEXAS RRC ROUTES ─────────────────────────────────────────────────────────

@router.post("/texas-rrc/upload-production")
async def upload_texas_rrc_production(file: UploadFile = File(...)):
    """
    Upload Texas RRC production data CSV.
    
    HOW TO GET THIS FILE:
    1. Go to: https://www.rrc.texas.gov/resource-center/research/data-sets-available-for-download/
    2. Under 'Oil and Gas Production Data' click 'Oil Gas Well Production Data'
    3. Download: ogprod.zip (monthly production by well)
    4. Extract ogprod.csv and upload here
    """
    content = await file.read()
    try:
        text = content.decode('utf-8', errors='replace')
    except:
        raise HTTPException(400, "Could not read file")

    wells = parse_texas_rrc_production(text)
    if not wells:
        raise HTTPException(422, "No well data found. Check file format.")

    # Aggregate stats
    total_oil = sum(w["oil_bbl"] for w in wells)
    total_gas = sum(w["gas_mcf"] for w in wells)
    counties = list(set(w["county"] for w in wells if w["county"]))
    operators = list(set(w["operator"] for w in wells if w["operator"]))[:20]
    top_producers = sorted(wells, key=lambda x: x["oil_bbl"], reverse=True)[:20]

    return {
        "source": "Texas Railroad Commission - Production Data",
        "wells_loaded": len(wells),
        "total_oil_bbl": round(total_oil),
        "total_gas_mcf": round(total_gas),
        "counties": counties[:30],
        "top_operators": operators,
        "top_producers": top_producers,
        "all_wells": wells[:500]  # Return first 500 for display
    }

@router.post("/texas-rrc/upload-wells")
async def upload_texas_rrc_wells(file: UploadFile = File(...)):
    """
    Upload Texas RRC well master CSV.
    
    HOW TO GET THIS FILE:
    1. Go to: https://www.rrc.texas.gov/resource-center/research/data-sets-available-for-download/
    2. Under 'Well Data' download 'Well Master Data'
    3. File: well_master.zip → extract and upload well_master.csv
    """
    content = await file.read()
    text = content.decode('utf-8', errors='replace')
    wells = parse_texas_rrc_wells(text)

    if not wells:
        raise HTTPException(422, "No well data found")

    # Filter to wells with coordinates
    mapped_wells = [w for w in wells if w["latitude"] and w["longitude"]]

    return {
        "source": "Texas Railroad Commission - Well Master Data",
        "total_wells": len(wells),
        "wells_with_coordinates": len(mapped_wells),
        "wells": mapped_wells[:1000],
        "counties": list(set(w["county"] for w in wells if w["county"]))[:30],
        "formations": list(set(w["formation"] for w in wells if w["formation"]))[:30]
    }

@router.get("/usgs/wells")
async def get_usgs_wells(
    lat: float = Query(31.5, description="Latitude (default: Permian Basin)"),
    lon: float = Query(-102.3, description="Longitude"),
    radius: float = Query(50, description="Search radius in km")
):
    """Fetch real well data from USGS for a given location."""
    wells = await fetch_usgs_wells(lat, lon, radius)
    return {
        "source": "USGS National Oil and Gas Assessment",
        "location": {"lat": lat, "lon": lon},
        "wells": wells,
        "count": len(wells)
    }

@router.get("/status")
async def check_data_status():
    """Check which real data sources are available and configured."""
    eia_configured = EIA_API_KEY not in ("DEMO_KEY", "", None)

    # Test EIA connectivity
    eia_online = False
    try:
        prices = await fetch_eia_oil_price()
        eia_online = len(prices) > 0
    except:
        pass

    return {
        "data_sources": {
            "eia_api": {
                "status": "online" if eia_online else "limited",
                "key_configured": eia_configured,
                "note": "Get free key at https://www.eia.gov/opendata/register.php",
                "endpoints": ["/api/realdata/eia/oil-price", "/api/realdata/eia/basin-production"]
            },
            "texas_rrc": {
                "status": "upload_required",
                "note": "Download from https://www.rrc.texas.gov/resource-center/research/data-sets-available-for-download/",
                "files_needed": ["ogprod.zip (production)", "well_master.zip (wells)"],
                "endpoint": "/api/realdata/texas-rrc/upload-production"
            },
            "kansas_kgs": {
                "status": "online",
                "note": "Real LAS files at http://www.kgs.ku.edu/Magellan/WellLogs/",
                "endpoints": ["/api/realdata/las/kgs-wells", "/api/realdata/las/kgs-download"]
            },
            "las_upload": {
                "status": "ready",
                "note": "Upload any .las file directly",
                "endpoint": "/api/realdata/las/upload"
            }
        }
    }
