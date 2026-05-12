-- ═══════════════════════════════════════════════════════════════
-- OIL & GAS AI SUITE — DATABASE INITIALIZATION
-- ═══════════════════════════════════════════════════════════════

-- ─── PROJECT 1: RESERVOIR INTELLIGENCE ──────────────────────────

CREATE TABLE IF NOT EXISTS wells (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    well_name VARCHAR(100) NOT NULL,
    field_name VARCHAR(100) NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    depth_m DOUBLE PRECISION NOT NULL,
    status VARCHAR(50) DEFAULT 'active',
    formation VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS seismic_surveys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    well_id UUID REFERENCES wells(id),
    survey_date DATE NOT NULL,
    amplitude_data JSONB,
    velocity_model JSONB,
    interpreted_horizons JSONB,
    ai_interpretation TEXT,
    confidence_score DOUBLE PRECISION,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS well_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    well_id UUID REFERENCES wells(id),
    log_date DATE NOT NULL,
    gamma_ray DOUBLE PRECISION[],
    resistivity DOUBLE PRECISION[],
    porosity DOUBLE PRECISION[],
    density DOUBLE PRECISION[],
    depth_values DOUBLE PRECISION[],
    ai_lithology JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reservoir_models (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    well_id UUID REFERENCES wells(id),
    model_date DATE NOT NULL,
    grid_data JSONB,
    porosity_3d JSONB,
    permeability_3d JSONB,
    saturation_3d JSONB,
    oil_in_place_bbl DOUBLE PRECISION,
    recovery_factor DOUBLE PRECISION,
    ai_recommendations TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS drilling_risks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    well_id UUID REFERENCES wells(id),
    risk_date TIMESTAMPTZ DEFAULT NOW(),
    blowout_risk DOUBLE PRECISION,
    stuck_pipe_risk DOUBLE PRECISION,
    lost_circulation_risk DOUBLE PRECISION,
    kick_risk DOUBLE PRECISION,
    risk_factors JSONB,
    ai_mitigation TEXT,
    severity VARCHAR(20)
);

-- ─── PROJECT 2: PREDICTIVE MAINTENANCE ──────────────────────────

CREATE TABLE IF NOT EXISTS equipment (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_tag VARCHAR(100) UNIQUE NOT NULL,
    equipment_type VARCHAR(100) NOT NULL,
    manufacturer VARCHAR(100),
    model VARCHAR(100),
    installation_date DATE,
    location_name VARCHAR(100),
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    status VARCHAR(50) DEFAULT 'operational',
    criticality VARCHAR(20) DEFAULT 'medium',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sensor_readings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    equipment_id UUID REFERENCES equipment(id),
    timestamp TIMESTAMPTZ DEFAULT NOW(),
    temperature_c DOUBLE PRECISION,
    vibration_hz DOUBLE PRECISION,
    pressure_bar DOUBLE PRECISION,
    rpm DOUBLE PRECISION,
    current_amps DOUBLE PRECISION,
    oil_viscosity DOUBLE PRECISION,
    noise_db DOUBLE PRECISION,
    anomaly_score DOUBLE PRECISION DEFAULT 0.0
);

CREATE TABLE IF NOT EXISTS maintenance_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    equipment_id UUID REFERENCES equipment(id),
    alert_type VARCHAR(100) NOT NULL,
    severity VARCHAR(20) NOT NULL,
    predicted_failure_date DATE,
    confidence DOUBLE PRECISION,
    ai_diagnosis TEXT,
    recommended_actions JSONB,
    status VARCHAR(50) DEFAULT 'open',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS maintenance_work_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_id UUID REFERENCES maintenance_alerts(id),
    equipment_id UUID REFERENCES equipment(id),
    work_type VARCHAR(100),
    priority VARCHAR(20),
    assigned_to VARCHAR(100),
    scheduled_date DATE,
    completed_date DATE,
    labor_hours DOUBLE PRECISION,
    parts_used JSONB,
    cost_usd DOUBLE PRECISION,
    notes TEXT,
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS digital_twin_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    equipment_id UUID REFERENCES equipment(id),
    snapshot_time TIMESTAMPTZ DEFAULT NOW(),
    health_score DOUBLE PRECISION,
    rul_days INTEGER,
    component_states JSONB,
    wear_analysis JSONB,
    thermal_map JSONB
);

-- ─── PROJECT 3: EMISSIONS INTELLIGENCE ──────────────────────────

