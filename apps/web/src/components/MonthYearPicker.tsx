import { Calendar } from 'lucide-react';
import { monthLabel, monthOptions } from '../lib/period';
import type { MonthFilter } from '../types';

interface Props {
  value: MonthFilter;
  onChange: (value: MonthFilter) => void;
  /** How many past months (incl. current) to list. */
  past?: number;
  /** How many future months to list ahead of the current month. */
  future?: number;
}

export function MonthYearPicker({ value, onChange, past = 18, future = 12 }: Props) {
  const options = monthOptions(past, future);
  const key = `${value.year}-${value.month}`;
  // Make sure the selected value is always selectable even if older than the window.
  const hasValue = options.some((o) => `${o.year}-${o.month}` === key);

  return (
    <label className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm">
      <Calendar size={15} className="text-slate-400" />
      <select
        value={key}
        onChange={(e) => {
          const [year, month] = e.target.value.split('-').map(Number);
          onChange({ year, month });
        }}
        className="bg-transparent text-sm font-medium text-slate-700 outline-none"
      >
        {!hasValue && <option value={key}>{monthLabel(value)}</option>}
        {options.map((o) => (
          <option key={`${o.year}-${o.month}`} value={`${o.year}-${o.month}`}>
            {monthLabel(o)}
          </option>
        ))}
      </select>
    </label>
  );
}
