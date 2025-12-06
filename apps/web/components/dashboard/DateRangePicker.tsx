'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { format, subDays, subWeeks, subMonths, subQuarters, subYears, startOfMonth, startOfWeek, startOfQuarter, startOfYear, endOfMonth, endOfYear, startOfToday } from 'date-fns';

interface DateRangePickerProps {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
}

const presets = [
  { label: 'Today', type: 'days', value: 0 },
  { label: 'Yesterday', type: 'yesterday', value: null },
  { label: 'Last 7 days', type: 'days', value: 7 },
  { label: 'Last week', type: 'weeks', value: 1 },
  { label: 'Last 30 days', type: 'days', value: 30 },
  { label: 'Last month', type: 'months', value: 1 },
  { label: 'Last 90 days', type: 'days', value: 90 },
  { label: 'This month', type: 'month', value: null },
  { label: 'Last quarter', type: 'quarters', value: 1 },
  { label: 'This quarter', type: 'quarter', value: null },
  { label: 'Last 6 months', type: 'months', value: 6 },
  { label: 'Year to date', type: 'ytd', value: null },
  { label: 'Last year', type: 'years', value: 1 },
  { label: 'This year', type: 'year', value: null },
  { label: 'All time', type: 'all-time', value: null },
];

export function DateRangePicker({ from, to, onChange }: DateRangePickerProps) {
  const [preset, setPreset] = useState<string>('');

  const handlePresetChange = (value: string) => {
    setPreset(value);
    const today = startOfToday();
    let fromDate: Date;
    let toDate: Date = today;
    
    if (value === 'yesterday') {
      fromDate = subDays(today, 1);
      toDate = subDays(today, 1);
    } else if (value === 'month') {
      fromDate = startOfMonth(today);
    } else if (value === 'quarter') {
      fromDate = startOfQuarter(today);
    } else if (value === 'year') {
      fromDate = startOfYear(today);
    } else if (value === 'ytd') {
      fromDate = startOfYear(today);
    } else if (value === 'all-time') {
      // Set to a very early date to capture all historical data
      fromDate = new Date(2000, 0, 1);
    } else if (value.startsWith('days:')) {
      const days = parseInt(value.split(':')[1]);
      fromDate = subDays(today, days);
    } else if (value.startsWith('weeks:')) {
      const weeks = parseInt(value.split(':')[1]);
      fromDate = startOfWeek(subWeeks(today, weeks));
    } else if (value.startsWith('months:')) {
      const months = parseInt(value.split(':')[1]);
      fromDate = startOfMonth(subMonths(today, months));
    } else if (value.startsWith('quarters:')) {
      const quarters = parseInt(value.split(':')[1]);
      const quarterStart = startOfQuarter(subQuarters(today, quarters));
      fromDate = quarterStart;
      // End of quarter is 3 months from start
      toDate = endOfMonth(subMonths(quarterStart, 2));
    } else if (value.startsWith('years:')) {
      const years = parseInt(value.split(':')[1]);
      fromDate = startOfYear(subYears(today, years));
      toDate = endOfYear(subYears(today, years));
    } else {
      return; // Invalid value
    }
    
    onChange(format(fromDate, 'yyyy-MM-dd'), format(toDate, 'yyyy-MM-dd'));
  };

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
      <div className="col-span-1">
        <label className="block text-sm font-medium mb-1">From</label>
        <Input
          type="date"
          value={from}
          onChange={(e) => onChange(e.target.value, to)}
        />
      </div>
      <div className="col-span-1">
        <label className="block text-sm font-medium mb-1">To</label>
        <Input
          type="date"
          value={to}
          onChange={(e) => onChange(from, e.target.value)}
        />
      </div>
      <div className="col-span-2 sm:col-span-1">
        <label className="block text-sm font-medium mb-1">Presets</label>
        <Select
          value={preset}
          onChange={(e) => handlePresetChange(e.target.value)}
        >
          <option value="">Custom</option>
          {presets.map((p) => {
            let value = '';
            if (p.type === 'yesterday' || p.type === 'month' || p.type === 'quarter' || p.type === 'year' || p.type === 'ytd' || p.type === 'all-time') {
              value = p.type;
            } else if (p.type === 'days') {
              value = `days:${p.value}`;
            } else if (p.type === 'weeks') {
              value = `weeks:${p.value}`;
            } else if (p.type === 'months') {
              value = `months:${p.value}`;
            } else if (p.type === 'quarters') {
              value = `quarters:${p.value}`;
            } else if (p.type === 'years') {
              value = `years:${p.value}`;
            }
            return (
              <option key={p.label} value={value}>
                {p.label}
              </option>
            );
          })}
        </Select>
      </div>
    </div>
  );
}

