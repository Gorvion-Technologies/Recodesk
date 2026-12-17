import { apiClient } from './client';
import type { CollectionRecord, CollectionStatus, PaymentMode } from '../types';

export interface CreateCollectionInput {
  customerId: string;
  amount: number;
  paymentMode: PaymentMode;
  remarks?: string;
  screenshot?: File;
}

export interface CollectionFilters {
  customerId?: string;
  status?: CollectionStatus;
  supervisorId?: string;
  collectorId?: string;
  from?: string;
  to?: string;
}

export async function listCollections(filters: CollectionFilters = {}): Promise<CollectionRecord[]> {
  const params: Record<string, string> = {};
  if (filters.customerId) params.customerId = filters.customerId;
  if (filters.status) params.status = filters.status;
  if (filters.supervisorId) params.supervisorId = filters.supervisorId;
  if (filters.collectorId) params.collectorId = filters.collectorId;
  if (filters.from) params.from = filters.from;
  if (filters.to) params.to = filters.to;
  const { data } = await apiClient.get<CollectionRecord[]>('/collections', {
    params: Object.keys(params).length ? params : undefined,
  });
  return data;
}

export async function createCollection(input: CreateCollectionInput): Promise<CollectionRecord> {
  const form = new FormData();
  form.append('customerId', input.customerId);
  form.append('amount', String(input.amount));
  form.append('paymentMode', input.paymentMode);
  if (input.remarks) form.append('remarks', input.remarks);
  if (input.screenshot) form.append('screenshot', input.screenshot);

  const { data } = await apiClient.post<CollectionRecord>('/collections', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function approveCollection(id: string, note?: string): Promise<CollectionRecord> {
  const { data } = await apiClient.patch<CollectionRecord>(`/collections/${id}/approve`, { note });
  return data;
}

export async function rejectCollection(id: string, note?: string): Promise<CollectionRecord> {
  const { data } = await apiClient.patch<CollectionRecord>(`/collections/${id}/reject`, { note });
  return data;
}
