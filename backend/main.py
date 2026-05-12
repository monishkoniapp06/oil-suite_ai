"""
PROJECT 1: SUBSURFACE RESERVOIR INTELLIGENCE PLATFORM
Full FastAPI backend with AI-powered seismic interpretation,
reservoir modeling, well log analysis, and drilling risk prediction.
"""

import asyncio
import json
import random
import math
from datetime import datetime, date, timedelta
from typing import Optional, List, Dict, Any
from uuid import UUID, uuid4

import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Depends, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
import anthropic
import redis.asyncio as aioredis

# Real data integration
try:
    from real_data_routes import router as real_data_router
    REAL_DATA_AVAILABLE = True
except ImportError:
    REAL_DATA_AVAILABLE = False
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from sqlalchemy import Column, String, Float, DateTime, JSON, Boolean, Integer, Text, select, text
import os
from dotenv import load_dotenv
load_dotenv()

# ─── APP SETUP ───────────────────────────────────────────────────────────────

app = FastAPI(
    title="Reservoir Intelligence Platform API",
    description="AI-powered subsurface reservoir analysis system",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount real data router
if REAL_DATA_AVAILABLE:
    from real_data_routes import router as real_data_router
    app.include_router(real_data_router)
    print("Real data routes loaded (EIA, Texas RRC, Kansas LAS)")

# ─── CONFIG ──────────────────────────────────────────────────────────────────

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+asyncpg://oilgas:oilgas_secret@localhost:5432/oilgas_db")
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")

if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)

engine = create_async_engine(DATABASE_URL, echo=False, pool_pre_ping=True)
AsyncSessionLocal = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

claude_client = anthropic.Anthropic(api_key=ANTHROPIC_API_KEY) if ANTHROPIC_API_KEY else None

# WebSocket manager
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active_connections.append(ws)

    def disconnect(self, ws: WebSocket):
        self.active_connections.remove(ws)

    async def broadcast(self, data: dict):
        for ws in self.active_connections:
            try:
                await ws.send_json(data)
            except:
                pass

manager = ConnectionManager()

# ─── PYDANTIC MODELS ─────────────────────────────────────────────────────────

class WellCreate(BaseModel):
    well_name: str
    field_name: str
    latitude: float
    longitude: float
    depth_m: float
    formation: Optional[str] = None
    status: str = "active"

class SeismicInterpretRequest(BaseModel):
    well_id: str
    survey_date: str
    amplitude_data: Optional[List[float]] = None
    depth_range_m: Optional[tuple] = (0, 5000)
    question: Optional[str] = None

class WellLogAnalysisRequest(BaseModel):
    well_id: str
    gamma_ray: List[float]
    resistivity: List[float]
    porosity: List[float]
    density: List[float]
    depth_values: List[float]

class ReservoirModelRequest(BaseModel):
    well_id: str
    grid_size: int = 20

class DrillingRiskRequest(BaseModel):
    well_id: str
    target_depth_m: float
    mud_weight_ppg: float = 12.5
    pore_pressure_psi: Optional[float] = None

class ChatMessage(BaseModel):
    message: str
    context: Optional[Dict[str, Any]] = None

# ─── DB DEPENDENCY ───────────────────────────────────────────────────────────

async def get_db():
    try:
        async with AsyncSessionLocal() as session:
            yield session
    except Exception as e:
        print(f"DB Connection Error: {e}")
        yield None

# ─── UTILITY: GENERATE REALISTIC SIMULATION DATA ─────────────────────────────

def generate_seismic_amplitude(n=200):
    """Simulate 2D seismic amplitude data with realistic geological features."""
    depths = np.linspace(1000, 5000, n)
    noise = np.random.normal(0, 0.15, n)
    signal = (
        0.8 * np.sin(depths * 0.003) +
        0.4 * np.sin(depths * 0.008 + 1.2) +
        0.6 * np.exp(-((depths - 2500) ** 2) / (2 * 300 ** 2)) +  # bright spot at 2500m
        0.3 * np.exp(-((depths - 3800) ** 2) / (2 * 200 ** 2)) +  # secondary reservoir
        noise
    )
    return depths.tolist(), signal.tolist()

