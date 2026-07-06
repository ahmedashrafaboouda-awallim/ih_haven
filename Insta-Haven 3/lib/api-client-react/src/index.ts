// React Query API client wrapper
// Provides hooks for making API requests with TanStack Query

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

// API client configuration
export const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001';

// Generic fetch wrapper
export async function apiFetch(endpoint: string, options: RequestInit = {}) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });

  if (!response.ok) {
    throw new Error(`API error: ${response.statusText}`);
  }

  return response.json();
}

// Hook wrapper for queries
export function useApiQuery<T>(
  key: (string | number)[],
  endpoint: string,
  options?: any
) {
  return useQuery<T>({
    queryKey: key,
    queryFn: () => apiFetch(endpoint),
    ...options,
  });
}

// Hook wrapper for mutations
export function useApiMutation<T>(
  mutationFn: (data: any) => Promise<T>,
  options?: any
) {
  const queryClient = useQueryClient();
  return useMutation<T, Error, any>({
    mutationFn,
    ...options,
  });
}

export default {
  apiFetch,
  useApiQuery,
  useApiMutation,
};
