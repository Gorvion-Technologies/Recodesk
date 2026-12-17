import { apiClient } from './client';
import type { NonPaymentReason } from '../types';

export interface UpsertNonPaymentInput {
  customerId: string;
  year: number;
  month: number;
  reason: NonPaymentReason;
  note?: string;
  promisedToPayAt?: string;
}

export async function upsertNonPayment(input: UpsertNonPaymentInput) {
  const { data } = await apiClient.post('/non-payments', input);
  return data;
}

export async function deleteNonPayment(id: string): Promise<void> {
  await apiClient.delete(`/non-payments/${id}`);
}
