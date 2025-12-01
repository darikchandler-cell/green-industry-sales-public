/**
 * Error Recovery Tests
 */

import { retryWithBackoff, CircuitBreaker, generateIdempotencyKey } from '../utils/errorRecovery.js';

describe('retryWithBackoff', () => {
  test('should succeed on first try', async () => {
    const fn = jest.fn().mockResolvedValue('success');
    const result = await retryWithBackoff(fn);
    expect(result).toBe('success');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('should retry on failure', async () => {
    const fn = jest.fn()
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValue('success');
    
    const result = await retryWithBackoff(fn, { maxRetries: 2 });
    expect(result).toBe('success');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('should throw after max retries', async () => {
    const error = new Error('Persistent error');
    const fn = jest.fn().mockRejectedValue(error);
    
    await expect(retryWithBackoff(fn, { maxRetries: 2 })).rejects.toThrow('Persistent error');
    expect(fn).toHaveBeenCalledTimes(3); // Initial + 2 retries
  });

  test('should not retry non-retryable errors', async () => {
    const error = new Error('Validation error');
    const fn = jest.fn().mockRejectedValue(error);
    
    await expect(retryWithBackoff(fn)).rejects.toThrow('Validation error');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('CircuitBreaker', () => {
  test('should execute successfully when closed', async () => {
    const breaker = new CircuitBreaker(3, 1000, 'test');
    const fn = jest.fn().mockResolvedValue('success');
    
    const result = await breaker.execute(fn);
    expect(result).toBe('success');
    expect(breaker.getState()).toBe('closed');
  });

  test('should open after threshold failures', async () => {
    const breaker = new CircuitBreaker(3, 1000, 'test');
    const error = new Error('Test error');
    const fn = jest.fn().mockRejectedValue(error);
    
    // Fail 3 times
    for (let i = 0; i < 3; i++) {
      try {
        await breaker.execute(fn);
      } catch {
        // Expected
      }
    }
    
    expect(breaker.getState()).toBe('open');
    
    // Should reject immediately when open
    await expect(breaker.execute(fn)).rejects.toThrow('Circuit breaker is open');
  });

  test('should enter half-open after timeout', async () => {
    const breaker = new CircuitBreaker(2, 100, 'test');
    const error = new Error('Test error');
    const fn = jest.fn().mockRejectedValue(error);
    
    // Open circuit
    for (let i = 0; i < 2; i++) {
      try {
        await breaker.execute(fn);
      } catch {
        // Expected
      }
    }
    
    expect(breaker.getState()).toBe('open');
    
    // Wait for timeout
    await new Promise(resolve => setTimeout(resolve, 150));
    
    // Next call should enter half-open
    const successFn = jest.fn().mockResolvedValue('success');
    const result = await breaker.execute(successFn);
    expect(result).toBe('success');
    expect(breaker.getState()).toBe('closed');
  });
});

describe('generateIdempotencyKey', () => {
  test('should generate consistent keys', () => {
    const key1 = generateIdempotencyKey('test', 'param1', 'param2');
    const key2 = generateIdempotencyKey('test', 'param1', 'param2');
    expect(key1).toBe(key2);
  });

  test('should generate different keys for different params', () => {
    const key1 = generateIdempotencyKey('test', 'param1');
    const key2 = generateIdempotencyKey('test', 'param2');
    expect(key1).not.toBe(key2);
  });

  test('should generate different keys for different operations', () => {
    const key1 = generateIdempotencyKey('operation1', 'param');
    const key2 = generateIdempotencyKey('operation2', 'param');
    expect(key1).not.toBe(key2);
  });
});

