# Missing Features & Future Enhancements

## ✅ Recently Added
- Daily sales using materialized view (`sku_sales_daily`)
- Price history tracking (COGS and list price over time)
- Customer retention metrics and cohort analysis
- Pricing analysis (discounts, price per unit trends)

## 🔴 High Priority Missing Features

### 1. **Data Export Functionality**
- CSV/Excel export for all reports
- PDF reports for executive summaries
- Scheduled email reports (beyond daily summary)
- **Impact**: Users need to export data for external analysis
- **Effort**: Medium (2-3 days)

### 2. **Drill-Down & Navigation**
- Click through from summary to detail views
- SKU detail pages showing all sales history
- Customer detail pages with full order history
- Store detail pages with performance metrics
- **Impact**: Better user experience, deeper insights
- **Effort**: Medium (3-4 days)

### 3. **Billing vs Shipping Address Analysis**
- Currently only using shipping addresses
- Billing address data available but not analyzed
- Geographic analysis should include both
- **Impact**: More accurate location-based insights
- **Effort**: Low (1 day)

### 4. **SKU Alias Management**
- Show raw SKU to normalized SKU mappings
- Display SKU normalization rules
- Manage SKU aliases in UI
- **Impact**: Better understanding of data normalization
- **Effort**: Medium (2 days)

### 5. **Real-Time Updates**
- WebSocket or polling for live data
- Auto-refresh dashboards
- Live sync status updates
- **Impact**: More responsive, real-time insights
- **Effort**: High (5-7 days)

## 🟡 Medium Priority Features

### 6. **Advanced Filtering & Search**
- Multi-select filters (status, platform, date ranges)
- Full-text search across orders, customers, SKUs
- Saved filter presets
- **Impact**: Better data exploration
- **Effort**: Medium (3-4 days)

### 7. **Custom Dashboards**
- User-configurable dashboard layouts
- Custom KPI widgets
- Drag-and-drop dashboard builder
- **Impact**: Personalized experience
- **Effort**: High (7-10 days)

### 8. **Alerts & Notifications**
- Threshold-based alerts (low margin, high refund rate)
- Email/SMS notifications
- Alert configuration UI
- **Impact**: Proactive issue detection
- **Effort**: Medium (4-5 days)

### 9. **Currency Handling**
- Multi-currency support
- Currency conversion
- Currency-specific reports
- **Impact**: International business support
- **Effort**: Medium (3-4 days)

### 10. **Order Lifecycle Tracking**
- Time between order placed and fulfilled
- Average fulfillment time by store
- Order status transition tracking
- **Impact**: Operational efficiency insights
- **Effort**: Medium (2-3 days)

## 🟢 Nice-to-Have Features

### 11. **Predictive Analytics**
- Sales forecasting
- Demand prediction
- Churn prediction
- **Impact**: Strategic planning
- **Effort**: High (10+ days, requires ML)

### 12. **Seasonality Analysis**
- Monthly/yearly patterns
- Holiday impact analysis
- Trend detection
- **Impact**: Better planning
- **Effort**: Medium (4-5 days)

### 13. **Product Velocity Metrics**
- Days to sell out
- Inventory turnover
- Slow-moving SKU identification
- **Impact**: Inventory optimization
- **Effort**: Medium (3-4 days)

### 14. **Custom Order Metadata Analysis**
- Parse Stripe metadata JSONB
- Custom order type analysis
- Payment link vs invoice comparison
- **Impact**: Better custom order insights
- **Effort**: Low (1-2 days)

### 15. **Sync Log Details Analysis**
- Parse sync log details JSONB
- Error analysis and patterns
- Sync performance optimization insights
- **Impact**: Better operational monitoring
- **Effort**: Low (1-2 days)

### 16. **Mobile App**
- Native mobile app
- Push notifications
- Mobile-optimized dashboards
- **Impact**: On-the-go access
- **Effort**: High (15+ days)

### 17. **API Documentation**
- Swagger/OpenAPI docs
- API explorer
- Rate limit documentation
- **Impact**: Better developer experience
- **Effort**: Low (1-2 days)

### 18. **Data Quality Monitoring**
- Missing data detection
- Data validation rules
- Data quality score
- **Impact**: Ensure data accuracy
- **Effort**: Medium (3-4 days)

## 📊 Database Features Not Fully Utilized

### Currently Underutilized:
1. **`sku_current_price` VIEW** - Not used in any API
2. **`sku_aliases` table** - Not displayed anywhere
3. **`billing_*` fields** - Only shipping addresses used
4. **`price_per_unit`, `line_subtotal`** - Not analyzed for discount patterns
5. **`metadata` JSONB fields** - Not parsed in custom_orders or sync_log
6. **`currency` field** - Assumed USD everywhere
7. **`updated_at` vs `placed_at`** - Order lifecycle not tracked

### Materialized View Usage:
- ✅ `sku_sales_daily` - Now used in daily-sales API
- ✅ Auto-refresh implemented - Lambda function runs daily at 3 AM UTC via EventBridge

## 🎯 Recommended Next Steps

### Immediate (This Week):
1. Add export functionality (CSV/Excel)
2. Add billing address to geographic analysis
3. Create SKU detail pages with drill-down

### Short Term (Next 2 Weeks):
4. Add real-time updates (polling)
5. Add advanced filtering
6. Parse custom order metadata

### Medium Term (Next Month):
7. Add alerts & notifications
8. Add order lifecycle tracking
9. Add seasonality analysis

### Long Term (Next Quarter):
10. Predictive analytics
11. Custom dashboards
12. Mobile app

## 💡 Quick Wins (High Impact, Low Effort)

1. **Billing Address Analysis** (1 day) - Use existing data
2. **SKU Alias Display** (1 day) - Show normalization mappings
3. **Export to CSV** (2 days) - Simple file download
4. **Price History Chart** (2 days) - Visualize COGS trends
5. **Customer Retention Dashboard** (2 days) - Use new API

