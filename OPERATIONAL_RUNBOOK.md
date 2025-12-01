# Operational Runbook - Green Industry Sales Platform

## 🚨 Emergency Procedures

### System Down
1. **Check CloudWatch Logs**
   ```bash
   aws logs tail /aws/lambda/green-industry-sales-sync --region us-west-2 --since 1h
   ```

2. **Check Database Connection**
   ```bash
   psql $NEON_DATABASE_URL -c "SELECT 1;"
   ```

3. **Restart Lambda Functions** (if needed)
   ```bash
   aws lambda update-function-configuration \
     --function-name green-industry-sales-sync \
     --region us-west-2 \
     --environment Variables="{...}" \
     --no-cli-pager
   ```

### Data Sync Failed
1. **Check Last Sync**
   ```sql
   SELECT * FROM sync_log ORDER BY started_at DESC LIMIT 5;
   ```

2. **Manual Retry**
   ```bash
   cd apps/backend
   node dist/sync/syncRunner.js
   ```

3. **Check Store Credentials**
   - Verify API keys in AWS Parameter Store
   - Test connection manually

### API Not Responding
1. **Check API Gateway**
   ```bash
   aws apigateway get-rest-apis --region us-west-2
   ```

2. **Check Lambda Function**
   ```bash
   aws lambda invoke \
     --function-name green-industry-sales-api \
     --region us-west-2 \
     --payload '{"httpMethod":"GET","path":"/health"}' \
     response.json
   ```

3. **Restart API** (if needed)
   - Redeploy Lambda function

---

## 📋 Daily Operations

### Morning Checklist
- [ ] Check sync logs (should have run at 2 AM UTC)
- [ ] Verify email reports sent (if applicable)
- [ ] Check for CloudWatch alarms
- [ ] Review cost dashboard

### Weekly Tasks
- [ ] Review sync success rates
- [ ] Check data quality metrics
- [ ] Review customer growth
- [ ] Verify backup integrity

### Monthly Tasks
- [ ] Review costs vs budget
- [ ] Performance optimization review
- [ ] Security audit
- [ ] Update documentation

---

## 🔧 Common Issues & Solutions

### Issue: Sync Failing
**Symptoms**: No new orders, errors in logs
**Solution**:
1. Check API credentials
2. Verify rate limits not exceeded
3. Check database connection
4. Review error logs for specific issue

### Issue: High Costs
**Symptoms**: AWS bill higher than expected
**Solution**:
1. Check Cost Explorer for breakdown
2. Review Lambda invocations
3. Check for runaway processes
4. Optimize Lambda memory/timeout

### Issue: Slow Reports
**Symptoms**: Reports take too long to generate
**Solution**:
1. Refresh materialized views
2. Add database indexes
3. Optimize queries
4. Consider caching

---

## 📞 Escalation

### Level 1: On-Call Engineer
- System errors
- Sync failures
- API issues

### Level 2: Senior Engineer
- Data corruption
- Security incidents
- Performance degradation

### Level 3: CTO/Architect
- Complete system outage
- Data loss
- Compliance issues

---

## 🔐 Security Procedures

### Credential Rotation
- Rotate API keys quarterly
- Update Lambda environment variables
- Revoke old credentials

### Access Control
- Review IAM permissions monthly
- Remove unused access
- Audit who has database access

### Incident Response
1. Contain breach
2. Assess damage
3. Notify stakeholders
4. Document incident
5. Implement fixes

---

## 📊 Health Checks

### System Health
```bash
# Check all Lambda functions
aws lambda list-functions --region us-west-2 --query 'Functions[?contains(FunctionName, `green-industry-sales`)].FunctionName'

# Check database
psql $NEON_DATABASE_URL -c "SELECT COUNT(*) FROM orders WHERE placed_at > NOW() - INTERVAL '7 days';"

# Check API
curl https://YOUR_API_ID.execute-api.us-west-2.amazonaws.com/prod/health
```

### Data Quality
```sql
-- Check for missing data
SELECT 
  COUNT(*) FILTER (WHERE customer_id IS NULL) as orders_without_customer,
  COUNT(*) FILTER (WHERE total_gross IS NULL) as orders_without_total
FROM orders
WHERE placed_at > NOW() - INTERVAL '7 days';
```

---

## 🚀 Deployment Procedures

### Deploy Lambda Functions
```bash
./scripts/deploy-lambdas.sh
```

### Update Environment Variables
```bash
./scripts/update-lambda-env.sh
```

### Database Migration
```bash
psql $NEON_DATABASE_URL -f apps/backend/src/migrations/MIGRATION_NAME.sql
```

---

## 📈 Performance Monitoring

### Key Metrics to Watch
- Lambda execution time
- Database query performance
- API response times
- Error rates
- Cost per operation

### Dashboards
- CloudWatch Dashboard (AWS Console)
- Cost Explorer (AWS Console)
- Custom dashboard (if built)

---

## 🔄 Backup & Recovery

### Backup Strategy
- **Neon PITR**: Automatic point-in-time recovery (7-30 days depending on plan)
- **S3 Daily Backups**: pg_dump backups stored in `green-industry-sales-db-backups` (us-west-2)
  - Retention: 7 days (automatically deleted by lifecycle policy)
  - Schedule: Daily at 3 AM UTC via EventBridge
  - Location: `s3://green-industry-sales-db-backups/daily/`
- **S3**: Lambda deployment packages
- **Code**: Git repository

### Recovery Procedures

#### From Neon PITR (Recommended)
1. Identify restore point (timestamp)
2. Use Neon Console or `neonctl branches restore`
3. Verify data integrity
4. Resume operations

#### From S3 Backup
1. List available backups:
   ```bash
   aws s3 ls s3://green-industry-sales-db-backups/daily/ --region us-west-2
   ```
2. Download backup:
   ```bash
   aws s3 cp s3://green-industry-sales-db-backups/daily/backup-YYYY-MM-DD.dump ./backup.dump --region us-west-2
   ```
3. Restore to database:
   ```bash
   pg_restore -d "$NEON_DATABASE_URL" -F c backup.dump
   ```
4. Verify data integrity
5. Resume operations

### Backup Verification
```bash
# Check recent backups in S3
aws s3 ls s3://green-industry-sales-db-backups/daily/ --region us-west-2 --recursive

# Check backup Lambda function status
aws lambda get-function --function-name green-industry-sales-backup --region us-west-2

# Check backup Lambda logs
aws logs tail /aws/lambda/green-industry-sales-backup --region us-west-2 --since 7d
```

---

## 📝 Change Management

### Before Making Changes
1. Test in development
2. Review with team
3. Document changes
4. Plan rollback

### After Making Changes
1. Monitor for 24 hours
2. Verify functionality
3. Update documentation
4. Communicate to team

