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

## AWS Resources Setup

Run the AWS setup script to create all necessary AWS resources:

```bash
./scripts/setup-aws.sh
```

This will create:
- S3 bucket for Lambda deployment packages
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
4. Run schema: `psql "$NEON_DATABASE_URL" -f apps/backend/src/schema.sql`

### AWS

1. Create S3 bucket for Lambda deployments
2. Create IAM role with Lambda execution permissions
3. Attach policies for SES, S3 access
4. Create EventBridge rules for scheduled tasks
5. Configure SES email domain/addresses

