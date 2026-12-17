import { apiClient } from './client';
import type { CollectionRecord, CustomerSummary, Product } from '../types';

export interface CreateCustomerInput {
  customerName: string;
  mobileNumber: string;
  address: string;
  loanAccountNumber: string;
  originalLoanAmount: number;
  installmentAmount: number;
  tenureMonths?: number;
  product: Product;
  location?: string;
  remarks?: string;
  collectorId?: string;
}

export interface CustomerDetail extends CustomerSummary {
  collections: (CollectionRecord & {
    collectedBy: { id: string; fullName: string; role: 'ADMIN' | 'SUPERVISOR' | 'COLLECTOR' };
  })[];
}

export interface CustomerFilters {
  search?: string;
  product?: Product;
  location?: string;
}

export async function listCustomers(filters: CustomerFilters = {}): Promise<CustomerSummary[]> {
  const params: Record<string, string> = {};
  if (filters.search) params.search = filters.search;
  if (filters.product) params.product = filters.product;
  if (filters.location) params.location = filters.location;
  const { data } = await apiClient.get<CustomerSummary[]>('/customers', {
    params: Object.keys(params).length ? params : undefined,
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
