import { computeMarginDollars } from '../reports/summaryQueries';

describe('computeMarginDollars', () => {
  const baseInput = {
    grossProfit: 1000,
    shippingProfit: 200,
    returnCost: 50,
    platformFees: 300,
    paymentProcessingFees: 40,
    monthlyOperationalCosts: 100,
    infrastructureCosts: 60,
    customOrdersRevenue: 150,
    totalRevenue: 2000,
  };

  it('includes platform fees for monthly/quarterly/yearly style calculations', () => {
    const margin = computeMarginDollars({
      ...baseInput,
      includePlatformFees: true,
    });

    // 1000 + 200 - 50 - 300 - 40 - 100 - 60 + 150 = 800
    expect(margin).toBe(800);
  });

  it('excludes platform fees for daily/weekly calculations', () => {
    const margin = computeMarginDollars({
      ...baseInput,
      includePlatformFees: false,
    });

    // Platform fees omitted: 1000 + 200 - 50 - 0 - 40 - 100 - 60 + 150 = 1100
    expect(margin).toBe(1100);
  });

  it('forces margin to zero when revenue is zero to avoid negative noise', () => {
    const margin = computeMarginDollars({
      ...baseInput,
      totalRevenue: 0,
      includePlatformFees: false,
    });

    expect(margin).toBe(0);
  });
});
