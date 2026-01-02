/**
 * Safe Number Parsing Tests
 */

import {
  safeParseFloat,
  safeParseInt,
  safeParseFloatOrNull,
  safeParseIntOrNull,
} from '../utils/safeNumberParsing.js';

describe('safeParseFloat', () => {
  test('should parse valid float string', () => {
    expect(safeParseFloat('123.45')).toBe(123.45);
    expect(safeParseFloat('0.5')).toBe(0.5);
    expect(safeParseFloat('-123.45')).toBe(-123.45);
  });

  test('should use fallback for invalid strings', () => {
    expect(safeParseFloat('invalid')).toBe(0);
    expect(safeParseFloat('abc123')).toBe(0);
    expect(safeParseFloat('')).toBe(0);
    expect(safeParseFloat('   ')).toBe(0);
  });

  test('should use custom fallback', () => {
    expect(safeParseFloat('invalid', 99)).toBe(99);
    expect(safeParseFloat('', -1)).toBe(-1);
  });

  test('should handle number input', () => {
    expect(safeParseFloat(123.45)).toBe(123.45);
    expect(safeParseFloat(0)).toBe(0);
    expect(safeParseFloat(-123.45)).toBe(-123.45);
  });

  test('should handle NaN numbers', () => {
    expect(safeParseFloat(NaN)).toBe(0);
    expect(safeParseFloat(NaN, 99)).toBe(99);
  });

  test('should handle null and undefined', () => {
    expect(safeParseFloat(null)).toBe(0);
    expect(safeParseFloat(undefined)).toBe(0);
    expect(safeParseFloat(null, 99)).toBe(99);
  });

  test('should handle whitespace', () => {
    expect(safeParseFloat('  123.45  ')).toBe(123.45);
    expect(safeParseFloat('  ')).toBe(0);
  });

  test('should handle partial numbers', () => {
    expect(safeParseFloat('123.45abc')).toBe(123.45); // parseFloat behavior
    expect(safeParseFloat('abc123.45')).toBe(0); // parseFloat returns NaN
  });
});

describe('safeParseInt', () => {
  test('should parse valid integer string', () => {
    expect(safeParseInt('123')).toBe(123);
    expect(safeParseInt('0')).toBe(0);
    expect(safeParseInt('-123')).toBe(-123);
  });

  test('should truncate float strings', () => {
    expect(safeParseInt('123.45')).toBe(123);
    expect(safeParseInt('123.99')).toBe(123);
  });

  test('should use fallback for invalid strings', () => {
    expect(safeParseInt('invalid')).toBe(0);
    expect(safeParseInt('abc123')).toBe(0);
    expect(safeParseInt('')).toBe(0);
  });

  test('should use custom fallback', () => {
    expect(safeParseInt('invalid', 99)).toBe(99);
    expect(safeParseInt('', -1)).toBe(-1);
  });

  test('should handle number input', () => {
    expect(safeParseInt(123.45)).toBe(123);
    expect(safeParseInt(0)).toBe(0);
    expect(safeParseInt(-123.45)).toBe(-123); // Math.trunc(-123.45) = -123
  });

  test('should handle NaN numbers', () => {
    expect(safeParseInt(NaN)).toBe(0);
    expect(safeParseInt(NaN, 99)).toBe(99);
  });

  test('should handle null and undefined', () => {
    expect(safeParseInt(null)).toBe(0);
    expect(safeParseInt(undefined)).toBe(0);
    expect(safeParseInt(null, 99)).toBe(99);
  });

  test('should handle different radix', () => {
    expect(safeParseInt('1010', 0, 2)).toBe(10); // binary
    expect(safeParseInt('FF', 0, 16)).toBe(255); // hexadecimal
  });
});

describe('safeParseFloatOrNull', () => {
  test('should parse valid float string', () => {
    expect(safeParseFloatOrNull('123.45')).toBe(123.45);
    expect(safeParseFloatOrNull('0.5')).toBe(0.5);
  });

  test('should return null for invalid strings', () => {
    expect(safeParseFloatOrNull('invalid')).toBeNull();
    expect(safeParseFloatOrNull('abc123')).toBeNull();
    expect(safeParseFloatOrNull('')).toBeNull();
    expect(safeParseFloatOrNull('   ')).toBeNull();
  });

  test('should handle number input', () => {
    expect(safeParseFloatOrNull(123.45)).toBe(123.45);
    expect(safeParseFloatOrNull(0)).toBe(0);
  });

  test('should return null for NaN', () => {
    expect(safeParseFloatOrNull(NaN)).toBeNull();
  });

  test('should return null for null and undefined', () => {
    expect(safeParseFloatOrNull(null)).toBeNull();
    expect(safeParseFloatOrNull(undefined)).toBeNull();
  });
});

describe('safeParseIntOrNull', () => {
  test('should parse valid integer string', () => {
    expect(safeParseIntOrNull('123')).toBe(123);
    expect(safeParseIntOrNull('0')).toBe(0);
  });

  test('should return null for invalid strings', () => {
    expect(safeParseIntOrNull('invalid')).toBeNull();
    expect(safeParseIntOrNull('abc123')).toBeNull();
    expect(safeParseIntOrNull('')).toBeNull();
  });

  test('should handle number input', () => {
    expect(safeParseIntOrNull(123.45)).toBe(123);
    expect(safeParseIntOrNull(0)).toBe(0);
  });

  test('should return null for NaN', () => {
    expect(safeParseIntOrNull(NaN)).toBeNull();
  });

  test('should return null for null and undefined', () => {
    expect(safeParseIntOrNull(null)).toBeNull();
    expect(safeParseIntOrNull(undefined)).toBeNull();
  });
});

