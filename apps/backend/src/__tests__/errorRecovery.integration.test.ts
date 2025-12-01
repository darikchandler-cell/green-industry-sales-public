/**
 * Integration Tests for Error Recovery
 * 
 * Tests actual error recovery behavior
 */

import { retryWithBackoff, CircuitBreaker } from '../utils/errorRecovery.js';

describe('Error Recovery Integration', () => {
  describe('retryWithBackoff - Real Scenarios', () => {
    test('should handle network timeouts', async () => {
      let attempts = 0;
      const fn = async () => {
        attempts++;
        if (attempts < 3) {
          const error = new Error('ETIMEDOUT');
          (error as any).code = 'ETIMEDOUT';
          throw error;
        }
        return 'success';
      };

      const result = await retryWithBackoff(fn, { maxRetries: 3 });
      expect(result).toBe('success');
      expect(attempts).toBe(3);
    }, 10000);

    test('should not retry validation errors', async () => {
      const fn = jest.fn().mockRejectedValue(new Error('Validation error: invalid input'));
      
      await expect(retryWithBackoff(fn)).rejects.toThrow('Validation error');
      expect(fn).toHaveBeenCalledTimes(1);
    });

    test('should respect max delay', async () => {
      const start = Date.now();
      const fn = jest.fn()
        .mockRejectedValueOnce(new Error('Network error'))
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValue('success');
      
      await retryWithBackoff(fn, { 
        maxRetries: 2, 
        baseDelay: 1000, 
        maxDelay: 2000 
      });
      
      const duration = Date.now() - start;
      // Should be around 1s + 2s = 3s, but not more than ~4s with jitter
      expect(duration).toBeLessThan(5000);
      expect(fn).toHaveBeenCalledTimes(3);
    }, 10000);
  });

  describe('CircuitBreaker - Real Scenarios', () => {
    test('should prevent cascade failures', async () => {
      const breaker = new CircuitBreaker(3, 1000, 'test-cascade');
      const failingFn = jest.fn().mockRejectedValue(new Error('Service down'));
      
      // Fail 3 times to open circuit
      for (let i = 0; i < 3; i++) {
        try {
          await breaker.execute(failingFn);
        } catch {
          // Expected
        }
      }
      
      expect(breaker.getState()).toBe('open');
      expect(failingFn).toHaveBeenCalledTimes(3);
      
      // Next calls should be rejected immediately
      await expect(breaker.execute(failingFn)).rejects.toThrow('Circuit breaker is open');
      expect(failingFn).toHaveBeenCalledTimes(3); // No additional calls
    });

    test('should recover after timeout', async () => {
      const breaker = new CircuitBreaker(2, 200, 'test-recovery');
      const error = new Error('Temporary failure');
      
      // Open circuit
      for (let i = 0; i < 2; i++) {
        try {
          await breaker.execute(() => Promise.reject(error));
        } catch {
          // Expected
        }
      }
      
      expect(breaker.getState()).toBe('open');
      
      // Wait for timeout
      await new Promise(resolve => setTimeout(resolve, 250));
      
      // Should enter half-open and succeed
      const successFn = jest.fn().mockResolvedValue('recovered');
      const result = await breaker.execute(successFn);
      
      expect(result).toBe('recovered');
      expect(breaker.getState()).toBe('closed');
    }, 5000);
  });
});

