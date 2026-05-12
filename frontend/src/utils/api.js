import axios from 'axios';

const BASE = process.env.REACT_APP_API_URL || 'http://localhost:8001';

export const api = axios.create({ baseURL: BASE, timeout: 60000 });

export const getWells = () => api.get('/api/wells');
export const createWell = (data) => api.post('/api/wells', data);
export const analyzeSeismic = (data) => api.post('/api/seismic/analyze', data);
export const get3DSeismicCube = (wellId) => api.get(`/api/seismic/3d-cube/${wellId}`);
export const getWellLogs = (wellId) => api.get(`/api/well-logs/${wellId}`);
export const analyzeWellLogs = (data) => api.post('/api/well-logs/analyze', data);
export const buildReservoirModel = (data) => api.post('/api/reservoir/model', data);
export const assessDrillingRisk = (data) => api.post('/api/drilling/risk', data);
export const getDashboardSummary = () => api.get('/api/dashboard/summary');
export const getProductionHistory = () => api.get('/api/dashboard/production-history');
export const chatWithAI = (message, context) => api.post('/api/chat', { message, context });
