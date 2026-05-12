import React, { useState, useEffect, useRef, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Grid } from '@react-three/drei';
import * as THREE from 'three';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ScatterChart, Scatter, ZAxis } from 'recharts';
import { getWellLogs, analyzeWellLogs, buildReservoirModel, assessDrillingRisk, chatWithAI } from '../utils/api';

// ════════════════════════════════════════════════════════════════════
// WELL LOGS PAGE
// ════════════════════════════════════════════════════════════════════

const CT = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'var(--bg-raised)', border: '1px solid var(--border)',
      padding: '6px 10px', borderRadius: 4, fontFamily: 'var(--font-mono)', fontSize: 10 }}>
      <div style={{ color: 'var(--text-muted)' }}>Depth: {payload[0]?.payload?.depth?.toFixed(0)}m</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color }}>{p.name}: {typeof p.value === 'number' ? p.value.toFixed(2) : p.value}</div>
      ))}
    </div>
  );
};

export function WellLogs() {
  const [logs, setLogs] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [selectedWell, setSelectedWell] = useState('well_1');
  const [loading, setLoading] = useState(false);

  const wells = [
    { id: 'well_1', name: 'Eagle Ford #1' },
    { id: 'well_2', name: 'Wolfcamp A-7' },
    { id: 'well_3', name: 'Bone Spring #3' },
  ];

  useEffect(() => { loadLogs(); }, [selectedWell]);

  const loadLogs = async () => {
    try {
      const r = await getWellLogs(selectedWell);
      setLogs(r.data);
    } catch (e) { console.error(e); }
  };

  const runAnalysis = async () => {
    if (!logs) return;
    setLoading(true);
    try {
      const r = await analyzeWellLogs({
        well_id: selectedWell,
        gamma_ray: logs.gamma_ray,
        resistivity: logs.resistivity,
        porosity: logs.porosity,
        density: logs.density,
        depth_values: logs.depth_values
      });
      setAnalysis(r.data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const logData = logs ? logs.depth_values.map((d, i) => ({
    depth: d, gr: logs.gamma_ray[i], res: logs.resistivity[i],
    por: logs.porosity[i] * 100, den: logs.density[i]
  })) : [];

  const LogTrack = ({ dataKey, label, color, domain }) => (
    <div style={{ flex: 1, minWidth: 100 }}>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)',
        textAlign: 'center', marginBottom: 4, borderBottom: '1px solid var(--border)',
        paddingBottom: 4 }}>{label}</div>
      <ResponsiveContainer width="100%" height={400}>
        <LineChart data={logData} layout="vertical" margin={{ top: 0, right: 8, left: 8, bottom: 0 }}>
          <XAxis type="number" domain={domain} tick={{ fontSize: 9, fill: '#4a6278' }} />
          <YAxis dataKey="depth" type="number" reversed tick={{ fontSize: 9, fill: '#4a6278' }}
            tickFormatter={v => v.toFixed(0)} width={40} />
          <Tooltip content={<CT />} />
          <Line type="monotone" dataKey={dataKey} stroke={color} dot={false} strokeWidth={1.5} name={label} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700, letterSpacing: 2 }}>
          PETROPHYSICAL WELL LOGS
        </h1>
        <p style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
          GAMMA RAY · RESISTIVITY · POROSITY · DENSITY — AI LITHOLOGY INTERPRETATION
        </p>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 16, alignItems: 'center' }}>
        <select value={selectedWell} onChange={e => setSelectedWell(e.target.value)}
          style={{ background: 'var(--bg-raised)', color: 'var(--text-primary)',
            border: '1px solid var(--border)', borderRadius: 4, padding: '6px 10px',
            fontFamily: 'var(--font-mono)', fontSize: 11 }}>
          {wells.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
        <button onClick={runAnalysis} disabled={loading || !logs}
          style={{ padding: '6px 16px', background: 'rgba(0,200,255,0.1)',
            border: '1px solid var(--cyan)', color: 'var(--cyan)',
            fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 600,
            letterSpacing: 1, cursor: 'pointer', borderRadius: 3 }}>
          {loading ? '◎ ANALYZING...' : '◉ AI LITHOLOGY ANALYSIS'}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 16 }}>
        {/* Log Tracks */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)',
          borderRadius: 4, padding: '16px' }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 11, fontWeight: 600,
            letterSpacing: 2, color: 'var(--text-muted)', marginBottom: 12 }}>
            {logs ? `${logs.intervals_count} DEPTH LEVELS` : 'LOADING LOG DATA...'}
          </div>
          {logs && (
            <div style={{ display: 'flex', gap: 4 }}>
              <LogTrack dataKey="gr" label="GR (API)" color="#f5a623" domain={[0, 150]} />
              <LogTrack dataKey="res" label="RT (ohm-m)" color="#00c8ff" domain={[0, 100]} />
              <LogTrack dataKey="por" label="PHIE (%)" color="#00e676" domain={[0, 35]} />
              <LogTrack dataKey="den" label="RHOB (g/cc)" color="#a78bfa" domain={[2.0, 2.9]} />
            </div>
          )}
        </div>

        {/* AI Analysis */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)',
          borderRadius: 4, padding: '16px' }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 11, fontWeight: 600,
            letterSpacing: 2, color: 'var(--text-muted)', marginBottom: 12 }}>
            AI PETROPHYSICAL REPORT
          </div>

          {!analysis ? (
            <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11,
              textAlign: 'center', marginTop: 40 }}>
              Click AI Analysis to generate petrophysical interpretation
            </div>
          ) : (
            <div>
              {analysis.ai_analysis && Object.entries(analysis.ai_analysis).map(([k, v]) => (
                typeof v === 'string' && (
                  <div key={k} style={{ marginBottom: 12, padding: '10px',
                    background: 'var(--bg-raised)', borderRadius: 4,
                    borderLeft: '2px solid var(--gold)' }}>
                    <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)',
                      color: 'var(--text-muted)', marginBottom: 4 }}>
                      {k.replace(/_/g, ' ').toUpperCase()}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{v}</div>
                  </div>
                )
              ))}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12 }}>
                <div style={{ background: 'var(--bg-raised)', padding: '10px', borderRadius: 4, textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontFamily: 'var(--font-display)', color: 'var(--gold)' }}>
                    {analysis.sand_intervals}
                  </div>
                  <div style={{ fontSize: 9, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>SAND ZONES</div>
                </div>
                <div style={{ background: 'var(--bg-raised)', padding: '10px', borderRadius: 4, textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontFamily: 'var(--font-display)', color: 'var(--cyan)' }}>
                    {(analysis.avg_porosity * 100).toFixed(1)}%
                  </div>
                  <div style={{ fontSize: 9, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>AVG POROSITY</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// RESERVOIR MODEL PAGE — 3D GRID
// ════════════════════════════════════════════════════════════════════

function ReservoirGrid3D({ modelData }) {
  const groupRef = useRef();
  useFrame(state => {
    if (groupRef.current) groupRef.current.rotation.y += 0.003;
  });

  if (!modelData?.grid) return null;

  const { nx, ny, nz, porosity, saturation } = modelData.grid;
  const cells = [];

  for (let i = 0; i < nx; i += 2) {
    for (let j = 0; j < ny; j += 2) {
      for (let k = 0; k < nz; k += 1) {
        const idx = i * ny * nz + j * nz + k;
        const por = porosity[idx] || 0;
        const sat = saturation[idx] || 0;
        if (por > 0.1) {
          const r = sat * 0.9 + 0.1;
          const g = (1 - sat) * 0.4;
          const b = 0.05;
          cells.push({ x: i - nx/2, y: k - nz/2, z: j - ny/2, por, sat, r, g, b });
        }
      }
    }
  }

  return (
    <group ref={groupRef}>
      {cells.map((c, i) => (
        <mesh key={i} position={[c.x, c.y, c.z]}>
          <boxGeometry args={[1.8, 0.8, 1.8]} />
          <meshStandardMaterial color={new THREE.Color(c.r, c.g, c.b)} 
            transparent opacity={0.7 + c.por * 0.3} />
        </mesh>
      ))}
    </group>
  );
}

export function ReservoirModel() {
  const [model, setModel] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedWell, setSelectedWell] = useState('well_1');
  const wells = [
    { id: 'well_1', name: 'Eagle Ford #1' },
    { id: 'well_2', name: 'Wolfcamp A-7' },
    { id: 'well_3', name: 'Bone Spring #3' },
  ];

  const buildModel = async () => {
    setLoading(true);
    try {
      const r = await buildReservoirModel({ well_id: selectedWell, grid_size: 18 });
      setModel(r.data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const Metric = ({ label, value, unit, color }) => (
    <div style={{ background: 'var(--bg-raised)', borderRadius: 4, padding: '12px 14px',
      borderLeft: `2px solid ${color}` }}>
      <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginBottom: 4 }}>{label}</div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color }}>
        {value} <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{unit}</span>
      </div>
    </div>
  );

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700, letterSpacing: 2 }}>
          3D RESERVOIR MODEL
        </h1>
        <p style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
          VOLUMETRIC ANALYSIS · OOIP ESTIMATION · RECOVERY FACTOR MODELING
        </p>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 20, alignItems: 'center' }}>
        <select value={selectedWell} onChange={e => setSelectedWell(e.target.value)}
          style={{ background: 'var(--bg-raised)', color: 'var(--text-primary)',
            border: '1px solid var(--border)', borderRadius: 4, padding: '6px 10px',
            fontFamily: 'var(--font-mono)', fontSize: 11 }}>
          {wells.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
        <button onClick={buildModel} disabled={loading}
          style={{ padding: '6px 20px', background: 'rgba(0,200,255,0.1)',
            border: '1px solid var(--cyan)', color: 'var(--cyan)',
            fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 600,
            letterSpacing: 1, cursor: 'pointer', borderRadius: 3 }}>
          {loading ? '◎ BUILDING MODEL...' : '⬡ BUILD 3D MODEL'}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: 16 }}>
        {/* 3D canvas */}
        <div style={{ background: 'var(--bg-deep)', border: '1px solid var(--border)',
          borderRadius: 4, height: 520 }}>
          {model ? (
            <Canvas camera={{ position: [20, 12, 20], fov: 50 }} style={{ background: '#040609' }}>
              <Suspense fallback={null}>
                <ambientLight intensity={0.4} />
                <pointLight position={[20, 20, 20]} intensity={1} color="#f5a623" />
                <pointLight position={[-20, -20, -20]} intensity={0.4} color="#00c8ff" />
                <fog attach="fog" args={['#040609', 30, 60]} />
                <Grid infiniteGrid fadeDistance={40} cellColor="#0d2030" sectionColor="#0a3040" />
                <ReservoirGrid3D modelData={model} />
                <OrbitControls />
              </Suspense>
            </Canvas>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', height: '100%', gap: 12 }}>
              <div style={{ fontSize: 48, color: 'var(--border)' }}>⬡</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>
                BUILD A 3D RESERVOIR MODEL TO VISUALIZE
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                POROSITY · SATURATION · PERMEABILITY
              </div>
            </div>
          )}
        </div>

        {/* Results */}
        <div>
          {model ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Metric label="ORIGINAL OIL IN PLACE" value={model.ooip_mmstb} unit="MMSTB" color="var(--gold)" />
              <Metric label="RECOVERABLE RESERVES" value={model.recoverable_mmstb} unit="MMSTB" color="var(--green)" />
              <Metric label="RECOVERY FACTOR" value={`${(model.recovery_factor * 100).toFixed(0)}%`} unit="" color="var(--cyan)" />
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4, padding: '14px' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginBottom: 10 }}>
                  ECONOMIC INDICATORS
                </div>
                {model.economic_indicators && Object.entries(model.economic_indicators).map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between',
                    padding: '6px 0', borderBottom: '1px solid var(--border)',
                    fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                    <span style={{ color: 'var(--text-muted)' }}>{k.replace(/_/g, ' ').toUpperCase()}</span>
                    <span style={{ color: 'var(--cyan)' }}>{typeof v === 'number' ? v.toLocaleString() : v}</span>
                  </div>
                ))}
              </div>
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4, padding: '14px' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginBottom: 8 }}>
                  GRID STATISTICS
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  {[
                    ['MEAN POROSITY', `${(model.grid?.mean_porosity * 100).toFixed(1)}%`],
                    ['MEAN SATURATION', `${(model.grid?.mean_saturation * 100).toFixed(1)}%`],
                    ['GRID CELLS', `${model.grid?.nx * model.grid?.ny * model.grid?.nz}`],
                  ].map(([l, v]) => (
                    <div key={l} style={{ background: 'var(--bg-raised)', padding: '8px', borderRadius: 3, textAlign: 'center' }}>
                      <div style={{ fontSize: 14, fontFamily: 'var(--font-display)', color: 'var(--text-primary)' }}>{v}</div>
                      <div style={{ fontSize: 9, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{l}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4,
              padding: '30px', textAlign: 'center', color: 'var(--text-muted)',
              fontFamily: 'var(--font-mono)', fontSize: 12 }}>
              Select a well and build the 3D model to see OOIP estimates and economic indicators.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// DRILLING RISK PAGE
// ════════════════════════════════════════════════════════════════════

export function DrillingRisk() {
  const [form, setForm] = useState({ well_id: 'well_3', target_depth_m: 4200, mud_weight_ppg: 12.5 });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const assess = async () => {
    setLoading(true);
    try {
      const r = await assessDrillingRisk(form);
      setResult(r.data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const RiskGauge = ({ label, value, color }) => (
    <div style={{ background: 'var(--bg-raised)', borderRadius: 4, padding: '12px', textAlign: 'center' }}>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginBottom: 8 }}>{label}</div>
      <div style={{ position: 'relative', height: 8, background: '#1a2a3a', borderRadius: 4, marginBottom: 6 }}>
        <div style={{ position: 'absolute', top: 0, left: 0, height: '100%',
          width: `${value * 100}%`, background: color, borderRadius: 4, transition: 'width 1s' }} />
      </div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color }}>
        {(value * 100).toFixed(1)}%
      </div>
    </div>
  );

  const sevColor = { CRITICAL: 'var(--red)', HIGH: 'var(--amber)', MODERATE: 'var(--gold)', LOW: 'var(--green)' };

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700, letterSpacing: 2 }}>
          DRILLING RISK ASSESSMENT
        </h1>
        <p style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
          AI-POWERED KICK / BLOWOUT / STUCK PIPE / LOST CIRCULATION PREDICTION
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 16 }}>
        {/* Form */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4, padding: '20px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: 2,
            color: 'var(--text-muted)', marginBottom: 16 }}>WELL PARAMETERS</div>

          {[
            { key: 'well_id', label: 'WELL ID', type: 'text' },
            { key: 'target_depth_m', label: 'TARGET DEPTH (m)', type: 'number' },
            { key: 'mud_weight_ppg', label: 'MUD WEIGHT (ppg)', type: 'number', step: 0.1 },
          ].map(f => (
            <div key={f.key} style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 10, fontFamily: 'var(--font-mono)',
                color: 'var(--text-muted)', marginBottom: 5, letterSpacing: 1 }}>{f.label}</label>
              <input type={f.type} value={form[f.key]} step={f.step}
                onChange={e => setForm(p => ({ ...p, [f.key]: f.type === 'number' ? parseFloat(e.target.value) : e.target.value }))}
                style={{ width: '100%', background: 'var(--bg-raised)', color: 'var(--text-primary)',
                  border: '1px solid var(--border)', borderRadius: 4, padding: '7px 10px',
                  fontFamily: 'var(--font-mono)', fontSize: 12 }} />
            </div>
          ))}

          <button onClick={assess} disabled={loading} style={{
            width: '100%', padding: '10px', marginTop: 8,
            background: loading ? 'var(--bg-raised)' : 'rgba(255,71,87,0.1)',
            border: '1px solid ' + (loading ? 'var(--border)' : 'var(--red)'),
            color: loading ? 'var(--text-muted)' : 'var(--red)',
            fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 600,
            letterSpacing: 2, cursor: loading ? 'wait' : 'pointer', borderRadius: 3
          }}>
            {loading ? '◎ ANALYZING RISKS...' : '⚠ ASSESS RISKS'}
          </button>
        </div>

        {/* Results */}
        <div>
          {result ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Severity banner */}
              <div style={{ background: 'rgba(255,71,87,0.08)', border: `1px solid ${sevColor[result.severity]}`,
                borderRadius: 4, padding: '14px 20px', display: 'flex', justifyContent: 'space-between',
                alignItems: 'center' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)' }}>
                    OVERALL RISK LEVEL
                  </div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700,
                    color: sevColor[result.severity], letterSpacing: 3 }}>
                    {result.severity}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)' }}>RISK SCORE</div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 26, color: sevColor[result.severity] }}>
                    {(result.overall_risk_score * 100).toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* Risk gauges */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                <RiskGauge label="KICK RISK" value={result.risks?.kick_risk} 
                  color={result.risks?.kick_risk > 0.5 ? 'var(--red)' : 'var(--amber)'} />
                <RiskGauge label="BLOWOUT RISK" value={result.risks?.blowout_risk} 
                  color={result.risks?.blowout_risk > 0.3 ? 'var(--red)' : 'var(--amber)'} />
                <RiskGauge label="STUCK PIPE" value={result.risks?.stuck_pipe_risk} 
                  color={result.risks?.stuck_pipe_risk > 0.5 ? 'var(--amber)' : 'var(--green)'} />
                <RiskGauge label="LOST CIRC." value={result.risks?.lost_circulation_risk} 
                  color={result.risks?.lost_circulation_risk > 0.5 ? 'var(--red)' : 'var(--amber)'} />
              </div>

              {/* Pore pressure info */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4, padding: '12px' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>FORMATION PRESSURE</div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, color: 'var(--gold)' }}>
                    {result.risks?.formation_pressure_psi?.toFixed(0)} <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>psi</span>
                  </div>
                </div>
                <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4, padding: '12px' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>OVERBALANCE</div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 20,
                    color: result.risks?.overbalance_psi > 0 ? 'var(--green)' : 'var(--red)' }}>
                    {result.risks?.overbalance_psi?.toFixed(0)} <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>psi</span>
                  </div>
                </div>
              </div>

              {/* AI mitigation */}
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4, padding: '16px',
                borderLeft: '2px solid var(--red)' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginBottom: 10 }}>
                  AI MITIGATION PLAN
                </div>
                <div style={{ fontSize: 12, lineHeight: 1.8, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
                  {result.ai_mitigation_plan}
                </div>
              </div>
            </div>
          ) : (
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4,
              height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexDirection: 'column', gap: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
              <span style={{ fontSize: 40 }}>⚠</span>
              <span style={{ fontSize: 12 }}>Configure parameters and run risk assessment</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// AI ASSISTANT PAGE
// ════════════════════════════════════════════════════════════════════

export function AIAssistant() {
  const [messages, setMessages] = useState([
    { role: 'assistant', content: 'Welcome to RESI AI — your expert reservoir engineering assistant. Ask me about seismic interpretation, petrophysics, reservoir simulation, EOR methods, or any drilling engineering question.' }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const chatRef = useRef();

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [messages]);

  const send = async () => {
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setLoading(true);

    try {
      const r = await chatWithAI(userMsg);
      setMessages(prev => [...prev, { role: 'assistant', content: r.data.response }]);
    } catch (e) {
      setMessages(prev => [...prev, { role: 'assistant', content: '⚠ Error: Could not connect to AI. Check your API key.' }]);
    } finally {
      setLoading(false);
    }
  };

  const suggestions = [
    'What are the best EOR methods for a carbonate reservoir?',
    'Explain AVO analysis for gas sands',
    'How do I calculate Sw from resistivity logs?',
    'What causes stuck pipe and how to prevent it?',
  ];

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700, letterSpacing: 2 }}>
          RESI AI ASSISTANT
        </h1>
        <p style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
          EXPERT RESERVOIR ENGINEER · POWERED BY CLAUDE · 24/7 TECHNICAL SUPPORT
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 240px', gap: 16, height: 600 }}>
        {/* Chat */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4,
          display: 'flex', flexDirection: 'column' }}>
          {/* Messages */}
          <div ref={chatRef} style={{ flex: 1, overflow: 'auto', padding: '20px',
            display: 'flex', flexDirection: 'column', gap: 16 }}>
            {messages.map((m, i) => (
              <div key={i} style={{ display: 'flex', gap: 12,
                justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                {m.role === 'assistant' && (
                  <div style={{ width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
                    background: 'rgba(0,200,255,0.15)', border: '1px solid var(--cyan)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--cyan)' }}>◎</div>
                )}
                <div style={{
                  maxWidth: '75%', padding: '10px 14px', borderRadius: 6, fontSize: 13,
                  lineHeight: 1.7, whiteSpace: 'pre-wrap',
                  background: m.role === 'user' ? 'rgba(0,200,255,0.08)' : 'var(--bg-raised)',
                  border: '1px solid ' + (m.role === 'user' ? 'rgba(0,200,255,0.2)' : 'var(--border)'),
                  color: 'var(--text-secondary)',
                  borderBottomRightRadius: m.role === 'user' ? 2 : 6,
                  borderBottomLeftRadius: m.role === 'assistant' ? 2 : 6,
                }}>
                  {m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div style={{ display: 'flex', gap: 12 }}>
                <div style={{ width: 32, height: 32, borderRadius: '50%',
                  background: 'rgba(0,200,255,0.15)', border: '1px solid var(--cyan)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontFamily: 'var(--font-mono)', color: 'var(--cyan)' }}>◎</div>
                <div style={{ padding: '10px 14px', background: 'var(--bg-raised)',
                  border: '1px solid var(--border)', borderRadius: 6,
                  fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--cyan)' }}>
                  analyzing<span className="blink">_</span>
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)',
            display: 'flex', gap: 10 }}>
            <input value={input} onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
              placeholder="Ask a reservoir engineering question..."
              style={{ flex: 1, background: 'var(--bg-raised)', color: 'var(--text-primary)',
                border: '1px solid var(--border)', borderRadius: 4, padding: '8px 12px',
                fontFamily: 'var(--font-body)', fontSize: 13 }} />
            <button onClick={send} disabled={loading || !input.trim()}
              style={{ padding: '8px 16px', background: 'rgba(0,200,255,0.1)',
                border: '1px solid var(--cyan)', color: 'var(--cyan)',
                fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 12,
                letterSpacing: 1, cursor: 'pointer', borderRadius: 3 }}>SEND</button>
          </div>
        </div>

        {/* Suggestions */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4, padding: '16px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: 2,
            color: 'var(--text-muted)', marginBottom: 12 }}>QUICK QUESTIONS</div>
          {suggestions.map((s, i) => (
            <button key={i} onClick={() => setInput(s)}
              style={{ width: '100%', marginBottom: 8, padding: '10px', textAlign: 'left',
                background: 'var(--bg-raised)', border: '1px solid var(--border)',
                color: 'var(--text-secondary)', fontSize: 12, cursor: 'pointer',
                borderRadius: 4, lineHeight: 1.4,
                fontFamily: 'var(--font-body)' }}>
              {s}
            </button>
          ))}
          <div style={{ marginTop: 20, padding: '12px', background: 'rgba(0,200,255,0.05)',
            border: '1px solid var(--border)', borderRadius: 4 }}>
            <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginBottom: 6 }}>
              CAPABILITIES
            </div>
            {['Seismic interpretation', 'Petrophysics & LAS', 'Reservoir simulation', 'EOR design', 'Drilling engineering', 'Well completions', 'Economic modeling'].map(c => (
              <div key={c} style={{ fontSize: 11, color: 'var(--cyan-dim)', padding: '3px 0',
                fontFamily: 'var(--font-mono)' }}>◎ {c}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default WellLogs;
