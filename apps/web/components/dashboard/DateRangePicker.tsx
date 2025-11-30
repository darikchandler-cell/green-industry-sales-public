'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { format, subDays, startOfMonth, startOfToday } from 'date-fns';

interface DateRangePickerProps {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
}

const presets = [
  { label: 'Today', days: 0 },
  { label: 'Last 7 days', days: 7 },
  { label: 'Last 30 days', days: 30 },
  { label: 'This month', days: null },
];

export function DateRangePicker({ from, to, onChange }: DateRangePickerProps) {
  const [preset, setPreset] = useState<string>('');

  const handlePresetChange = (value: string) => {
    setPreset(value);
    const today = startOfToday();
    
    if (value === 'month') {
      const monthStart = startOfMonth(today);
      onChange(format(monthStart, 'yyyy-MM-dd'), format(today, 'yyyy-MM-dd'));
    } else {
      const days = parseInt(value);
      if (!isNaN(days)) {
        const fromDate = subDays(today, days);
        onChange(format(fromDate, 'yyyy-MM-dd'), format(today, 'yyyy-MM-dd'));
      }
    }
  };

  return (
    <div className="flex flex-col sm:flex-row gap-4">
      <div className="flex-1">
        <label className="block text-sm font-medium mb-1">From</label>
        <Input
          type="date"
          value={from}
          onChange={(e) => onChange(e.target.value, to)}
        />
      </div>
      <div className="flex-1">
        <label className="block text-sm font-medium mb-1">To</label>
        <Input
          type="date"
          value={to}
          onChange={(e) => onChange(from, e.target.value)}
        />
      </div>
      <div className="flex-1">
        <label className="block text-sm font-medium mb-1">Presets</label>
        <Select
          value={preset}
          onChange={(e) => handlePresetChange(e.target.value)}
        >
          <option value="">Custom</option>
          {presets.map((p) => (
            <option key={p.label} value={p.days === null ? 'month' : p.days.toString()}>
              {p.label}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}

