'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectGroup {
  label: string;
  options: SelectOption[];
}

export interface CustomSelectProps {
  value?: string;
  onChange?: (value: string) => void;
  options?: SelectOption[];
  groups?: SelectGroup[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  searchable?: boolean;
}

const CustomSelect = React.forwardRef<HTMLDivElement, CustomSelectProps>(
  ({ 
    value, 
    onChange, 
    options = [], 
    groups,
    placeholder = 'Select...', 
    disabled, 
    className,
    searchable = false 
  }, ref) => {
    const [isOpen, setIsOpen] = React.useState(false);
    const [searchQuery, setSearchQuery] = React.useState('');
    const [position, setPosition] = React.useState({ top: 0, left: 0, width: 0 });
    const [highlightedIndex, setHighlightedIndex] = React.useState(-1);
    const triggerRef = React.useRef<HTMLButtonElement>(null);
    const dropdownRef = React.useRef<HTMLDivElement>(null);
    const searchInputRef = React.useRef<HTMLInputElement>(null);

    // Flatten all options for easier processing
    const allOptions = React.useMemo(() => {
      if (groups) {
        return groups.flatMap(group => group.options);
      }
      return options;
    }, [options, groups]);

    // Filter options based on search
    const filteredOptions = React.useMemo(() => {
      if (!searchQuery) return allOptions;
      return allOptions.filter(opt => 
        opt.label.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }, [allOptions, searchQuery]);

    // Get selected option label
    const selectedLabel = React.useMemo(() => {
      const selected = allOptions.find(opt => opt.value === value);
      return selected?.label;
    }, [allOptions, value]);

    // Handle click outside
    React.useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        if (
          triggerRef.current &&
          !triggerRef.current.contains(event.target as Node) &&
          dropdownRef.current &&
          !dropdownRef.current.contains(event.target as Node)
        ) {
          setIsOpen(false);
          setSearchQuery('');
        }
      };

      if (isOpen) {
        document.addEventListener('mousedown', handleClickOutside);
      }

      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }, [isOpen]);

    // Position the dropdown
    React.useEffect(() => {
      if (isOpen && triggerRef.current) {
        const rect = triggerRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const dropdownHeight = Math.min(300, filteredOptions.length * 36 + (searchable ? 48 : 0) + 16);
        
        setPosition({
          top: spaceBelow < dropdownHeight ? rect.top - dropdownHeight - 4 : rect.bottom + 4,
          left: rect.left,
          width: rect.width,
        });
      }
    }, [isOpen, filteredOptions.length, searchable]);

    // Focus search input when opened
    React.useEffect(() => {
      if (isOpen && searchable && searchInputRef.current) {
        searchInputRef.current.focus();
      }
    }, [isOpen, searchable]);

    // Keyboard navigation
    React.useEffect(() => {
      const handleKeyDown = (event: KeyboardEvent) => {
        if (!isOpen) return;

        switch (event.key) {
          case 'ArrowDown':
            event.preventDefault();
            setHighlightedIndex(prev => 
              prev < filteredOptions.length - 1 ? prev + 1 : 0
            );
            break;
          case 'ArrowUp':
            event.preventDefault();
            setHighlightedIndex(prev => 
              prev > 0 ? prev - 1 : filteredOptions.length - 1
            );
            break;
          case 'Enter':
            event.preventDefault();
            if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
              handleSelect(filteredOptions[highlightedIndex].value);
            }
            break;
          case 'Escape':
            event.preventDefault();
            setIsOpen(false);
            setSearchQuery('');
            break;
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, highlightedIndex, filteredOptions]);

    const handleSelect = (optionValue: string) => {
      onChange?.(optionValue);
      setIsOpen(false);
      setSearchQuery('');
      setHighlightedIndex(-1);
    };

    const renderOptions = (opts: SelectOption[], startIndex: number = 0) => {
      return opts.map((option, idx) => {
        const globalIndex = startIndex + idx;
        const isSelected = option.value === value;
        const isHighlighted = globalIndex === highlightedIndex;

        return (
          <button
            key={option.value}
            type="button"
            disabled={option.disabled}
            onClick={() => handleSelect(option.value)}
            onMouseEnter={() => setHighlightedIndex(globalIndex)}
            className={cn(
              'w-full flex items-center justify-between px-3 py-2 text-sm text-left transition-colors',
              'focus:outline-none',
              isHighlighted && 'bg-accent text-accent-foreground',
              isSelected && !isHighlighted && 'bg-primary/10 text-primary',
              option.disabled && 'opacity-50 cursor-not-allowed'
            )}
          >
            <span>{option.label}</span>
            {isSelected && (
              <Check className="h-4 w-4 text-primary" />
            )}
          </button>
        );
      });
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
          <span className="truncate">{selectedLabel || placeholder}</span>
          <ChevronDown className={cn(
            'h-4 w-4 text-muted-foreground transition-transform',
            isOpen && 'rotate-180'
          )} />
        </button>

        {isOpen && typeof window !== 'undefined' && createPortal(
          <div
            ref={dropdownRef}
            className="fixed z-[9999] rounded-md border border-border bg-popover shadow-xl animate-in fade-in-0 zoom-in-95 overflow-hidden"
            style={{ 
              top: position.top, 
              left: position.left, 
              width: position.width,
              maxHeight: '300px'
            }}
          >
            {/* Search input */}
            {searchable && (
              <div className="p-2 border-b border-border">
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  placeholder="Search..."
                  className="w-full px-2 py-1.5 text-sm bg-background border border-input rounded-md focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            )}

            {/* Options list */}
            <div className="overflow-y-auto max-h-[250px] py-1">
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-6 text-sm text-muted-foreground text-center">
                  No options found
                </div>
              ) : groups ? (
                // Render grouped options
                groups.map((group, groupIdx) => {
                  const groupOptions = group.options.filter(opt =>
                    !searchQuery || opt.label.toLowerCase().includes(searchQuery.toLowerCase())
                  );
                  if (groupOptions.length === 0) return null;
                  
                  const startIndex = groups
                    .slice(0, groupIdx)
                    .reduce((acc, g) => acc + g.options.filter(opt =>
                      !searchQuery || opt.label.toLowerCase().includes(searchQuery.toLowerCase())
                    ).length, 0);

                  return (
                    <div key={group.label}>
                      <div className="px-3 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        {group.label}
                      </div>
                      {renderOptions(groupOptions, startIndex)}
                    </div>
                  );
                })
              ) : (
                // Render flat options
                renderOptions(filteredOptions)
              )}
            </div>
          </div>,
          document.body
        )}
      </div>
    );
  }
);
CustomSelect.displayName = 'CustomSelect';

export { CustomSelect };

