import { apiClient } from './client';
import type {
  AdminDashboard,
  CollectorDashboard,
  DashboardRange,
  MonthlySeries,
  SupervisorDashboard,
} from '../types';

export async function fetchAdminDashboard(range: DashboardRange): Promise<AdminDashboard> {
  const { data } = await apiClient.get<AdminDashboard>('/dashboard/admin', {
    params: { range },
  });
  return data;
}

export async function fetchSupervisorDashboard(range: DashboardRange): Promise<SupervisorDashboard> {
  const { data } = await apiClient.get<SupervisorDashboard>('/dashboard/supervisor', {
    params: { range },
  });
  return data;
}

export async function fetchCollectorDashboard(range: DashboardRange): Promise<CollectorDashboard> {
  const { data } = await apiClient.get<CollectorDashboard>('/dashboard/collector', {
    params: { range },
  });
  return data;
}

export async function fetchAdminMonthly(months = 12): Promise<MonthlySeries> {
  const { data } = await apiClient.get<MonthlySeries>('/dashboard/admin/monthly', {
    params: { months },
  });
  return data;
}
