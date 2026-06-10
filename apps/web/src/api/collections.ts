import { apiClient } from './client';
import type { CollectionRecord, PaymentMode } from '../types';

export interface CreateCollectionInput {
  customerId: string;
  amount: number;
  paymentMode: PaymentMode;
  remarks?: string;
  screenshot?: File;
}

export async function listCollections(customerId?: string): Promise<CollectionRecord[]> {
  const { data } = await apiClient.get<CollectionRecord[]>('/collections', {
    params: customerId ? { customerId } : undefined,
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
