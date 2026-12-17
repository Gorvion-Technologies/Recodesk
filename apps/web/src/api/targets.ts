import { apiClient } from './client';
import type { BreakdownResponse, MonthFilter, PerformanceResponse } from '../types';

export interface PerformanceFilters extends MonthFilter {
  collectorId?: string;
  supervisorId?: string;
}

export async function fetchPerformance(filters: PerformanceFilters): Promise<PerformanceResponse> {
  const { data } = await apiClient.get<PerformanceResponse>('/targets/performance', {
    params: filters,
  });
  return data;
}

export async function fetchBreakdown(
  collectorId: string,
  month: MonthFilter
): Promise<BreakdownResponse> {
  const { data } = await apiClient.get<BreakdownResponse>('/targets/breakdown', {
    params: { collectorId, ...month },
  });
  return data;
}

export interface PlanDueInput {
  customerId: string;
  expectedAmount: number;
  note?: string;
}

export interface SavePlanInput extends MonthFilter {
  collectorId: string;
  dues: PlanDueInput[];
}

// "Assign collection": set/adjust the expected amount for each of a collector's
// customers for the month. The collector's target is the sum of these.
export async function savePlan(input: SavePlanInput): Promise<{ ok: boolean; count: number }> {
  const { data } = await apiClient.post<{ ok: boolean; count: number }>('/targets/plan', input);
  return data;
}