def generate_well_log_data(depth_max=4000, n=150):
    """Generate realistic petrophysical log data."""
    depths = np.linspace(500, depth_max, n)
    # Gamma ray (API) - shale=100, sand=30
    gr_base = 75 + 25 * np.sin(depths * 0.005) + np.random.normal(0, 8, n)
    # Sand zones
    for start, end in [(1500, 1800), (2400, 2700), (3200, 3600)]:
        mask = (depths >= start) & (depths <= end)
        gr_base[mask] *= 0.35
    gr = np.clip(gr_base, 15, 150).tolist()

    # Resistivity (ohm-m) - high = hydrocarbon
    res_base = 1.5 + np.random.exponential(0.5, n)
    for start, end in [(2400, 2700), (3200, 3600)]:
        mask = (depths >= start) & (depths <= end)
        res_base[mask] += np.random.uniform(20, 80, mask.sum())
    res = np.clip(res_base, 0.5, 200).tolist()

    # Porosity (fraction)
    por_base = 0.08 + 0.12 * np.exp(-depths / 3000) + np.random.normal(0, 0.02, n)
    por = np.clip(por_base, 0.02, 0.35).tolist()

    # Density (g/cc)
    den = (2.71 - 0.8 * np.array(por) + np.random.normal(0, 0.03, n)).tolist()

    return depths.tolist(), gr, res, por, den

def generate_3d_reservoir_grid(nx=20, ny=20, nz=10):
    """Generate 3D porosity/saturation cube."""
    x = np.linspace(0, 1, nx)
    y = np.linspace(0, 1, ny)
    z = np.linspace(0, 1, nz)
    xx, yy, zz = np.meshgrid(x, y, z, indexing='ij')

    # Gaussian reservoir body
    porosity = (0.25 * np.exp(-((xx-0.5)**2 + (yy-0.5)**2) / 0.12) *
                np.exp(-zz * 1.5) + 0.04 + np.random.normal(0, 0.01, (nx, ny, nz)))
    saturation = np.clip(0.7 - 0.4 * zz + np.random.normal(0, 0.05, (nx, ny, nz)), 0.1, 0.95)

    return {
        "nx": nx, "ny": ny, "nz": nz,
        "porosity": porosity.flatten().round(3).tolist(),
        "saturation": saturation.flatten().round(3).tolist(),
        "mean_porosity": float(porosity.mean().round(4)),
        "mean_saturation": float(saturation.mean().round(4))
    }

def calculate_oil_in_place(porosity, saturation, area_acres=500, thickness_ft=80, fvf=1.2):
    """Volumetric OOIP calculation."""
    area_ft2 = area_acres * 43560
    pore_vol = area_ft2 * thickness_ft * porosity
    hydrocarbon_vol = pore_vol * saturation
    ooip_bbl = hydrocarbon_vol * 0.178107 / fvf
    return round(ooip_bbl / 1e6, 2)  # MMSTB

def calculate_drilling_risk(depth, mud_weight, formation_pressure=None):
    """Calculate multi-risk drilling probability scores."""
    if formation_pressure is None:
        formation_pressure = depth * 0.433 * 1.1  # Slight overpressure
    ew = depth * 0.433  # Equivalent water gradient
    overbalance = (mud_weight * 0.052 * depth) - formation_pressure
    fracture_psi = depth * 0.7

    kick_risk = max(0, 1 - (overbalance / 500)) * 0.6 + random.uniform(0, 0.1)
    blowout_risk = kick_risk * 0.15 + random.uniform(0, 0.05)
    stuck_risk = (depth / 8000) * 0.4 + random.uniform(0, 0.2)
    lost_circ_risk = min(1.0, (mud_weight * 0.052 * depth) / fracture_psi * 0.7) + random.uniform(0, 0.1)

    return {
        "kick_risk": round(min(kick_risk, 1.0), 3),
        "blowout_risk": round(min(blowout_risk, 1.0), 3),
        "stuck_pipe_risk": round(min(stuck_risk, 1.0), 3),
        "lost_circulation_risk": round(min(lost_circ_risk, 1.0), 3),
        "overbalance_psi": round(overbalance, 1),
        "formation_pressure_psi": round(formation_pressure, 1)
    }

