'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SliderProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  step?: number;
  onChange?: (value: number) => void;
  showValue?: boolean;
  showLabels?: boolean;
  formatValue?: (value: number) => string;
}

const Slider = React.forwardRef<HTMLInputElement, SliderProps>(
  ({ 
    className, 
    value, 
    defaultValue = 0, 
    min = 0, 
    max = 100, 
    step = 1, 
    onChange,
    showValue = false,
    showLabels = false,
    formatValue = (v) => String(v),
    disabled,
    ...props 
  }, ref) => {
    const [internalValue, setInternalValue] = React.useState(defaultValue);
    const currentValue = value !== undefined ? value : internalValue;
    
    // Calculate fill percentage for visual track fill
    const fillPercentage = ((currentValue - min) / (max - min)) * 100;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newValue = parseFloat(e.target.value);
      if (value === undefined) {
        setInternalValue(newValue);
      }
      onChange?.(newValue);
    };

    return (
      <div className={cn('relative w-full', className)}>
        {showLabels && (
          <div className="flex justify-between text-xs text-muted-foreground mb-2">
            <span>{formatValue(min)}</span>
            <span>{formatValue(max)}</span>
          </div>
        )}
        
        <div className="relative">
          {/* Track fill overlay for WebKit browsers */}
          <div 
            className="absolute top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-primary pointer-events-none transition-all duration-100"
            style={{ 
              width: `${fillPercentage}%`,
              left: 0,
            }}
          />
          
          <input
            type="range"
            ref={ref}
            value={currentValue}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            onChange={handleChange}
            className={cn(
              'relative z-10 w-full',
              disabled && 'opacity-50 cursor-not-allowed'
            )}
            {...props}
          />
        </div>
        
        {showValue && (
          <div className="mt-2 text-sm font-medium text-center text-foreground">
            {formatValue(currentValue)}
          </div>
        )}
      </div>
    );
  }
);
Slider.displayName = 'Slider';

// Range slider with two thumbs
export interface RangeSliderProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  value?: [number, number];
  defaultValue?: [number, number];
  min?: number;
  max?: number;
  step?: number;
  onChange?: (value: [number, number]) => void;
  showValues?: boolean;
  showLabels?: boolean;
  formatValue?: (value: number) => string;
  disabled?: boolean;
}

const RangeSlider = React.forwardRef<HTMLDivElement, RangeSliderProps>(
  ({ 
    className, 
    value, 
    defaultValue = [25, 75], 
    min = 0, 
    max = 100, 
    step = 1, 
    onChange,
    showValues = false,
    showLabels = false,
    formatValue = (v) => String(v),
    disabled,
    ...props 
  }, ref) => {
    const [internalValue, setInternalValue] = React.useState<[number, number]>(defaultValue);
    const currentValue = value !== undefined ? value : internalValue;
    
    const minFillPercentage = ((currentValue[0] - min) / (max - min)) * 100;
    const maxFillPercentage = ((currentValue[1] - min) / (max - min)) * 100;

    const handleMinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newMin = Math.min(parseFloat(e.target.value), currentValue[1] - step);
      const newValue: [number, number] = [newMin, currentValue[1]];
      if (value === undefined) {
        setInternalValue(newValue);
      }
      onChange?.(newValue);
    };

    const handleMaxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newMax = Math.max(parseFloat(e.target.value), currentValue[0] + step);
      const newValue: [number, number] = [currentValue[0], newMax];
      if (value === undefined) {
        setInternalValue(newValue);
      }
      onChange?.(newValue);
    };

    return (
      <div ref={ref} className={cn('relative w-full', className)} {...props}>
        {showLabels && (
          <div className="flex justify-between text-xs text-muted-foreground mb-2">
            <span>{formatValue(min)}</span>
            <span>{formatValue(max)}</span>
          </div>
        )}
        
        <div className="relative h-6">
          {/* Background track */}
          <div className="absolute top-1/2 -translate-y-1/2 w-full h-1.5 rounded-full bg-muted" />
          
          {/* Active range fill */}
          <div 
            className="absolute top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-primary pointer-events-none"
            style={{ 
              left: `${minFillPercentage}%`,
              width: `${maxFillPercentage - minFillPercentage}%`,
            }}
          />
          
          {/* Min thumb input */}
          <input
            type="range"
            value={currentValue[0]}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            onChange={handleMinChange}
            className={cn(
              'absolute top-0 left-0 w-full h-full appearance-none bg-transparent pointer-events-none',
              '[&::-webkit-slider-thumb]:pointer-events-auto',
              '[&::-moz-range-thumb]:pointer-events-auto',
              disabled && 'opacity-50'
            )}
            style={{ zIndex: currentValue[0] > max - (max - min) / 2 ? 5 : 3 }}
          />
          
          {/* Max thumb input */}
          <input
            type="range"
            value={currentValue[1]}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            onChange={handleMaxChange}
            className={cn(
              'absolute top-0 left-0 w-full h-full appearance-none bg-transparent pointer-events-none',
              '[&::-webkit-slider-thumb]:pointer-events-auto',
              '[&::-moz-range-thumb]:pointer-events-auto',
              disabled && 'opacity-50'
            )}
            style={{ zIndex: currentValue[1] <= max - (max - min) / 2 ? 5 : 3 }}
          />
        </div>
        
        {showValues && (
          <div className="flex justify-between mt-2 text-sm font-medium text-foreground">
            <span>{formatValue(currentValue[0])}</span>
            <span>{formatValue(currentValue[1])}</span>
          </div>
        )}
      </div>
    );
  }
);
RangeSlider.displayName = 'RangeSlider';

export { Slider, RangeSlider };

