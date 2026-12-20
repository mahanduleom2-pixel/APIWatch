import { apiClient } from './apiClient'

export async function listApis() {
  const { data } = await apiClient.get('/apis')
  return data.data
}

export async function createApi(payload) {
  const { data } = await apiClient.post('/apis', payload)
  return data.data
}

export async function updateApi(id, payload) {
  const { data } = await apiClient.put(`/apis/${id}`, payload)
  return data.data
}

export async function deleteApi(id) {
  const { data } = await apiClient.delete(`/apis/${id}`)
  return data
}

export async function runManualCheck(id) {
  const { data } = await apiClient.post(`/apis/${id}/check`)
  return data.data
}
