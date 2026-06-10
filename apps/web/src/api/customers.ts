import { apiClient } from './client';
import type { CollectionRecord, CustomerSummary } from '../types';

export interface CreateCustomerInput {
  customerName: string;
  mobileNumber: string;
  address: string;
  loanAccountNumber: string;
  originalLoanAmount: number;
  remarks?: string;
  supervisorId?: string;
}

export interface CustomerDetail extends CustomerSummary {
  collections: (CollectionRecord & {
    collectedBy: { id: string; fullName: string; role: 'ADMIN' | 'SUPERVISOR' | 'COLLECTOR' };
  })[];
}

export async function listCustomers(search?: string): Promise<CustomerSummary[]> {
  const { data } = await apiClient.get<CustomerSummary[]>('/customers', {
    params: search ? { search } : undefined,
  });
  return data;
}

export async function getCustomer(id: string): Promise<CustomerDetail> {
  const { data } = await apiClient.get<CustomerDetail>(`/customers/${id}`);
  return data;
}

export async function createCustomer(input: CreateCustomerInput): Promise<CustomerSummary> {
  const { data } = await apiClient.post<CustomerSummary>('/customers', input);
  return data;
}

export async function assignSupervisor(customerId: string, supervisorId: string) {
  const { data } = await apiClient.patch(`/customers/${customerId}/assign-supervisor`, {
    supervisorId,
  });
  return data;
}

export async function assignCollector(customerId: string, collectorId: string) {
  const { data } = await apiClient.patch(`/customers/${customerId}/assign-collector`, {
    collectorId,
  });
  return data;
}
