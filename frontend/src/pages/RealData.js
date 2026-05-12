import React, { useState, useEffect, useRef } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, AreaChart, Area } from 'recharts';
import axios from 'axios';

const BASE = process.env.REACT_APP_API_URL || 'http://localhost:8001';
const api = axios.create({ baseURL: BASE, timeout: 60000 });

const CT = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'var(--bg-raised)', border: '1px solid var(--border)', padding: '7px 11px', borderRadius: 4, fontFamily: 'var(--font-mono)', fontSize: 10 }}>
      {label && <div style={{ color: 'var(--text-muted)' }}>{label}</div>}
      {payload.map((p, i) => <div key={i} style={{ color: p.color || 'var(--cyan)' }}>{p.name}: {typeof p.value === 'number' ? p.value.toLocaleString() : p.value}</div>)}
    </div>
  );
};

const StatusBadge = ({ status }) => {
  const colors = { online: 'var(--green)', limited: 'var(--amber)', upload_required: 'var(--cyan)', ready: 'var(--green)' };
  return (
    <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', padding: '2px 8px', borderRadius: 2,
      background: `${colors[status] || 'var(--cyan)'}18`,
      border: `1px solid ${colors[status] || 'var(--cyan)'}`,
      color: colors[status] || 'var(--cyan)' }}>
      ● {status.toUpperCase().replace('_', ' ')}
    </span>
  );
};

// ─── EIA PANEL ──────────────────────────────────────────────────────────────
function EIAPanel() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await api.get('/api/realdata/eia/dashboard');
      setData(r.data);
    } catch (e) {
      alert('EIA API error: ' + (e.response?.data?.detail || e.message));
    } finally { setLoading(false); }
  };

  const kpis = data?.kpis || {};
  const priceHistory = (data?.price_history || []).slice(0, 30).reverse();
  const basins = data?.basins || {};

  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4, padding: 20, marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700, letterSpacing: 2 }}>
            EIA LIVE DATA
          </div>
          <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginTop: 2 }}>
            U.S. ENERGY INFORMATION ADMINISTRATION · FREE · REAL-TIME
          </div>
        </div>
        <button onClick={load} disabled={loading}
          style={{ padding: '8px 20px', background: 'rgba(0,200,255,0.1)', border: '1px solid var(--cyan)',
            color: 'var(--cyan)', fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 600,
            letterSpacing: 1, cursor: 'pointer', borderRadius: 3 }}>
          {loading ? '◎ FETCHING...' : '◉ FETCH REAL DATA'}
        </button>
      </div>

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 16 }}>
            {[
              ['WTI PRICE', `$${kpis.wti_price_usd?.toFixed(2)}`, 'var(--gold)'],
              ['HENRY HUB', `$${kpis.henry_hub_mmbtu?.toFixed(2)}/MMBtu`, 'var(--cyan)'],
              ['PERMIAN BOPD', kpis.permian_production_bopd?.toLocaleString(), 'var(--green)'],
              ['PERMIAN RIGS', kpis.permian_rig_count, 'var(--amber)'],
            ].map(([l, v, c]) => (
              <div key={l} style={{ background: 'var(--bg-raised)', borderRadius: 4, padding: '10px', borderTop: `2px solid ${c}` }}>
                <div style={{ fontSize: 9, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginBottom: 4 }}>{l}</div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, color: c }}>{v}</div>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16 }}>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginBottom: 8 }}>
                REAL WTI PRICE — LAST 30 DAYS
              </div>
              <ResponsiveContainer width="100%" height={160}>
                <AreaChart data={priceHistory}>
                  <defs>
                    <linearGradient id="wtiGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f5a623" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#f5a623" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,200,255,0.05)" />
                  <XAxis dataKey="date" tick={{ fontSize: 9, fill: '#4a6278' }} tickFormatter={d => d?.slice(5)} interval={4} />
                  <YAxis tick={{ fontSize: 9, fill: '#4a6278' }} domain={['auto', 'auto']} />
                  <Tooltip content={<CT />} />
                  <Area type="monotone" dataKey="price_usd" stroke="#f5a623" fill="url(#wtiGrad)" strokeWidth={2} name="WTI ($/bbl)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginBottom: 8 }}>
                REAL PRODUCTION BY BASIN (BOPD)
              </div>
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={Object.entries(basins).map(([name, d]) => ({ name, bopd: d.oil_production_bopd || 0 }))} layout="vertical">
                  <XAxis type="number" tick={{ fontSize: 8, fill: '#4a6278' }} tickFormatter={v => (v/1000).toFixed(0) + 'k'} />
                  <YAxis dataKey="name" type="category" tick={{ fontSize: 9, fill: '#8ba8be' }} width={70} />
                  <Tooltip content={<CT />} />
                  <Bar dataKey="bopd" fill="#00c8ff" radius={2} name="BOPD" opacity={0.8} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div style={{ marginTop: 12, padding: '8px 12px', background: 'rgba(0,200,255,0.05)',
            border: '1px solid var(--border)', borderRadius: 4, fontFamily: 'var(--font-mono)', fontSize: 10,
            color: 'var(--text-muted)' }}>
            ◎ Data from: {data.source} · As of: {new Date(data.as_of).toLocaleString()}
          </div>
        </>
      )}

      {!data && (
        <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
          Click "FETCH REAL DATA" to load live EIA production and price data
        </div>
      )}
    </div>
  );
}

