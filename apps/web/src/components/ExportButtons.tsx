import { useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import type { ExportFormat } from '../api/export';
import { apiErrorMessage } from '../api/client';

interface Props {
  onExport: (format: ExportFormat) => Promise<void>;
  disabled?: boolean;
}

export function ExportButtons({ onExport, disabled }: Props) {
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (format: ExportFormat) => {
    setBusy(format);
    setError(null);
    try {
      await onExport(format);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const base =
    'inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium shadow-sm transition-colors disabled:opacity-60';

  return (
    <div className="flex items-center gap-2">
      {error && <span className="text-xs text-red-600">{error}</span>}
      <button
        type="button"
        onClick={() => run('csv')}
        disabled={disabled || busy !== null}
        className={`${base} border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100`}
        title="Export as CSV"
      >
        <FileSpreadsheet size={15} />
        {busy === 'csv' ? 'Exporting…' : 'CSV'}
      </button>
      <button
        type="button"
        onClick={() => run('pdf')}
        disabled={disabled || busy !== null}
        className={`${base} border-red-200 bg-red-50 text-red-700 hover:bg-red-100`}
        title="Export as PDF"
      >
        <FileText size={15} />
        {busy === 'pdf' ? 'Exporting…' : 'PDF'}
      </button>
    </div>
  );
}
