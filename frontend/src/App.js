import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, NavLink } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import SeismicAnalysis from './pages/SeismicAnalysis';
import { WellLogs, ReservoirModel, DrillingRisk, AIAssistant } from './pages/OtherPages';
import RealData from './pages/RealData';

const NAV_ITEMS = [
  { path: '/', label: 'DASHBOARD', icon: '◈' },
  { path: '/seismic', label: 'SEISMIC 3D', icon: '◉' },
  { path: '/well-logs', label: 'WELL LOGS', icon: '▦' },
  { path: '/reservoir', label: 'RESERVOIR MODEL', icon: '⬡' },
  { path: '/drilling', label: 'DRILLING RISK', icon: '⚠' },
  { path: '/realdata', label: 'REAL DATA', icon: '◍' },
  { path: '/ai', label: 'AI ASSISTANT', icon: '◎' },
];

export default function App() {
  const [time, setTime] = useState(new Date());
  const [wsData, setWsData] = useState(null);

  useEffect(() => { const t = setInterval(() => setTime(new Date()), 1000); return () => clearInterval(t); }, []);

  useEffect(() => {
    const wsUrl = (process.env.REACT_APP_WS_URL || 'ws://localhost:8001').replace('http', 'ws');
    try {
      const ws = new WebSocket(`${wsUrl}/ws/realtime`);
      ws.onmessage = (e) => { try { setWsData(JSON.parse(e.data)); } catch { } };
      ws.onerror = () => { };
      return () => ws.close();
    } catch { }
  }, []);

  return (
    <Router>
      <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg-void)' }}>
        <aside style={{ width: 220, flexShrink: 0, background: 'var(--bg-deep)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', position: 'fixed', top: 0, left: 0, height: '100vh', zIndex: 100 }}>
          <div style={{ padding: '24px 20px 16px', borderBottom: '1px solid var(--border)' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: 'var(--cyan)', letterSpacing: 3 }}>⬡ RESI</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: 2, marginTop: 2 }}>RESERVOIR INTELLIGENCE</div>
          </div>
          <nav style={{ flex: 1, padding: '12px 0' }}>
            {NAV_ITEMS.map(item => (
              <NavLink key={item.path} to={item.path} end={item.path === '/'}
                style={({ isActive }) => ({ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px', textDecoration: 'none', fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 600, letterSpacing: 1.5, color: isActive ? 'var(--cyan)' : 'var(--text-secondary)', background: isActive ? 'rgba(0,200,255,0.06)' : 'transparent', borderLeft: isActive ? '2px solid var(--cyan)' : '2px solid transparent', transition: 'all 0.2s' })}>
                <span style={{ fontSize: 16 }}>{item.icon}</span>{item.label}
              </NavLink>
            ))}
          </nav>
          <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border)', fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span>SYSTEM</span><span style={{ color: 'var(--green)' }}>● ONLINE</span>
            </div>
            <div>{time.toLocaleTimeString('en-US', { hour12: false })} UTC</div>
          </div>
        </aside>
        <main style={{ marginLeft: 220, flex: 1, minHeight: '100vh', background: 'var(--bg-surface)', overflow: 'auto' }}>
          <header style={{ height: 52, borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px', background: 'var(--bg-deep)', position: 'sticky', top: 0, zIndex: 50 }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>PERMIAN BASIN · FIELD: ACTIVE · 5 WELLS</div>
            <div style={{ display: 'flex', gap: 20 }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gold)' }}>▲ WTI $78.24/bbl</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--green)' }}>● 72,200 BOPD</span>
            </div>
          </header>
          <div style={{ padding: '24px' }}>
            <Routes>
              <Route path="/" element={<Dashboard wsData={wsData} />} />
              <Route path="/seismic" element={<SeismicAnalysis />} />
              <Route path="/well-logs" element={<WellLogs />} />
              <Route path="/reservoir" element={<ReservoirModel />} />
              <Route path="/drilling" element={<DrillingRisk />} />
              <Route path="/realdata" element={<RealData />} />
              <Route path="/ai" element={<AIAssistant />} />
            </Routes>
          </div>
        </main>
      </div>
    </Router>
  );
}
