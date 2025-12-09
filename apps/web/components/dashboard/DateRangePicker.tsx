'use client';

import { useState } from 'react';
import { DatePicker } from '@/components/ui/date-picker';
import { CustomSelect } from '@/components/ui/custom-select';
import { format, subDays, subWeeks, subMonths, subQuarters, subYears, startOfMonth, startOfWeek, startOfQuarter, startOfYear, endOfMonth, endOfYear, startOfToday } from 'date-fns';

interface DateRangePickerProps {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
}

const presetOptions = [
  { value: '', label: 'Custom' },
  { value: 'days:0', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'days:7', label: 'Last 7 days' },
  { value: 'weeks:1', label: 'Last week' },
  { value: 'days:30', label: 'Last 30 days' },
  { value: 'months:1', label: 'Last month' },
  { value: 'days:90', label: 'Last 90 days' },
  { value: 'month', label: 'This month' },
  { value: 'quarters:1', label: 'Last quarter' },
  { value: 'quarter', label: 'This quarter' },
  { value: 'months:6', label: 'Last 6 months' },
  { value: 'ytd', label: 'Year to date' },
  { value: 'years:1', label: 'Last year' },
  { value: 'year', label: 'This year' },
  { value: 'all-time', label: 'All time' },
];

export function DateRangePicker({ from, to, onChange }: DateRangePickerProps) {
  const [preset, setPreset] = useState<string>('');

  const handlePresetChange = (value: string) => {
    setPreset(value);
    
    if (!value) return; // Custom selected, don't change dates
    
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
      toDate = endOfMonth(subMonths(quarterStart, 2));
    } else if (value.startsWith('years:')) {
      const years = parseInt(value.split(':')[1]);
      fromDate = startOfYear(subYears(today, years));
      toDate = endOfYear(subYears(today, years));
    } else {
      return;
    }
    
    onChange(format(fromDate, 'yyyy-MM-dd'), format(toDate, 'yyyy-MM-dd'));
  };

  const handleFromChange = (value: string) => {
    setPreset(''); // Reset to custom when manually changing
    onChange(value, to);
  };

  const handleToChange = (value: string) => {
    setPreset(''); // Reset to custom when manually changing
    onChange(from, value);
  };

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
      <div className="col-span-1">
        <label className="block text-sm font-medium mb-1">From</label>
        <DatePicker
          value={from}
          onChange={handleFromChange}
          max={to}
          placeholder="Start date"
        />
      </div>
      <div className="col-span-1">
        <label className="block text-sm font-medium mb-1">To</label>
        <DatePicker
          value={to}
          onChange={handleToChange}
          min={from}
          placeholder="End date"
        />
      </div>
      <div className="col-span-2 sm:col-span-1">
        <label className="block text-sm font-medium mb-1">Presets</label>
        <CustomSelect
          value={preset}
          onChange={handlePresetChange}
          options={presetOptions}
          placeholder="Select preset"
        />
      </div>
    </div>
  );
}

