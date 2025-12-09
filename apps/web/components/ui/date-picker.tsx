'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  eachDayOfInterval, 
  isSameMonth, 
  isSameDay, 
  addMonths, 
  subMonths,
  startOfWeek,
  endOfWeek,
  isToday,
  parse,
  isValid
} from 'date-fns';
import { cn } from '@/lib/utils';
import { Button } from './button';

export interface DatePickerProps {
  value?: string; // ISO date string YYYY-MM-DD
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  min?: string;
  max?: string;
}

const DatePicker = React.forwardRef<HTMLDivElement, DatePickerProps>(
  ({ value, onChange, placeholder = 'Select date', disabled, className, min, max }, ref) => {
    const [isOpen, setIsOpen] = React.useState(false);
    const [viewDate, setViewDate] = React.useState(() => {
      if (value) {
        const parsed = parse(value, 'yyyy-MM-dd', new Date());
        return isValid(parsed) ? parsed : new Date();
      }
      return new Date();
    });
    const [position, setPosition] = React.useState({ top: 0, left: 0 });
    const triggerRef = React.useRef<HTMLButtonElement>(null);
    const calendarRef = React.useRef<HTMLDivElement>(null);

    const selectedDate = React.useMemo(() => {
      if (!value) return null;
      const parsed = parse(value, 'yyyy-MM-dd', new Date());
      return isValid(parsed) ? parsed : null;
    }, [value]);

    const minDate = React.useMemo(() => {
      if (!min) return null;
      const parsed = parse(min, 'yyyy-MM-dd', new Date());
      return isValid(parsed) ? parsed : null;
    }, [min]);

    const maxDate = React.useMemo(() => {
      if (!max) return null;
      const parsed = parse(max, 'yyyy-MM-dd', new Date());
      return isValid(parsed) ? parsed : null;
    }, [max]);

    // Generate calendar days
    const calendarDays = React.useMemo(() => {
      const monthStart = startOfMonth(viewDate);
      const monthEnd = endOfMonth(viewDate);
      const calendarStart = startOfWeek(monthStart);
      const calendarEnd = endOfWeek(monthEnd);
      return eachDayOfInterval({ start: calendarStart, end: calendarEnd });
    }, [viewDate]);

    const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    // Handle click outside
    React.useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        if (
          triggerRef.current &&
          !triggerRef.current.contains(event.target as Node) &&
          calendarRef.current &&
          !calendarRef.current.contains(event.target as Node)
        ) {
          setIsOpen(false);
        }
      };

      const handleEscape = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          setIsOpen(false);
        }
      };

      if (isOpen) {
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleEscape);
      }

      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('keydown', handleEscape);
      };
    }, [isOpen]);

    // Position the calendar popup
    React.useEffect(() => {
      if (isOpen && triggerRef.current) {
        const rect = triggerRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const calendarHeight = 340;
        
        setPosition({
          top: spaceBelow < calendarHeight ? rect.top - calendarHeight - 4 : rect.bottom + 4,
          left: Math.min(rect.left, window.innerWidth - 300),
        });
      }
    }, [isOpen]);

    const handleDateSelect = (date: Date) => {
      onChange?.(format(date, 'yyyy-MM-dd'));
      setIsOpen(false);
    };

    const isDateDisabled = (date: Date) => {
      if (minDate && date < minDate) return true;
      if (maxDate && date > maxDate) return true;
      return false;
    };

    const goToPreviousMonth = () => setViewDate(subMonths(viewDate, 1));
    const goToNextMonth = () => setViewDate(addMonths(viewDate, 1));
    const goToToday = () => {
      const today = new Date();
      setViewDate(today);
      if (!isDateDisabled(today)) {
        handleDateSelect(today);
      }
    };

    return (
      <div ref={ref} className={cn('relative', className)}>
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            'flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background',
            'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
            'disabled:cursor-not-allowed disabled:opacity-50',
            !value && 'text-muted-foreground'
          )}
        >
          <span>{selectedDate ? format(selectedDate, 'MMM d, yyyy') : placeholder}</span>
          <Calendar className="h-4 w-4 text-muted-foreground" />
        </button>

        {isOpen && typeof window !== 'undefined' && createPortal(
          <div
            ref={calendarRef}
            className="fixed z-[9999] w-[280px] rounded-lg border border-border bg-popover p-3 shadow-xl animate-in fade-in-0 zoom-in-95"
            style={{ top: position.top, left: position.left }}
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={goToPreviousMonth}
                className="p-1.5 rounded-md hover:bg-muted transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-sm font-semibold">
                {format(viewDate, 'MMMM yyyy')}
              </span>
              <button
                type="button"
                onClick={goToNextMonth}
                className="p-1.5 rounded-md hover:bg-muted transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Week day headers */}
            <div className="grid grid-cols-7 mb-1">
              {weekDays.map((day) => (
                <div
                  key={day}
                  className="h-8 flex items-center justify-center text-xs font-medium text-muted-foreground"
                >
                  {day}
                </div>
              ))}
            </div>

            {/* Calendar grid */}
            <div className="grid grid-cols-7 gap-0.5">
              {calendarDays.map((day, index) => {
                const isCurrentMonth = isSameMonth(day, viewDate);
                const isSelected = selectedDate && isSameDay(day, selectedDate);
                const isDisabled = isDateDisabled(day);
                const isTodayDate = isToday(day);

                return (
                  <button
                    key={index}
                    type="button"
                    disabled={isDisabled || !isCurrentMonth}
                    onClick={() => handleDateSelect(day)}
                    className={cn(
                      'h-8 w-8 rounded-md text-sm font-medium transition-all',
                      'hover:bg-accent hover:text-accent-foreground',
                      'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1',
                      !isCurrentMonth && 'text-muted-foreground/30 pointer-events-none',
                      isSelected && 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground',
                      isTodayDate && !isSelected && 'border border-primary text-primary',
                      isDisabled && 'opacity-30 cursor-not-allowed hover:bg-transparent'
                    )}
                  >
                    {format(day, 'd')}
                  </button>
                );
              })}
            </div>

            {/* Footer */}
            <div className="mt-3 pt-3 border-t border-border flex justify-between">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={goToToday}
                className="text-xs"
              >
                Today
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onChange?.('');
                  setIsOpen(false);
                }}
                className="text-xs text-muted-foreground"
              >
                Clear
              </Button>
            </div>
          </div>,
          document.body
        )}
      </div>
    );
  }
);
DatePicker.displayName = 'DatePicker';

export { DatePicker };

