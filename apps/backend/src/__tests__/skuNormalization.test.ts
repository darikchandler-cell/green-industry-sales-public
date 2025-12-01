/**
 * SKU Normalization Tests
 */

import { normalizeSku } from '../skuNormalization.js';

describe('normalizeSku', () => {
  test('should normalize basic SKU', () => {
    expect(normalizeSku('ABC123')).toBe('ABC123');
  });

  test('should handle lowercase', () => {
    expect(normalizeSku('abc123')).toBe('ABC123');
  });

  test('should remove special characters', () => {
    expect(normalizeSku('P2C-400')).toBe('P2C400');
    expect(normalizeSku('P2C_400')).toBe('P2C400');
    expect(normalizeSku('P2C.400')).toBe('P2C400');
  });

  test('should handle spaces', () => {
    expect(normalizeSku('P2C 400')).toBe('P2C400');
    expect(normalizeSku('  P2C-400  ')).toBe('P2C400');
  });

  test('should handle mixed case and special chars', () => {
    expect(normalizeSku('p2c-400')).toBe('P2C400');
    expect(normalizeSku('P2C-400')).toBe('P2C400');
  });

  test('should handle empty string', () => {
    expect(normalizeSku('')).toBe('');
    expect(normalizeSku('   ')).toBe('');
  });

  test('should normalize similar SKUs to same value', () => {
    const variants = ['P2C-400', 'p2c-400', 'P2C_400', 'P2C.400', 'P2C 400', 'p2c400'];
    const normalized = variants.map(v => normalizeSku(v));
    const unique = new Set(normalized);
    expect(unique.size).toBe(1);
    expect(Array.from(unique)[0]).toBe('P2C400');
  });
});

