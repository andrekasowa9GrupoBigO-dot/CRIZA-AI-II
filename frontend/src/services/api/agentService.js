import { apiRequest } from './apiClient.js';

export function getHealth() {
  return apiRequest('/api/health', { method: 'GET' });
}

export function getAgents() {
  return apiRequest('/api/agents', { method: 'GET' });
}
