# Database Backup Blocker Explanation

## The Problem

The backup Lambda function requires `pg_dump`, but **AWS Lambda's standard Node.js runtime doesn't include PostgreSQL client tools**.

### Technical Details

1. **Lambda Runtime Environment**: Lambda uses a minimal Amazon Linux 2 environment that only includes:
   - Node.js runtime
   - Basic system libraries
   - AWS SDK (for some runtimes)

2. **Missing Dependencies**: PostgreSQL client tools (`pg_dump`, `pg_restore`, `psql`) are **not included** because:
   - They're large binaries (~10-20MB)
   - They require PostgreSQL client libraries
   - Most Lambda functions don't need them

3. **What Happens**: When the Lambda tries to execute `pg_dump`, it fails with:
   ```
   /bin/sh: pg_dump: command not found
   ```

## Solutions

### Option 1: Lambda Layer with PostgreSQL Tools (Recommended)

Create a Lambda Layer that includes `pg_dump` and required libraries.

**Pros:**
- Works with standard Node.js Lambda runtime
- Reusable across multiple functions
- Easy to update

**Cons:**
- Requires building and maintaining the layer
- Adds ~20MB to Lambda package size

**Implementation**: See `scripts/create-pg-layer.sh`

### Option 2: Container Image Lambda

Package the Lambda function as a Docker container with PostgreSQL tools pre-installed.

**Pros:**
- Full control over the environment
- Can include any tools you need
- Easier to test locally

**Cons:**
- Requires Docker knowledge
- Larger deployment size
- Slower cold starts

**Implementation**: See `apps/backend/Dockerfile.backup`

### Option 3: SQL-Based Backup (Alternative)

Instead of using `pg_dump`, export data using SQL queries through the Neon connection.

**Pros:**
- No external tools needed
- Works with standard Lambda runtime
- Uses existing Neon connection

**Cons:**
- More complex to implement
- Doesn't preserve all PostgreSQL-specific features
- Slower for large databases

**Implementation**: See `apps/backend/src/backup/sqlBackup.ts`

### Option 4: Use Neon's Built-in PITR (Simplest)

Rely on Neon's automatic Point-in-Time Recovery instead of manual backups.

**Pros:**
- No code required
- Automatic and reliable
- Instant restore capability
- 7-30 days retention (depending on plan)

**Cons:**
- Tied to Neon platform
- Less control over backup format
- Requires Neon console/API for restore

## Recommendation

For production, use **Option 1 (Lambda Layer)** or **Option 4 (Neon PITR)**:

- **If you need S3 backups**: Use Lambda Layer with pg_dump
- **If Neon PITR is sufficient**: Skip the Lambda function entirely

The current setup supports both approaches - you can use Neon PITR immediately while setting up the Lambda Layer for S3 backups.