# ─── AI FUNCTIONS ─────────────────────────────────────────────────────────────

async def ai_interpret_seismic(amplitude_data: List[float], well_name: str, question: str = None) -> str:
    """Use Claude to interpret seismic amplitude anomalies."""
    if not claude_client:
        return "⚠️ Claude API key not configured. Add ANTHROPIC_API_KEY to .env file."

    max_amp = max(amplitude_data) if amplitude_data else 0
    avg_amp = sum(amplitude_data) / len(amplitude_data) if amplitude_data else 0
    bright_spots = sum(1 for a in amplitude_data if a > avg_amp * 1.5)

    prompt = f"""You are a senior geophysicist with 25 years of experience in seismic interpretation for oil & gas exploration.

Well: {well_name}
Seismic Analysis Results:
- Maximum amplitude: {max_amp:.3f}
- Average amplitude: {avg_amp:.3f}
- Bright spot anomalies detected: {bright_spots}
- Data points analyzed: {len(amplitude_data)}

{f'Geologist question: {question}' if question else 'Provide a comprehensive seismic interpretation.'}

Provide a professional seismic interpretation including:
1. Assessment of DHI (Direct Hydrocarbon Indicators)
2. Reservoir quality prediction (porosity, permeability estimate)
3. Structural interpretation (traps, faults)
4. Drilling recommendations with risk assessment
5. Estimated probability of success (%)

Be specific, technical, and actionable. Format as a professional well report."""

    response = claude_client.messages.create(
        model="claude-sonnet-4-5",
        max_tokens=1000,
        messages=[{"role": "user", "content": prompt}]
    )
    return response.content[0].text


async def ai_analyze_well_logs(gr: List[float], res: List[float], por: List[float], well_name: str) -> dict:
    """Use Claude to perform petrophysical analysis."""
    if not claude_client:
        return {"lithology": "API key required", "net_pay_m": 0, "recommendation": "Configure API key"}

    sand_zones = sum(1 for g in gr if g < 50)
    hc_zones = sum(1 for r in res if r > 20)
    avg_por = sum(por) / len(por) if por else 0

    prompt = f"""You are a petrophysicist analyzing well log data from {well_name}.

Log Statistics:
- Clean sand intervals (GR < 50 API): {sand_zones} out of {len(gr)} levels
- High resistivity zones (>20 ohm-m, potential HC): {hc_zones} levels  
- Average porosity: {avg_por:.1%}
- Max resistivity observed: {max(res):.1f} ohm-m
- Min GR (cleanest sand): {min(gr):.1f} API

Provide:
1. Lithological description
2. Net pay thickness estimation
3. Fluid type prediction (oil/gas/water)
4. Sw (water saturation) estimate
5. Perforation recommendations
Format as JSON with keys: lithology, net_pay_m, fluid_type, sw_estimate, perforations, summary"""

    response = claude_client.messages.create(
        model="claude-sonnet-4-5",
        max_tokens=600,
        messages=[{"role": "user", "content": prompt}]
    )
    text = response.content[0].text
    try:
        import re
        json_match = re.search(r'\{.*\}', text, re.DOTALL)
        if json_match:
            return json.loads(json_match.group())
    except:
        pass
    return {"summary": text, "lithology": "Mixed clastic", "net_pay_m": 45, "fluid_type": "Oil"}


async def ai_drilling_risk_advice(risks: dict, well_name: str, depth: float) -> str:
    """Get AI drilling risk mitigation plan."""
    if not claude_client:
        return "Configure ANTHROPIC_API_KEY for AI risk analysis."

    high_risks = [k for k, v in risks.items() if isinstance(v, float) and v > 0.5]

    prompt = f"""You are a senior drilling engineer reviewing well {well_name} at {depth}m TD.

Calculated Risk Scores:
- Kick risk: {risks['kick_risk']:.1%}
- Blowout risk: {risks['blowout_risk']:.1%}
- Stuck pipe risk: {risks['stuck_pipe_risk']:.1%}
- Lost circulation risk: {risks['lost_circulation_risk']:.1%}
- Formation pressure: {risks['formation_pressure_psi']:.0f} psi
- Overbalance: {risks['overbalance_psi']:.0f} psi

High-priority risks: {', '.join(high_risks) if high_risks else 'None identified'}

Provide: 
1. Immediate drilling parameter adjustments
2. BHA/mud program recommendations  
3. Contingency procedures for each high-risk scenario
4. NPT (non-productive time) cost estimate if risks materialize
Be concise and actionable."""

    response = claude_client.messages.create(
        model="claude-sonnet-4-5",
        max_tokens=700,
        messages=[{"role": "user", "content": prompt}]
    )
    return response.content[0].text