// ─── LAS UPLOAD PANEL ────────────────────────────────────────────────────────
function LASUploadPanel() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [kgsWells, setKgsWells] = useState([]);
  const [kgsCounty, setKgsCounty] = useState('ELLIS');
  const fileRef = useRef();

  const uploadLAS = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setLoading(true);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const r = await api.post('/api/realdata/las/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setResult(r.data);
    } catch (err) {
      alert('Upload error: ' + (err.response?.data?.detail || err.message));
    } finally { setLoading(false); }
  };

  const fetchKGSWells = async () => {
    setLoading(true);
    try {
      const r = await api.get(`/api/realdata/las/kgs-wells?county=${kgsCounty}`);
      setKgsWells(r.data.wells || []);
    } catch (e) {
      alert('KGS error: ' + e.message);
    } finally { setLoading(false); }
  };

  const downloadKGSWell = async (uwi) => {
    setLoading(true);
    try {
      const r = await api.get(`/api/realdata/las/kgs-download?uwi=${uwi}`);
      setResult(r.data);
    } catch (e) {
      alert('Download error: ' + e.message);
    } finally { setLoading(false); }
  };

  const logData = result?.log_data;
  const depth = logData?.depth || [];
  const chartData = depth.slice(0, 200).map((d, i) => ({
    depth: Math.round(d),
    gr: logData?.gamma_ray?.[i],
    rt: logData?.resistivity?.[i],
    rhob: logData?.density?.[i],
  }));

  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4, padding: 20, marginBottom: 16 }}>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700, letterSpacing: 2, marginBottom: 4 }}>
        REAL WELL LOGS — LAS FILES
      </div>
      <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginBottom: 16 }}>
        UPLOAD YOUR .LAS FILE OR DOWNLOAD FREE REAL LOGS FROM KANSAS KGS
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
        {/* Upload */}
        <div style={{ background: 'var(--bg-raised)', borderRadius: 4, padding: 14 }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginBottom: 10 }}>
            OPTION A — UPLOAD YOUR OWN .LAS FILE
          </div>
          <input ref={fileRef} type="file" accept=".las" onChange={uploadLAS} style={{ display: 'none' }} />
          <button onClick={() => fileRef.current.click()} disabled={loading}
            style={{ width: '100%', padding: '10px', background: 'rgba(0,200,255,0.08)',
              border: '1px solid var(--border)', color: 'var(--cyan)',
              fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 600,
              letterSpacing: 1, cursor: 'pointer', borderRadius: 3 }}>
            {loading ? '◎ PROCESSING...' : '▲ UPLOAD .LAS FILE'}
          </button>
          <div style={{ marginTop: 8, fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', lineHeight: 1.6 }}>
            Accepts: Standard LAS 2.0 format<br/>
            From: Texas RRC, Kansas KGS, Petrel exports, any source
          </div>
        </div>

        {/* KGS */}
        <div style={{ background: 'var(--bg-raised)', borderRadius: 4, padding: 14 }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginBottom: 10 }}>
            OPTION B — FREE KANSAS KGS WELL LOGS
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <select value={kgsCounty} onChange={e => setKgsCounty(e.target.value)}
              style={{ flex: 1, background: 'var(--bg-surface)', color: 'var(--text-primary)',
                border: '1px solid var(--border)', borderRadius: 4, padding: '6px 8px',
                fontFamily: 'var(--font-mono)', fontSize: 11 }}>
              {['ELLIS', 'RUSSELL', 'BARTON', 'STAFFORD', 'RENO', 'RICE', 'PAWNEE'].map(c => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <button onClick={fetchKGSWells} disabled={loading}
              style={{ padding: '6px 12px', background: 'rgba(0,200,255,0.1)',
                border: '1px solid var(--cyan)', color: 'var(--cyan)',
                fontFamily: 'var(--font-mono)', fontSize: 10, cursor: 'pointer', borderRadius: 3 }}>
              BROWSE
            </button>
          </div>
          {kgsWells.length > 0 && (
            <div style={{ maxHeight: 100, overflow: 'auto' }}>
              {kgsWells.map((w, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between',
                  padding: '4px 0', borderBottom: '1px solid var(--border)',
                  fontFamily: 'var(--font-mono)', fontSize: 10 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{w.uwi}</span>
                  <button onClick={() => downloadKGSWell(w.uwi)}
                    style={{ background: 'transparent', border: 'none',
                      color: 'var(--cyan)', cursor: 'pointer', fontSize: 10 }}>LOAD</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Results */}
      {result && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 14 }}>
            {[
              ['WELL', result.well_name || result.filename, 'var(--cyan)'],
              ['DATA POINTS', result.data_points?.toLocaleString(), 'var(--gold)'],
              ['FIELD', result.field || 'N/A', 'var(--green)'],
              ['CURVES', result.curves_found?.join(', ') || 'N/A', 'var(--purple)'],
            ].map(([l, v, c]) => (
              <div key={l} style={{ background: 'var(--bg-raised)', borderRadius: 4, padding: '8px 10px' }}>
                <div style={{ fontSize: 9, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginBottom: 3 }}>{l}</div>
                <div style={{ fontSize: 12, color: c, fontFamily: 'var(--font-display)', fontWeight: 600,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v}</div>
              </div>
            ))}
          </div>

          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginBottom: 8 }}>
            REAL WELL LOG DATA — {depth.length} DEPTH LEVELS
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            {[
              { key: 'gr', label: 'GR (API)', color: '#f5a623' },
              { key: 'rt', label: 'RT (Ω·m)', color: '#00c8ff' },
              { key: 'rhob', label: 'RHOB (g/cc)', color: '#a78bfa' },
            ].map(track => (
              <div key={track.key} style={{ flex: 1 }}>
                <div style={{ textAlign: 'center', fontSize: 9, fontFamily: 'var(--font-mono)',
                  color: 'var(--text-muted)', marginBottom: 4 }}>{track.label}</div>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={chartData} layout="vertical">
                    <XAxis type="number" tick={{ fontSize: 8, fill: '#4a6278' }} />
                    <YAxis dataKey="depth" type="number" reversed
                      tick={{ fontSize: 8, fill: '#4a6278' }} width={40} />
                    <Tooltip content={<CT />} />
                    <Line type="monotone" dataKey={track.key} stroke={track.color}
                      dot={false} strokeWidth={1.5} name={track.label} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── TEXAS RRC PANEL ─────────────────────────────────────────────────────────
function TexasRRCPanel() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('production');
  const prodRef = useRef();
  const wellRef = useRef();

  const upload = async (file, endpoint) => {
    if (!file) return;
    setLoading(true);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const r = await api.post(`/api/realdata/texas-rrc/${endpoint}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setResult(r.data);
    } catch (err) {
      alert('Upload error: ' + (err.response?.data?.detail || err.message));
    } finally { setLoading(false); }
  };

  const topProducers = (result?.top_producers || []).slice(0, 15);

  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4, padding: 20 }}>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700, letterSpacing: 2, marginBottom: 4 }}>
        TEXAS RRC REAL WELL DATA
      </div>
      <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginBottom: 16 }}>
        UPLOAD CSV FILES FROM TEXAS RAILROAD COMMISSION · REAL PRODUCTION DATA
      </div>

      {/* Download instructions */}
      <div style={{ background: 'rgba(0,200,255,0.05)', border: '1px solid var(--border)',
        borderRadius: 4, padding: 14, marginBottom: 16 }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--cyan)', marginBottom: 8, letterSpacing: 1 }}>
          ◉ HOW TO DOWNLOAD TEXAS RRC DATA (FREE)
        </div>
        <div style={{ fontSize: 11, lineHeight: 2, color: 'var(--text-secondary)' }}>
          <strong style={{ color: 'var(--gold)' }}>Step 1:</strong> Go to{' '}
          <a href="https://www.rrc.texas.gov/resource-center/research/data-sets-available-for-download/"
            target="_blank" rel="noreferrer" style={{ color: 'var(--cyan)' }}>
            rrc.texas.gov → Data Sets for Download
          </a><br/>
          <strong style={{ color: 'var(--gold)' }}>Step 2:</strong> Under <em>"Oil and Gas Production Data"</em> → click <strong>"Oil Gas Well Production Data"</strong><br/>
          <strong style={{ color: 'var(--gold)' }}>Step 3:</strong> Download <strong>ogprod.zip</strong> (~300MB) and extract <strong>ogprod.csv</strong><br/>
          <strong style={{ color: 'var(--gold)' }}>Step 4:</strong> Upload the CSV file below ↓<br/>
          <strong style={{ color: 'var(--gold)' }}>Optional:</strong> Also download <strong>well_master.zip</strong> for well locations
        </div>
      </div>

      {/* Upload buttons */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
        <div>
          <input ref={prodRef} type="file" accept=".csv,.txt"
            onChange={e => upload(e.target.files[0], 'upload-production')}
            style={{ display: 'none' }} />
          <button onClick={() => prodRef.current.click()} disabled={loading}
            style={{ width: '100%', padding: '10px', background: 'rgba(245,166,35,0.08)',
              border: '1px solid var(--gold)', color: 'var(--gold)',
              fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 600,
              letterSpacing: 1, cursor: 'pointer', borderRadius: 3 }}>
            {loading ? '◎ PROCESSING...' : '▲ UPLOAD ogprod.csv'}
          </button>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: 4 }}>
            Monthly oil/gas production by well
          </div>
        </div>
        <div>
          <input ref={wellRef} type="file" accept=".csv,.txt"
            onChange={e => upload(e.target.files[0], 'upload-wells')}
            style={{ display: 'none' }} />
          <button onClick={() => wellRef.current.click()} disabled={loading}
            style={{ width: '100%', padding: '10px', background: 'rgba(0,200,255,0.08)',
              border: '1px solid var(--border)', color: 'var(--text-secondary)',
              fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 600,
              letterSpacing: 1, cursor: 'pointer', borderRadius: 3 }}>
            ▲ UPLOAD well_master.csv
          </button>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: 4 }}>
            Well locations, formations, operators
          </div>
        </div>
      </div>

      {/* Results */}
      {result && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 16 }}>
            {[
              ['WELLS LOADED', result.wells_loaded?.toLocaleString(), 'var(--cyan)'],
              ['TOTAL OIL (bbl)', result.total_oil_bbl?.toLocaleString(), 'var(--gold)'],
              ['TOTAL GAS (MCF)', result.total_gas_mcf?.toLocaleString(), 'var(--green)'],
              ['COUNTIES', result.counties?.length, 'var(--purple)'],
            ].map(([l, v, c]) => (
              <div key={l} style={{ background: 'var(--bg-raised)', borderRadius: 4, padding: '10px', borderTop: `2px solid ${c}` }}>
                <div style={{ fontSize: 9, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginBottom: 4 }}>{l}</div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: c }}>{v}</div>
              </div>
            ))}
          </div>

          {topProducers.length > 0 && (
            <>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginBottom: 10 }}>
                TOP 15 REAL PRODUCING WELLS (REAL TEXAS DATA)
              </div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={topProducers.map(w => ({ name: w.well_name?.slice(0, 15), oil: w.oil_bbl, gas: w.gas_mcf / 6 }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,200,255,0.05)" />
                  <XAxis dataKey="name" tick={{ fontSize: 8, fill: '#4a6278' }} angle={-30} textAnchor="end" height={50} />
                  <YAxis tick={{ fontSize: 8, fill: '#4a6278' }} tickFormatter={v => (v/1000).toFixed(0) + 'k'} />
                  <Tooltip content={<CT />} />
                  <Bar dataKey="oil" fill="#f5a623" name="Oil (bbl)" radius={2} />
                  <Bar dataKey="gas" fill="#00c8ff" name="Gas/6 (MCF)" radius={2} opacity={0.7} />
                </BarChart>
              </ResponsiveContainer>

              <div style={{ marginTop: 14, overflow: 'auto', maxHeight: 200 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)' }}>
                      {['WELL NAME', 'OPERATOR', 'COUNTY', 'FIELD', 'OIL (bbl)', 'GAS (MCF)'].map(h => (
                        <th key={h} style={{ padding: '5px 8px', textAlign: 'left', fontSize: 9,
                          fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', letterSpacing: 1 }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {topProducers.map((w, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid rgba(0,200,255,0.05)' }}>
                        <td style={{ padding: '6px 8px', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--cyan)' }}>{w.well_name}</td>
                        <td style={{ padding: '6px 8px', fontSize: 10, color: 'var(--text-secondary)' }}>{w.operator?.slice(0, 20)}</td>
                        <td style={{ padding: '6px 8px', fontSize: 10, color: 'var(--text-muted)' }}>{w.county}</td>
                        <td style={{ padding: '6px 8px', fontSize: 10, color: 'var(--text-muted)' }}>{w.field?.slice(0, 15)}</td>
                        <td style={{ padding: '6px 8px', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--gold)' }}>{w.oil_bbl?.toLocaleString()}</td>
                        <td style={{ padding: '6px 8px', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--green)' }}>{w.gas_mcf?.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── STATUS PANEL ─────────────────────────────────────────────────────────────
function StatusPanel() {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    api.get('/api/realdata/status').then(r => setStatus(r.data)).catch(() => {});
  }, []);

  if (!status) return null;
  const sources = status.data_sources || {};

  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 4, padding: 16, marginBottom: 16 }}>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', marginBottom: 12, letterSpacing: 2 }}>
        DATA SOURCE STATUS
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
        {Object.entries(sources).map(([key, src]) => (
          <div key={key} style={{ background: 'var(--bg-raised)', borderRadius: 4, padding: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 11, fontWeight: 600, letterSpacing: 1 }}>
                {key.replace(/_/g, ' ').toUpperCase()}
              </span>
              <StatusBadge status={src.status} />
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.6 }}>{src.note}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function RealData() {
  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700, letterSpacing: 2 }}>
          REAL DATA INTEGRATION
        </h1>
        <p style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
          EIA LIVE PRICES · KANSAS LAS WELL LOGS · TEXAS RRC PRODUCTION DATA · REAL FIELD ANALYTICS
        </p>
      </div>

      <StatusPanel />
      <EIAPanel />
      <LASUploadPanel />
      <TexasRRCPanel />
    </div>
  );
}
