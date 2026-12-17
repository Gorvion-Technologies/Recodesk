import { apiClient } from './client';
import type { Role, User } from '../types';

export interface CreateUserInput {
  username: string;
  password: string;
  fullName: string;
  role: 'SUPERVISOR' | 'COLLECTOR';
  supervisorId?: string;
}

export async function listUsers(role?: Role): Promise<User[]> {
  const { data } = await apiClient.get<User[]>('/users', {
    params: role ? { role } : undefined,
  });
  return data;
}

export async function createUser(input: CreateUserInput): Promise<User> {
  const { data } = await apiClient.post<User>('/users', input);
  return data;
}

export async function deleteUser(id: string): Promise<void> {
  await apiClient.delete(`/users/${id}`);
}

// Move a collector to a different supervisor (their customers move along too).
export async function reassignSupervisor(collectorId: string, supervisorId: string): Promise<User> {
  const { data } = await apiClient.patch<User>(`/users/${collectorId}/supervisor`, { supervisorId });
  return data;
}