async def ai_reservoir_chat(message: str, context: dict = None) -> str:
    """General reservoir engineering chat assistant."""
    if not claude_client:
        return "Configure ANTHROPIC_API_KEY to enable the AI assistant."

    system = """You are RESI — an expert AI reservoir engineer with deep knowledge in:
- Petrophysics, formation evaluation, and well log analysis
- Seismic interpretation and AVO analysis  
- Reservoir simulation and material balance
- Enhanced oil recovery (EOR) techniques
- Drilling engineering and completion design
You provide expert answers to reservoir and drilling questions. Be technical, precise, and helpful."""

    ctx_str = f"\nCurrent context: {json.dumps(context)}" if context else ""

    response = claude_client.messages.create(
        model="claude-sonnet-4-5",
        max_tokens=800,
        system=system,
        messages=[{"role": "user", "content": message + ctx_str}]
    )
    return response.content[0].text

# ─── ROUTES ──────────────────────────────────────────────────────────────────

@app.get("/")
async def root():
    return {"service": "Reservoir Intelligence Platform", "version": "1.0.0", "status": "operational"}

@app.get("/health")
async def health():
    return {"status": "healthy", "timestamp": datetime.utcnow().isoformat()}

# ── Wells ──

@app.get("/api/wells")
async def get_wells(db: AsyncSession = Depends(get_db)):
    if db is None:
        return {"wells": []}
    result = await db.execute(text("SELECT * FROM wells ORDER BY created_at DESC"))
    rows = result.mappings().all()
    return {"wells": [dict(r) for r in rows]}

@app.post("/api/wells")
async def create_well(well: WellCreate, db: AsyncSession = Depends(get_db)):
    well_id = str(uuid4())
    if db is not None:
        try:
            await db.execute(text("""
                INSERT INTO wells (id, well_name, field_name, latitude, longitude, depth_m, formation, status)
                VALUES (:id, :wn, :fn, :lat, :lon, :depth, :form, :status)
            """), {"id": well_id, "wn": well.well_name, "fn": well.field_name,
                   "lat": well.latitude, "lon": well.longitude, "depth": well.depth_m,
                   "form": well.formation, "status": well.status})
            await db.commit()
        except Exception as e:
            print(f"DB Insert Skipped: {e}")
    return {"id": well_id, **well.dict()}

@app.get("/api/wells/{well_id}")
async def get_well(well_id: str, db: AsyncSession = Depends(get_db)):
    if db is None:
        return {"id": well_id, "well_name": "Simulated Well", "status": "active"}
    result = await db.execute(text("SELECT * FROM wells WHERE id = :id"), {"id": well_id})
    row = result.mappings().first()
    if not row:
        raise HTTPException(404, "Well not found")
    return dict(row)

# ── Seismic Analysis ──

@app.post("/api/seismic/analyze")
async def analyze_seismic(req: SeismicInterpretRequest):
    depths, amplitudes = generate_seismic_amplitude(200)
    if req.amplitude_data:
        amplitudes = req.amplitude_data

    # Find bright spots (DHIs)
    avg = sum(amplitudes) / len(amplitudes)
    bright_spots = [(depths[i], amplitudes[i]) for i, a in enumerate(amplitudes) if a > avg * 1.5]

    # AI interpretation
    ai_text = await ai_interpret_seismic(amplitudes, f"Well {req.well_id}", req.question)

    # Confidence score based on DHI count
    confidence = min(0.95, 0.5 + len(bright_spots) * 0.03)

    return {
        "well_id": req.well_id,
        "survey_date": req.survey_date,
        "depth_values": depths,
        "amplitude_values": amplitudes,
        "bright_spots": bright_spots[:10],
        "dhi_count": len(bright_spots),
        "confidence_score": round(confidence, 3),
        "ai_interpretation": ai_text,
        "statistics": {
            "max_amplitude": round(max(amplitudes), 4),
            "min_amplitude": round(min(amplitudes), 4),
            "mean_amplitude": round(avg, 4),
            "std_amplitude": round(float(np.std(amplitudes)), 4)
        }
    }

