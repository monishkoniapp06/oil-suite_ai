import React, { useState, useRef, useEffect, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Text, Grid } from '@react-three/drei';
import * as THREE from 'three';
import { analyzeSeismic, get3DSeismicCube } from '../utils/api';

// ─── 3D: Seismic Amplitude Cube ───────────────────────────────────────────────

function SeismicCube({ gridData }) {
  const meshRef = useRef();
  const pointsRef = useRef();

  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.1) * 0.05;
    }
  });

  if (!gridData?.grid) return null;

  const points = [];
  const colors = [];

  gridData.grid.forEach(cell => {
    points.push(cell.x - gridData.nx / 2, cell.amplitude * 8, cell.y - gridData.ny / 2);
    const normalized = (cell.amplitude + 1) / 2;
    // Color: blue (low) → cyan (mid) → gold (high amplitude = DHI)
    if (normalized < 0.5) {
      colors.push(0, normalized * 2, normalized * 2 + 0.3);
    } else {
      colors.push((normalized - 0.5) * 2 * 0.96, (1 - (normalized - 0.5) * 2) * 0.65, 0.09);
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  return (
    <group ref={meshRef}>
      <points ref={pointsRef} geometry={geometry}>
        <pointsMaterial size={0.4} vertexColors opacity={0.9} transparent />
      </points>
      {/* Bright spot markers */}
      {gridData.grid.filter(c => c.amplitude > 0.5).slice(0, 5).map((c, i) => (
        <mesh key={i} position={[c.x - gridData.nx/2, c.amplitude * 8 + 1, c.y - gridData.ny/2]}>
          <sphereGeometry args={[0.4, 8, 8]} />
          <meshBasicMaterial color="#f5a623" />
        </mesh>
      ))}
    </group>
  );
}

function SeismicWaveform({ amplitudes, depths }) {
  const lineRef = useRef();

  const points = (amplitudes || []).map((a, i) => 
    new THREE.Vector3(a * 15, -i * 0.15 + 10, 0)
  );

  if (points.length < 2) return null;

  const geometry = new THREE.BufferGeometry().setFromPoints(points);

  return (
    <line ref={lineRef} geometry={geometry}>
      <lineBasicMaterial color="#00c8ff" linewidth={2} />
    </line>
  );
}

function SceneSetup({ cubeData, waveformData }) {
  return (
    <>
      <ambientLight intensity={0.3} />
      <pointLight position={[20, 20, 20]} intensity={1} color="#00c8ff" />
      <pointLight position={[-20, -10, -20]} intensity={0.5} color="#f5a623" />
      <fog attach="fog" args={['#040609', 30, 80]} />
      <Grid infiniteGrid fadeDistance={50} cellColor="#0d2030" sectionColor="#0a3040" />
      <SeismicCube gridData={cubeData} />
      {waveformData && <SeismicWaveform amplitudes={waveformData.amplitude_values?.slice(0, 100)} />}
      <OrbitControls enablePan enableZoom autoRotate autoRotateSpeed={0.3} maxDistance={60} />
    </>
  );
}

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────

export default function SeismicAnalysis() {
  const [cubeData, setCubeData] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedWell, setSelectedWell] = useState('well_1');
  const [question, setQuestion] = useState('');
  const [activeView, setActiveView] = useState('3d');

  const wells = [
    { id: 'well_1', name: 'Eagle Ford #1' },
    { id: 'well_2', name: 'Wolfcamp A-7' },
    { id: 'well_3', name: 'Bone Spring #3' },
    { id: 'well_4', name: 'Midland #12' },
  ];

  useEffect(() => {
    loadCubeData();
  }, [selectedWell]);

  const loadCubeData = async () => {
    try {
      const r = await get3DSeismicCube(selectedWell);
      setCubeData(r.data);
    } catch (e) { console.error(e); }
  };

  const runAnalysis = async () => {
    setLoading(true);
    try {
      const r = await analyzeSeismic({
        well_id: selectedWell,
        survey_date: new Date().toISOString().slice(0, 10),
        question: question || null
      });
      setAnalysis(r.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const Section = ({ label }) => (
    <div style={{ fontFamily: 'var(--font-display)', fontSize: 11, fontWeight: 600,
      letterSpacing: 2, color: 'var(--text-muted)', marginBottom: 12, marginTop: 20 }}>
      {label}
    </div>
  );

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700,
          letterSpacing: 2, marginBottom: 4 }}>SEISMIC ANALYSIS</h1>
        <p style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
          3D AMPLITUDE INTERPRETATION · DHI DETECTION · AI GEOLOGICAL ANALYSIS
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: 16 }}>
        {/* 3D Viewport */}
        <div style={{ background: 'var(--bg-deep)', border: '1px solid var(--border)',
          borderRadius: 4, overflow: 'hidden' }}>
          {/* Toolbar */}
          <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', gap: 12 }}>
            <select value={selectedWell} onChange={e => setSelectedWell(e.target.value)}
              style={{ background: 'var(--bg-raised)', color: 'var(--text-primary)',
                border: '1px solid var(--border)', borderRadius: 4, padding: '4px 8px',
                fontFamily: 'var(--font-mono)', fontSize: 11 }}>
              {wells.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            {['3d', 'amplitude', 'section'].map(v => (
              <button key={v} onClick={() => setActiveView(v)}
                style={{ background: activeView === v ? 'rgba(0,200,255,0.15)' : 'transparent',
                  border: '1px solid ' + (activeView === v ? 'var(--cyan)' : 'var(--border)'),
                  color: activeView === v ? 'var(--cyan)' : 'var(--text-muted)',
                  padding: '4px 10px', borderRadius: 3, cursor: 'pointer',
                  fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: 1 }}>
                {v.toUpperCase()}
              </button>
            ))}
            <span style={{ marginLeft: 'auto', fontSize: 10, fontFamily: 'var(--font-mono)',
              color: 'var(--gold)' }}>
              {cubeData ? `${cubeData.nx * cubeData.ny} TRACES LOADED` : 'LOADING...'}
            </span>
          </div>

          {/* Canvas */}
          <div style={{ height: 500, position: 'relative' }}>
            {activeView === '3d' && (
              <Canvas
                camera={{ position: [25, 15, 25], fov: 55 }}
                style={{ background: '#040609', width: '100%', height: '100%' }}
                gl={{ antialias: true, alpha: false }}
                onCreated={({ gl }) => { gl.setClearColor('#040609'); }}
              >
                <Suspense fallback={
                  <mesh>
                    <boxGeometry args={[1,1,1]} />
                    <meshBasicMaterial color="#00c8ff" wireframe />
                  </mesh>
                }>
                  <SceneSetup cubeData={cubeData} waveformData={analysis} />
                </Suspense>
              </Canvas>
            )}
            {activeView === '3d' && !cubeData && (
              <div style={{ position: 'absolute', top: '50%', left: '50%',
                transform: 'translate(-50%,-50%)', fontFamily: 'var(--font-mono)',
                fontSize: 12, color: 'var(--text-muted)', pointerEvents: 'none' }}>
                ◎ LOADING SEISMIC DATA...
              </div>
            )}

            {activeView === 'amplitude' && analysis && (
              <div style={{ padding: 20, height: '100%', overflow: 'auto' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--cyan)',
                  marginBottom: 12 }}>AMPLITUDE STATISTICS</div>
                {Object.entries(analysis.statistics || {}).map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between',
                    padding: '6px 0', borderBottom: '1px solid var(--border)',
                    fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                    <span style={{ color: 'var(--text-muted)' }}>{k.replace(/_/g, ' ').toUpperCase()}</span>
                    <span style={{ color: 'var(--gold)' }}>{typeof v === 'number' ? v.toFixed(4) : v}</span>
                  </div>
                ))}
                <div style={{ marginTop: 20 }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--cyan)', marginBottom: 8 }}>
                    DHI BRIGHT SPOTS: {analysis.dhi_count}
                  </div>
                  {(analysis.bright_spots || []).slice(0, 5).map(([depth, amp], i) => (
                    <div key={i} style={{ display: 'flex', gap: 16,
                      padding: '4px 0', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                      <span style={{ color: 'var(--text-muted)' }}>DEPTH {depth?.toFixed(0)}m</span>
                      <span style={{ color: 'var(--gold)' }}>AMP {amp?.toFixed(4)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeView === 'section' && !analysis && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center',
                height: '100%', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)',
                flexDirection: 'column', gap: 8 }}>
                <span style={{ fontSize: 32 }}>◎</span>
                RUN ANALYSIS TO VIEW SEISMIC SECTION
              </div>
            )}
            {activeView === 'section' && analysis && (
              <div style={{ padding: 20, height: '100%', overflow: 'auto' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11,
                  color: 'var(--cyan)', marginBottom: 16 }}>SEISMIC SECTION — AMPLITUDE vs DEPTH</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {(analysis.amplitude_values || []).slice(0, 80).map((amp, i) => {
                    const depth = analysis.depth_values?.[i] ?? i * 50;
                    const w = Math.abs(amp) * 120;
                    const isHigh = amp > (analysis.statistics?.mean_amplitude ?? 0) * 1.5;
                    return (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8,
                        fontFamily: 'var(--font-mono)', fontSize: 9 }}>
                        <span style={{ color: 'var(--text-muted)', width: 48, flexShrink: 0,
                          textAlign: 'right' }}>{depth.toFixed(0)}m</span>
                        <div style={{ position: 'relative', width: 240, height: 6 }}>
                          <div style={{
                            position: 'absolute',
                            left: amp >= 0 ? '50%' : `calc(50% - ${w}px)`,
                            width: w + 'px',
                            height: '100%',
                            background: isHigh ? 'var(--gold)' : 'var(--cyan)',
                            opacity: 0.8,
                            borderRadius: 2
                          }} />
                          <div style={{ position: 'absolute', left: '50%', top: 0,
                            width: 1, height: '100%', background: 'var(--border)' }} />
                        </div>
                        <span style={{ color: isHigh ? 'var(--gold)' : 'var(--text-muted)', width: 50 }}>
                          {amp.toFixed(3)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Overlay legend */}
            <div style={{ position: 'absolute', bottom: 12, left: 12, 
              background: 'rgba(4,6,9,0.8)', border: '1px solid var(--border)',
              borderRadius: 4, padding: '8px 12px', fontFamily: 'var(--font-mono)', fontSize: 10 }}>
              <div style={{ color: 'var(--gold)', marginBottom: 4 }}>● HIGH AMP (DHI)</div>
              <div style={{ color: 'var(--cyan)', marginBottom: 4 }}>● MEDIUM AMP</div>
              <div style={{ color: '#1a3a4a' }}>● LOW AMP</div>
            </div>
          </div>
        </div>

        {/* Analysis Panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Controls */}
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)',
            borderRadius: 4, padding: '16px' }}>
            <Section label="AI SEISMIC INTERPRETATION" />
            <textarea value={question} onChange={e => setQuestion(e.target.value)}
              placeholder="Ask the AI: 'What is the DHI significance at 2500m?' or leave blank for full analysis..."
              rows={3} style={{
                width: '100%', background: 'var(--bg-raised)', color: 'var(--text-primary)',
                border: '1px solid var(--border)', borderRadius: 4, padding: '8px 10px',
                fontFamily: 'var(--font-mono)', fontSize: 11, resize: 'none',
                marginBottom: 10
              }} />
            <button onClick={runAnalysis} disabled={loading}
              style={{ width: '100%', padding: '10px', background: loading ? 'var(--bg-raised)' : 'rgba(0,200,255,0.1)',
                border: '1px solid ' + (loading ? 'var(--border)' : 'var(--cyan)'),
                color: loading ? 'var(--text-muted)' : 'var(--cyan)',
                fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 600,
                letterSpacing: 2, cursor: loading ? 'wait' : 'pointer', borderRadius: 3 }}>
              {loading ? '◎ ANALYZING...' : '◉ RUN AI ANALYSIS'}
            </button>
          </div>

          {/* Results */}
          {analysis && (
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)',
              borderRadius: 4, padding: '16px', flex: 1 }}>
              <Section label="ANALYSIS RESULTS" />
              
              {/* Confidence */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6,
                  fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                  <span style={{ color: 'var(--text-muted)' }}>CONFIDENCE SCORE</span>
                  <span style={{ color: 'var(--cyan)' }}>
                    {(analysis.confidence_score * 100).toFixed(1)}%
                  </span>
                </div>
                <div style={{ height: 4, background: 'var(--bg-raised)', borderRadius: 2 }}>
                  <div style={{ height: '100%', width: `${analysis.confidence_score * 100}%`,
                    background: 'var(--cyan)', borderRadius: 2, transition: 'width 1s' }} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                <div style={{ flex: 1, background: 'var(--bg-raised)', borderRadius: 4,
                  padding: '10px', textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontFamily: 'var(--font-display)', fontWeight: 700,
                    color: 'var(--gold)' }}>{analysis.dhi_count}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    BRIGHT SPOTS
                  </div>
                </div>
                <div style={{ flex: 1, background: 'var(--bg-raised)', borderRadius: 4,
                  padding: '10px', textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontFamily: 'var(--font-display)', fontWeight: 700,
                    color: 'var(--cyan)' }}>{analysis.statistics?.max_amplitude?.toFixed(2)}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    MAX AMP
                  </div>
                </div>
              </div>

              {/* AI text */}
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7,
                fontFamily: 'var(--font-body)', maxHeight: 300, overflow: 'auto',
                padding: '12px', background: 'var(--bg-raised)', borderRadius: 4,
                borderLeft: '2px solid var(--cyan)' }}>
                {analysis.ai_interpretation}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
