import { apiClient } from './client';
import type {
  AdminDashboard,
  CollectorDashboard,
  DashboardParams,
  MonthlySeries,
  SupervisorDashboard,
} from '../types';

export async function fetchAdminDashboard(params: DashboardParams): Promise<AdminDashboard> {
  const { data } = await apiClient.get<AdminDashboard>('/dashboard/admin', { params });
  return data;
}

export async function fetchSupervisorDashboard(params: DashboardParams): Promise<SupervisorDashboard> {
  const { data } = await apiClient.get<SupervisorDashboard>('/dashboard/supervisor', { params });
  return data;
}

export async function fetchCollectorDashboard(params: DashboardParams): Promise<CollectorDashboard> {
  const { data } = await apiClient.get<CollectorDashboard>('/dashboard/collector', { params });
  return data;
}

export async function fetchAdminMonthly(months = 12): Promise<MonthlySeries> {
  const { data } = await apiClient.get<MonthlySeries>('/dashboard/admin/monthly', {
    params: { months },
  });
  return data;
}
