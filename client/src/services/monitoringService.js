import { apiClient } from './apiClient'

export async function getMonitoringHistory(params = {}) {
  const { data } = await apiClient.get('/monitoring/history', { params })
  return data
}