@app.get("/api/seismic/3d-cube/{well_id}")
async def get_3d_seismic_cube(well_id: str):
    """Returns 3D seismic amplitude cube for Three.js visualization."""
    nx, ny = 30, 30
    grid = []
    for i in range(nx):
        for j in range(ny):
            x = i / nx
            y = j / ny
            amp = (0.5 * math.sin(x * math.pi * 3) * math.cos(y * math.pi * 3) +
                   0.3 * math.exp(-((x-0.5)**2 + (y-0.5)**2) / 0.05) +
                   random.gauss(0, 0.05))
            grid.append({"x": i, "y": j, "amplitude": round(amp, 4)})

    return {"well_id": well_id, "nx": nx, "ny": ny, "grid": grid}

# ── Well Logs ──

@app.get("/api/well-logs/{well_id}")
async def get_well_logs(well_id: str):
    depths, gr, res, por, den = generate_well_log_data()
    return {
        "well_id": well_id,
        "depth_values": depths,
        "gamma_ray": gr,
        "resistivity": res,
        "porosity": por,
        "density": den,
        "intervals_count": len(depths)
    }

@app.post("/api/well-logs/analyze")
async def analyze_well_logs(req: WellLogAnalysisRequest):
    ai_analysis = await ai_analyze_well_logs(
        req.gamma_ray, req.resistivity, req.porosity, f"Well {req.well_id}"
    )
    sand_count = sum(1 for g in req.gamma_ray if g < 50)
    return {
        "well_id": req.well_id,
        "sand_intervals": sand_count,
        "net_gross_ratio": round(sand_count / len(req.gamma_ray), 3),
        "avg_porosity": round(sum(req.porosity) / len(req.porosity), 4),
        "ai_analysis": ai_analysis
    }

# ── Reservoir Model ──

@app.post("/api/reservoir/model")
async def build_reservoir_model(req: ReservoirModelRequest, db: AsyncSession = Depends(get_db)):
    grid = generate_3d_reservoir_grid(req.grid_size, req.grid_size, 8)
    ooip = calculate_oil_in_place(grid["mean_porosity"], grid["mean_saturation"])

    # Save to DB
    model_id = str(uuid4())
    if db is not None:
        try:
            await db.execute(text("""
                INSERT INTO reservoir_models (id, well_id, model_date, grid_data, oil_in_place_bbl, recovery_factor)
                VALUES (:id, :wid, :md, :gd, :ooip, :rf)
            """), {"id": model_id, "wid": req.well_id, "md": date.today().isoformat(),
                   "gd": json.dumps(grid), "ooip": ooip * 1e6, "rf": 0.35})
            await db.commit()
        except Exception as e:
            print(f"DB error during model insert: {e}")

    return {
        "model_id": model_id,
        "well_id": req.well_id,
        "grid": grid,
        "ooip_mmstb": ooip,
        "recoverable_mmstb": round(ooip * 0.35, 2),
        "recovery_factor": 0.35,
        "economic_indicators": {
            "npv_estimate_musd": round(ooip * 0.35 * 65 * 0.2, 1),
            "breakeven_price_bbl": round(random.uniform(28, 45), 2),
            "development_cost_musd": round(ooip * 0.35 * random.uniform(8, 15), 1)
        }
    }

@app.get("/api/reservoir/models/{well_id}")
async def get_reservoir_models(well_id: str, db: AsyncSession = Depends(get_db)):
    if db is None:
        return {"models": []}
    result = await db.execute(
        text("SELECT * FROM reservoir_models WHERE well_id = :wid ORDER BY model_date DESC LIMIT 5"),
        {"wid": well_id}
    )
    rows = result.mappings().all()
    return {"models": [dict(r) for r in rows]}

