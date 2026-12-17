import { apiClient } from './client';

export type ExportFormat = 'csv' | 'pdf';

/**
 * Download a server-generated export (CSV or PDF) for an endpoint, honoring the
 * caller's filters. The auth token is attached by the apiClient interceptor.
 */
export async function downloadExport(
  path: string,
  params: object,
  format: ExportFormat,
  filename: string
): Promise<void> {
  const res = await apiClient.get(path, {
    params: { ...params, format },
    responseType: 'blob',
  });

  const blob = new Blob([res.data as BlobPart], {
    type: format === 'pdf' ? 'application/pdf' : 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
