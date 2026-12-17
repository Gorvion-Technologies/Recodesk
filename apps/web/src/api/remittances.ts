import { apiClient } from './client';
import type { Remittance, RemittanceStatus, RemittanceSummary } from '../types';

export interface RemittanceFilters {
  collectorId?: string;
  supervisorId?: string;
  status?: RemittanceStatus;
  from?: string;
  to?: string;
  year?: number;
  month?: number;
}

export async function listRemittances(filters: RemittanceFilters = {}): Promise<Remittance[]> {
  const { data } = await apiClient.get<Remittance[]>('/remittances', { params: filters });
  return data;
}

export async function fetchRemittanceSummary(
  filters: RemittanceFilters = {}
): Promise<RemittanceSummary> {
  const { data } = await apiClient.get<RemittanceSummary>('/remittances/summary', {
    params: filters,
  });
  return data;
}

export interface CreateRemittanceInput {
  collectorId: string;
  collectedAmount: number;
  handedOverAmount: number;
  remittedAt?: string;
  note?: string;
}

export async function createRemittance(input: CreateRemittanceInput): Promise<Remittance> {
  const { data } = await apiClient.post<Remittance>('/remittances', input);
  return data;
}

export async function recoverRemittance(id: string, note?: string): Promise<Remittance> {
  const { data } = await apiClient.patch<Remittance>(`/remittances/${id}/recover`, { note });
  return data;
}
