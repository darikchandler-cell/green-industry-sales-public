/**
 * Customer Functions Tests
 */

import { findOrCreateCustomer, updateCustomerStats } from '../db/customers.js';
import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';

// Mock database for testing
jest.mock('../db.js', () => ({
  initDatabase: jest.fn(),
  query: jest.fn(),
  queryOne: jest.fn(),
}));

describe('Customer Functions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('findOrCreateCustomer', () => {
    test('should find existing customer by email', async () => {
      const mockCustomer = {
        id: 1,
        email: 'test@example.com',
        total_orders: 5,
        total_revenue: 1000,
      };
      
      (require('../db.js').queryOne as jest.Mock)
        .mockResolvedValueOnce(mockCustomer)
        .mockResolvedValueOnce(null);
      
      const customerId = await findOrCreateCustomer({
        email: 'test@example.com',
        firstName: 'Test',
        lastName: 'User',
      });
      
      expect(customerId).toBe(1);
    });

    test('should create new customer if not found', async () => {
      (require('../db.js').queryOne as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      
      (require('../db.js').query as jest.Mock).mockResolvedValueOnce([{ id: 2 }]);
      
      const customerId = await findOrCreateCustomer({
        email: 'new@example.com',
        firstName: 'New',
        lastName: 'User',
      });
      
      expect(customerId).toBe(2);
      expect(require('../db.js').query).toHaveBeenCalled();
    });
  });

  describe('updateCustomerStats', () => {
    test('should update customer statistics', async () => {
      const orderDate = new Date('2024-01-15');
      const orderAmount = 100.50;
      
      await updateCustomerStats(1, orderDate, orderAmount);
      
      expect(require('../db.js').query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE customers'),
        expect.arrayContaining([orderAmount, orderDate, 1])
      );
    });
  });
});