# ── Drilling Risk ──

@app.post("/api/drilling/risk")
async def assess_drilling_risk(req: DrillingRiskRequest):
    risks = calculate_drilling_risk(req.target_depth_m, req.mud_weight_ppg, req.pore_pressure_psi)
    ai_advice = await ai_drilling_risk_advice(risks, f"Well {req.well_id}", req.target_depth_m)

    overall = max(risks["kick_risk"], risks["blowout_risk"], risks["stuck_pipe_risk"])
    severity = "CRITICAL" if overall > 0.7 else "HIGH" if overall > 0.4 else "MODERATE" if overall > 0.2 else "LOW"

    return {
        "well_id": req.well_id,
        "target_depth_m": req.target_depth_m,
        "mud_weight_ppg": req.mud_weight_ppg,
        "risks": risks,
        "overall_risk_score": round(overall, 3),
        "severity": severity,
        "ai_mitigation_plan": ai_advice
    }

# ── Dashboard ──

@app.get("/api/dashboard/summary")
async def get_dashboard_summary(db: AsyncSession = Depends(get_db)):
    well_count = 5
    if db is not None:
        try:
            wells = await db.execute(text("SELECT COUNT(*) as c FROM wells"))
            well_count = wells.scalar()
        except Exception:
            pass

    # Generate KPIs
    return {
        "kpis": {
            "total_wells": well_count or 5,
            "active_wells": (well_count or 5) - 1,
            "total_ooip_mmstb": 847.3,
            "total_recoverable_mmstb": 296.6,
            "avg_well_depth_m": 3840,
            "avg_porosity_pct": 14.2,
            "seismic_surveys_processed": 23,
            "ai_interpretations_today": 7
        },
        "field_production": {
            "permian_basin_bopd": 45200,
            "eagle_ford_bopd": 18800,
            "dj_basin_bopd": 8200,
            "total_bopd": 72200
        },
        "recent_alerts": [
            {"type": "DHI Anomaly", "well": "Eagle Ford #1", "severity": "HIGH", "time": "2h ago"},
            {"type": "Overpressure Risk", "well": "Bone Spring #3", "severity": "CRITICAL", "time": "4h ago"},
            {"type": "New Reservoir Zone", "well": "Midland #12", "severity": "INFO", "time": "6h ago"},
        ]
    }

@app.get("/api/dashboard/production-history")
async def get_production_history():
    """Simulated production history for charts."""
    days = 90
    base_date = datetime.utcnow() - timedelta(days=days)
    history = []
    prod = 72000
    for i in range(days):
        prod = prod * (1 - random.uniform(0.001, 0.005)) + random.uniform(-500, 500)
        history.append({
            "date": (base_date + timedelta(days=i)).strftime("%Y-%m-%d"),
            "bopd": round(max(prod, 60000)),
            "water_cut": round(random.uniform(0.15, 0.35), 3),
            "gor": round(random.uniform(800, 1200))
        })
    return {"history": history}

# ── AI Chat ──

@app.post("/api/chat")
async def reservoir_chat(msg: ChatMessage):
    response = await ai_reservoir_chat(msg.message, msg.context)
    return {"response": response, "timestamp": datetime.utcnow().isoformat()}

# ── WebSocket for real-time data ──

@app.websocket("/ws/realtime")
async def websocket_realtime(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Stream live sensor data
            data = {
                "type": "sensor_update",
                "timestamp": datetime.utcnow().isoformat(),
                "wells": [
                    {
                        "well_id": f"well_{i}",
                        "bopd": round(random.uniform(800, 2500)),
                        "wc": round(random.uniform(0.1, 0.4), 3),
                        "thp_psi": round(random.uniform(300, 800)),
                        "bhp_psi": round(random.uniform(2000, 4500)),
                    }
                    for i in range(5)
                ]
            }
            await websocket.send_json(data)
            await asyncio.sleep(3)
    except WebSocketDisconnect:
        manager.disconnect(websocket)
