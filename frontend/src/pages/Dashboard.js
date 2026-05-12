import React, { useState, useEffect } from 'react';
import { AreaChart, Area, LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { getDashboardSummary, getProductionHistory } from '../utils/api';

const KPICard = ({ label, value, unit, color = 'var(--cyan)', delta }) => (
  <div style={{
    background: 'var(--bg-card)', border: '1px solid var(--border)',
    borderTop: `2px solid ${color}`, borderRadius: 4, padding: '16px 20px',
    animation: 'fadeInUp 0.4s ease'
  }}>
    <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', 
      letterSpacing: 2, marginBottom: 8 }}>{label}</div>
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
      <span style={{ fontSize: 28, fontFamily: 'var(--font-display)', fontWeight: 700, color }}>
        {typeof value === 'number' ? value.toLocaleString() : value}
      </span>
      {unit && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{unit}</span>}
    </div>
    {delta && (
      <div style={{ fontSize: 11, color: delta > 0 ? 'var(--green)' : 'var(--red)', marginTop: 4 }}>
        {delta > 0 ? '▲' : '▼'} {Math.abs(delta)}%
      </div>
    )}
  </div>
);

const AlertRow = ({ alert }) => {
  const colors = { HIGH: 'var(--amber)', CRITICAL: 'var(--red)', INFO: 'var(--cyan)' };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0',
      borderBottom: '1px solid var(--border)' }}>
      <span style={{ color: colors[alert.severity] || 'var(--cyan)', fontSize: 10,
        fontFamily: 'var(--font-mono)', minWidth: 70 }}>● {alert.severity}</span>
      <span style={{ flex: 1, fontSize: 13 }}>{alert.type}</span>
      <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{alert.well}</span>
      <span style={{ color: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}>
        {alert.time}
      </span>
    </div>
  );
};

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'var(--bg-raised)', border: '1px solid var(--border)',
      padding: '8px 12px', borderRadius: 4, fontFamily: 'var(--font-mono)', fontSize: 11 }}>
      <div style={{ color: 'var(--text-muted)' }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color }}>{p.name}: {typeof p.value === 'number' ? p.value.toLocaleString() : p.value}</div>
      ))}
    </div>
  );
};

export default function Dashboard({ wsData }) {
  const [summary, setSummary] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getDashboardSummary(), getProductionHistory()])
      .then(([s, h]) => {
        setSummary(s.data);
        setHistory(h.data.history.slice(-30));
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 400,
      fontFamily: 'var(--font-mono)', color: 'var(--cyan)' }}>
      ◎ LOADING FIELD DATA...
    </div>
  );

  const kpis = summary?.kpis || {};
  const prod = summary?.field_production || {};

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700,
          color: 'var(--text-primary)', letterSpacing: 2, marginBottom: 4 }}>
          FIELD OPERATIONS COMMAND
        </h1>
        <p style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
          PERMIAN BASIN · REAL-TIME RESERVOIR INTELLIGENCE
        </p>
      </div>

      {/* KPI Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 24 }}>
        <KPICard label="TOTAL WELLS" value={kpis.total_wells} unit="wells" color="var(--cyan)" delta={2} />
        <KPICard label="FIELD PRODUCTION" value={kpis.total_bopd || prod.total_bopd} unit="BOPD" color="var(--gold)" delta={1.4} />
        <KPICard label="TOTAL OOIP" value={kpis.total_ooip_mmstb} unit="MMSTB" color="var(--purple)" />
        <KPICard label="RECOVERABLE" value={kpis.total_recoverable_mmstb} unit="MMSTB" color="var(--green)" delta={0.8} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 24 }}>
        <KPICard label="AVG DEPTH" value={kpis.avg_well_depth_m?.toLocaleString()} unit="m" color="var(--cyan)" />
        <KPICard label="AVG POROSITY" value={kpis.avg_porosity_pct} unit="%" color="var(--amber)" />
        <KPICard label="SEISMIC SURVEYS" value={kpis.seismic_surveys_processed} color="var(--purple)" />
        <KPICard label="AI ANALYSES TODAY" value={kpis.ai_interpretations_today} color="var(--cyan)" delta={40} />
      </div>

      {/* Charts row */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16, marginBottom: 24 }}>
        {/* Production chart */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', 
          borderRadius: 4, padding: '20px' }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 600,
            letterSpacing: 2, color: 'var(--text-secondary)', marginBottom: 16 }}>
            30-DAY PRODUCTION HISTORY (BOPD)
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={history}>
              <defs>
                <linearGradient id="prodGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#00c8ff" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="#00c8ff" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,200,255,0.05)" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#4a6278', fontFamily: 'Share Tech Mono' }}
                tickFormatter={d => d.slice(5)} interval={5} />
              <YAxis tick={{ fontSize: 10, fill: '#4a6278', fontFamily: 'Share Tech Mono' }}
                tickFormatter={v => (v/1000).toFixed(0) + 'k'} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="bopd" stroke="#00c8ff" fill="url(#prodGrad)" 
                strokeWidth={2} name="BOPD" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Field breakdown */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', 
          borderRadius: 4, padding: '20px' }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 600,
            letterSpacing: 2, color: 'var(--text-secondary)', marginBottom: 16 }}>
            PRODUCTION BY FIELD
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={[
              { field: 'Permian', bopd: prod.permian_basin_bopd || 45200 },
              { field: 'Eagle Ford', bopd: prod.eagle_ford_bopd || 18800 },
              { field: 'DJ Basin', bopd: prod.dj_basin_bopd || 8200 },
            ]} layout="vertical">
              <XAxis type="number" tick={{ fontSize: 10, fill: '#4a6278', fontFamily: 'Share Tech Mono' }}
                tickFormatter={v => (v/1000).toFixed(0) + 'k'} />
              <YAxis dataKey="field" type="category" tick={{ fontSize: 11, fill: '#8ba8be' }} width={70} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="bopd" fill="#f5a623" radius={2} name="BOPD" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* Alerts */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', 
          borderRadius: 4, padding: '20px' }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 600,
            letterSpacing: 2, color: 'var(--text-secondary)', marginBottom: 16 }}>
            RECENT ALERTS
          </div>
          {(summary?.recent_alerts || []).map((a, i) => <AlertRow key={i} alert={a} />)}
        </div>

        {/* Live wells */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', 
          borderRadius: 4, padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 600,
              letterSpacing: 2, color: 'var(--text-secondary)' }}>LIVE WELL DATA</span>
            <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--green)' }}>
              ● STREAMING
            </span>
          </div>
          {(wsData?.wells || Array.from({length: 5}, (_, i) => ({
            well_id: `well_${i}`,
            bopd: Math.round(800 + Math.random() * 1700),
            wc: (0.1 + Math.random() * 0.3).toFixed(3),
            thp_psi: Math.round(300 + Math.random() * 500),
            bhp_psi: Math.round(2000 + Math.random() * 2500)
          }))).map((w, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between',
              padding: '8px 0', borderBottom: '1px solid var(--border)',
              fontFamily: 'var(--font-mono)', fontSize: 11 }}>
              <span style={{ color: 'var(--cyan)' }}>WELL-{String(i+1).padStart(3,'0')}</span>
              <span style={{ color: 'var(--gold)' }}>{w.bopd?.toLocaleString()} bopd</span>
              <span style={{ color: 'var(--text-muted)' }}>WC {w.wc}</span>
              <span style={{ color: 'var(--text-secondary)' }}>{w.bhp_psi} psi</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
