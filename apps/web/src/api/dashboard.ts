import { apiClient } from './client';
import type { AdminDashboard, CollectorDashboard, SupervisorDashboard } from '../types';

export async function fetchAdminDashboard(): Promise<AdminDashboard> {
  const { data } = await apiClient.get<AdminDashboard>('/dashboard/admin');
  return data;
}

export async function fetchSupervisorDashboard(): Promise<SupervisorDashboard> {
  const { data } = await apiClient.get<SupervisorDashboard>('/dashboard/supervisor');
  return data;
}

export async function fetchCollectorDashboard(): Promise<CollectorDashboard> {
  const { data } = await apiClient.get<CollectorDashboard>('/dashboard/collector');
  return data;
}
