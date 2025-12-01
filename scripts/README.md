# Setup Scripts

## Neon Database Setup

Run the Neon setup script to create the database project:

```bash
./scripts/setup-neon.sh
```

This will:
1. Create a Neon project named `green-industry-sales` in us-west-2
2. Create a database branch
3. Output the connection string
4. Provide instructions to run the schema

After running, execute the schema:

```bash
psql "$NEON_DATABASE_URL" -f apps/backend/src/schema.sql
```

## Neon Database Backups

Set up daily database backups with 7-day retention:

```bash
./scripts/setup-neon-backups.sh
```

This will:
1. Configure Neon PITR (Point-in-Time Recovery) information
2. Create S3 bucket `green-industry-sales-db-backups` in us-west-2
3. Set lifecycle policy to keep backups for 7 days
4. Update IAM permissions for backup Lambda
5. Create EventBridge rule for daily backups (3 AM UTC)

After setup, deploy the backup Lambda:

```bash
./scripts/deploy-backup-lambda.sh
```

**Note**: The backup Lambda requires `pg_dump` which is not available in standard Node.js Lambda runtime.

**Solutions:**
1. **Create Lambda Layer** (Recommended):
   ```bash
   ./scripts/create-pg-layer.sh
   ./scripts/update-backup-lambda-layer.sh
   ```

2. **Use SQL-based backup** (Alternative, no pg_dump needed):
   - Use `apps/backend/src/backup/sqlBackup.ts` instead
   - Works with standard Lambda runtime
   - See `docs/BACKUP_BLOCKER_EXPLANATION.md` for details

3. **Rely on Neon PITR** (Simplest):
   - Neon's built-in Point-in-Time Recovery (automatic, 7-30 days)
   - No Lambda function needed

## AWS Resources Setup

Run the AWS setup script to create all necessary AWS resources:

```bash
./scripts/setup-aws.sh
```

This will create:
- S3 bucket for Lambda deployment packages (us-west-2)
- IAM role for Lambda functions with permissions for SES, S3, and Secrets Manager
- EventBridge rules for nightly sync and daily summary emails

**Note**: Make sure you have AWS CLI configured with appropriate credentials:
```bash
aws configure
```

## Manual Setup

If you prefer to set up manually:

### Neon

1. Login to Neon: `neonctl auth`
2. Create project: `neonctl projects create --name green-industry-sales --region us-west-2`
3. Get connection string: `neonctl connection-string --project-id <project-id>`
4. Run schema: `psql "$NEON_DATABASE_URL" -f apps/backend/src/schema.sql

### Neon Backups

1. Create S3 bucket in us-west-2: `aws s3 mb s3://green-industry-sales-db-backups --region us-west-2`
2. Enable versioning: `aws s3api put-bucket-versioning --bucket green-industry-sales-db-backups --versioning-configuration Status=Enabled --region us-west-2`
3. Set lifecycle policy (7 day retention): See `setup-neon-backups.sh` for policy JSON
4. Create EventBridge rule: `aws events put-rule --name green-industry-sales-daily-backup --schedule-expression "cron(0 3 * * ? *)" --region us-west-2`

### AWS

1. Create S3 bucket for Lambda deployments (us-west-2)
2. Create IAM role with Lambda execution permissions
3. Attach policies for SES, S3 access
4. Create EventBridge rules for scheduled tasks
5. Configure SES email domain/addresses
