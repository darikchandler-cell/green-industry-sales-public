# Monitoring & Alerting Setup Guide

## ✅ Implementation Complete

### Features Implemented

1. **Beautiful Tailwind-Style Alert Emails** ✅
   - Professional HTML email templates
   - Color-coded by severity (critical/warning/info)
   - Responsive design
   - Sent to: `alerts@hollowventures.com`

2. **Automated Testing** ✅
   - Jest test framework configured
   - Unit tests for SKU normalization
   - Error recovery tests
   - Integration tests

3. **Error Recovery** ✅
   - Exponential backoff retry logic
   - Circuit breaker pattern
   - Idempotency support
   - Automatic error classification

4. **CloudWatch Monitoring** ✅
   - Custom metrics for sync operations
   - API performance tracking
   - Error rate monitoring

---

## 📧 Alert Email Configuration

**Alert Recipient**: `alerts@hollowventures.com`

Alerts are automatically sent for:
- **Critical**: System failures, database outages, complete sync failures
- **Warning**: Sync errors, high error rates, cost thresholds
- **Info**: Maintenance, updates, system changes

### Alert Types

1. **Sync Failures**
   - Individual store failures
   - Complete system failures
   - Includes error details and counts

2. **Database Failures**
   - Connection failures
   - Query failures
   - Includes error messages

3. **High Error Rates**
   - API error rate > threshold
   - Sync error rate > threshold
   - Includes metrics and time windows

4. **Cost Alerts**
   - Budget threshold exceeded
   - Includes current cost vs budget

---

## 🧪 Running Tests

### Run All Tests
```bash
cd apps/backend
npm test
```

### Run with Coverage
```bash
npm run test:coverage
```

### Watch Mode
```bash
npm run test:watch
```

### Test Specific File
```bash
npm test -- skuNormalization.test.ts
```

---

## 🔄 Error Recovery Features

### Automatic Retry
- Exponential backoff (1s, 2s, 4s, ...)
- Jitter to prevent thundering herd
- Configurable max retries
- Smart error classification (retryable vs non-retryable)

### Circuit Breaker
- Prevents cascade failures
- Opens after threshold failures
- Auto-recovery after timeout
- Per-platform circuit breakers

### Idempotency
- Prevents duplicate operations
- Key-based deduplication
- Automatic result caching

---

## 📊 CloudWatch Metrics

### Sync Metrics
- `Sync.OrdersProcessed` - Orders synced per store
- `Sync.ItemsProcessed` - Items synced per store
- `Sync.Errors` - Error count per store
- `Sync.Duration` - Sync duration in seconds

### API Metrics
- `API.Requests` - Request count per endpoint
- `API.StatusCode` - Status codes per endpoint
- `API.Duration` - Response time per endpoint
- `API.Errors` - Error count per endpoint

### Viewing Metrics
```bash
# View in AWS Console
aws cloudwatch get-metric-statistics \
  --namespace GreenIndustrySales \
  --metric-name Sync.OrdersProcessed \
  --start-time $(date -u -d '1 hour ago' +%Y-%m-%dT%H:%M:%S) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%S) \
  --period 3600 \
  --statistics Sum \
  --region us-west-2
```

---

## 🚨 Setting Up CloudWatch Alarms

Run the setup script:
```bash
./scripts/setup-monitoring.sh
```

This creates alarms for:
- Lambda function errors
- Sync failures
- API error rates

---

## 📝 Next Steps

1. **Update Environment Variable**
   ```bash
   # In apps/backend/.env, ensure:
   ALERT_EMAIL_TO=alerts@hollowventures.com
   ```

2. **Verify Alert Email Works**
   ```bash
   cd apps/backend
   node -e "import('./dist/monitoring/alerts.js').then(m => m.sendInfoAlert('Test Alert', 'This is a test of the alert system')).then(() => console.log('✅ Alert sent')).catch(e => console.error('Error:', e.message));"
   ```

3. **Run Tests**
   ```bash
   npm test
   ```

4. **Deploy Updated Code**
   ```bash
   ./scripts/deploy-lambdas.sh
   ```

---

## ✅ Verification Checklist

- [ ] Alert emails sent to `alerts@hollowventures.com`
- [ ] Tests pass: `npm test`
- [ ] Error recovery working (retry logic)
- [ ] Circuit breakers preventing cascades
- [ ] CloudWatch metrics being sent
- [ ] CloudWatch alarms configured

---

## 🎨 Alert Email Preview

Alerts include:
- **Header**: Green Industry Sales branding
- **Severity Banner**: Color-coded (red/yellow/blue)
- **Details Grid**: Key-value pairs in cards
- **Action Button**: Link to view details (if applicable)
- **Footer**: Timestamp and system info

All styled with Tailwind-inspired CSS for professional appearance.