CREATE TABLE IF NOT EXISTS facilities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    facility_name VARCHAR(100) NOT NULL,
    operator VARCHAR(100),
    facility_type VARCHAR(100),
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    region VARCHAR(100),
    country VARCHAR(100) DEFAULT 'USA',
    production_bopd DOUBLE PRECISION,
    status VARCHAR(50) DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emission_readings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    facility_id UUID REFERENCES facilities(id),
    reading_time TIMESTAMPTZ DEFAULT NOW(),
    methane_ppm DOUBLE PRECISION,
    co2_tonnes_day DOUBLE PRECISION,
    voc_kg_hr DOUBLE PRECISION,
    nox_kg_hr DOUBLE PRECISION,
    flare_volume_mcf DOUBLE PRECISION,
    source_type VARCHAR(100),
    detection_method VARCHAR(100),
    anomaly_detected BOOLEAN DEFAULT FALSE,
    anomaly_score DOUBLE PRECISION DEFAULT 0.0
);

CREATE TABLE IF NOT EXISTS flare_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    facility_id UUID REFERENCES facilities(id),
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ,
    duration_hours DOUBLE PRECISION,
    volume_mcf DOUBLE PRECISION,
    co2_equivalent_tonnes DOUBLE PRECISION,
    cause VARCHAR(200),
    regulatory_reportable BOOLEAN DEFAULT FALSE,
    satellite_detected BOOLEAN DEFAULT FALSE,
    satellite_image_url TEXT,
    ai_analysis TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS carbon_credits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    facility_id UUID REFERENCES facilities(id),
    credit_date DATE NOT NULL,
    credit_type VARCHAR(100),
    quantity_tonnes DOUBLE PRECISION,
    price_per_tonne_usd DOUBLE PRECISION,
    total_value_usd DOUBLE PRECISION,
    registry VARCHAR(100),
    status VARCHAR(50) DEFAULT 'pending',
    ai_optimization TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS esg_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    facility_id UUID REFERENCES facilities(id),
    report_period VARCHAR(50),
    scope1_tonnes DOUBLE PRECISION,
    scope2_tonnes DOUBLE PRECISION,
    scope3_tonnes DOUBLE PRECISION,
    intensity_co2_per_boe DOUBLE PRECISION,
    reduction_vs_baseline DOUBLE PRECISION,
    compliance_status VARCHAR(50),
    ai_narrative TEXT,
    report_data JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── SEED DATA ────────────────────────────────────────────────────

INSERT INTO wells (well_name, field_name, latitude, longitude, depth_m, status, formation) VALUES
('Eagle Ford #1', 'Permian Basin', 31.5, -102.3, 4200, 'active', 'Eagle Ford Shale'),
('Wolfcamp A-7', 'Permian Basin', 31.8, -102.1, 3800, 'active', 'Wolfcamp'),
('Bone Spring #3', 'Delaware Basin', 31.2, -103.5, 5100, 'drilling', 'Bone Spring'),
('Midland #12', 'Midland Basin', 32.0, -101.9, 3200, 'active', 'Spraberry'),
('DJ Basin #5', 'Denver-Julesburg', 40.2, -104.8, 2900, 'active', 'Niobrara');

INSERT INTO equipment (asset_tag, equipment_type, manufacturer, model, installation_date, location_name, latitude, longitude, criticality) VALUES
('PUMP-001', 'Centrifugal Pump', 'Flowserve', 'PVDF-8x6', '2020-03-15', 'Permian Basin Station A', 31.5, -102.3, 'high'),
('COMP-002', 'Gas Compressor', 'Ariel', 'JGK-4', '2019-07-20', 'Permian Basin Station A', 31.5, -102.3, 'critical'),
('TURB-003', 'Gas Turbine', 'GE', 'LM2500+', '2018-11-10', 'Midland Processing', 32.0, -101.9, 'critical'),
('SEP-004', 'Separator Vessel', 'Exterran', 'HPS-2400', '2021-01-05', 'Delaware Basin', 31.2, -103.5, 'high'),
('HEAT-005', 'Heat Exchanger', 'Chart Industries', 'BAHX-3', '2022-06-30', 'DJ Basin', 40.2, -104.8, 'medium'),
('PUMP-006', 'Injection Pump', 'Gardner Denver', 'PD-3000', '2020-09-12', 'Eagle Ford', 29.5, -97.8, 'high');

INSERT INTO facilities (facility_name, operator, facility_type, latitude, longitude, region, production_bopd) VALUES
('Permian A Processing', 'XYZ Energy Corp', 'Processing Plant', 31.5, -102.3, 'Permian Basin', 45000),
('Delaware Compressor Station', 'XYZ Energy Corp', 'Compression', 31.2, -103.5, 'Delaware Basin', 22000),
('Eagle Ford Terminal', 'ABC Petroleum', 'Terminal', 29.5, -97.8, 'Eagle Ford', 18500),
('DJ Basin Facility', 'Rocky Mtn Oil', 'Well Pad', 40.2, -104.8, 'DJ Basin', 8200),
('Midland Gathering Hub', 'XYZ Energy Corp', 'Gathering', 32.0, -101.9, 'Permian Basin', 31000);
