/**
 * Database Backup Lambda Handler
 * 
 * Creates daily pg_dump backups of Neon database and stores them in S3.
 * 
 * Note: This requires pg_dump to be available in the Lambda environment.
 * For production, consider using a Lambda layer with PostgreSQL client tools
 * or a container image Lambda.
 */

import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { exec } from 'child_process';
import { promisify } from 'util';
import { logger } from '../utils/logger.js';

const execAsync = promisify(exec);
// S3 client for us-west-2 (backup bucket region)
const s3Client = new S3Client({ region: 'us-west-2' });

interface BackupResult {
  success: boolean;
  backupPath?: string;
  error?: string;
  size?: number;
}

/**
 * Create a database backup using pg_dump
 */
async function createBackup(
  databaseUrl: string,
  backupPath: string
): Promise<BackupResult> {
  const log = logger.child({ operation: 'db_backup' });
  
  try {
    log.info('Starting database backup');
    
    // Extract connection details from URL for pg_dump
    // Format: postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host:port/database
    const url = new URL(databaseUrl);
    const host = url.hostname;
    const port = url.port || '5432';
    const database = url.pathname.slice(1); // Remove leading /
    const user = url.username;
    const password = url.password;
    
    // Set PGPASSWORD environment variable for pg_dump
    const env = {
      ...process.env,
      PGPASSWORD: password,
    };
    
    // Create backup using pg_dump
    // Note: pg_dump must be available in Lambda environment
    // Consider using a Lambda layer or container image
    const pgDumpCommand = `pg_dump -h ${host} -p ${port} -U ${user} -d ${database} -F c -f ${backupPath}`;
    
    log.info('Executing pg_dump', { host, port, database, user });
    const { stdout, stderr } = await execAsync(pgDumpCommand, { env });
    
    if (stderr && !stderr.includes('WARNING')) {
      log.warn('pg_dump warnings', { stderr });
    }
    
    // Get file size
    const { stdout: sizeOutput } = await execAsync(`stat -f%z ${backupPath}`, { env });
    const size = parseInt(sizeOutput.trim(), 10);
    
    log.info('Backup created successfully', { backupPath, size });
    
    return {
      success: true,
      backupPath,
      size,
    };
  } catch (error) {
    log.error('Backup failed', error as Error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Upload backup to S3
 */
async function uploadToS3(
  backupPath: string,
  bucket: string,
  key: string
): Promise<void> {
  const log = logger.child({ operation: 's3_upload' });
  
  try {
    log.info('Uploading backup to S3', { bucket, key });
    
    // Read backup file
    const { readFile } = await import('fs/promises');
    const backupData = await readFile(backupPath);
    
    // Upload to S3
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: backupData,
      ContentType: 'application/octet-stream',
      ServerSideEncryption: 'AES256',
    });
    
    await s3Client.send(command);
    log.info('Backup uploaded to S3 successfully', { bucket, key });
  } catch (error) {
    log.error('S3 upload failed', error as Error);
    throw error;
  }
}

/**
 * Lambda handler for database backup
 */
export async function handler(): Promise<{ statusCode: number; body: string }> {
  const log = logger.child({ service: 'db_backup' });
  
  try {
    // Get configuration from environment
    const databaseUrl = process.env.NEON_DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('NEON_DATABASE_URL environment variable is required');
    }
    
    const backupBucket = process.env.BACKUP_BUCKET_NAME || 'green-industry-sales-db-backups';
    const awsRegion = process.env.AWS_REGION || 'us-west-2';
    
    // Generate backup filename with timestamp
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
    const backupKey = `daily/backup-${timestamp}.dump`;
    const localBackupPath = `/tmp/backup-${timestamp}.dump`;
    
    log.info('Starting daily database backup', { backupBucket, backupKey, region: 'us-west-2' });
    
    // Create backup
    const backupResult = await createBackup(databaseUrl, localBackupPath);
    
    if (!backupResult.success) {
      throw new Error(`Backup failed: ${backupResult.error}`);
    }
    
    // Upload to S3
    await uploadToS3(localBackupPath, backupBucket, backupKey);
    
    // Cleanup local file
    try {
      const { unlink } = await import('fs/promises');
      await unlink(localBackupPath);
    } catch (error) {
      log.warn('Failed to cleanup local backup file', { error: error instanceof Error ? error.message : String(error) });
    }
    
    log.info('Backup completed successfully', {
      backupKey,
      size: backupResult.size,
    });
    
    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        message: 'Backup completed successfully',
        backupKey,
        size: backupResult.size,
      }),
    };
  } catch (error) {
    log.error('Backup handler failed', error as Error);
    
    return {
      statusCode: 500,
      body: JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }),
    };
  }
}

// For local testing
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('dbBackup.ts')) {
  // Load .env file for local development
  if (process.env.NODE_ENV !== 'production') {
    try {
      const { config } = await import('dotenv');
      config({ path: '.env' });
    } catch {
      // dotenv not available, skip
    }
  }
  
  handler()
    .then(result => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.statusCode === 200 ? 0 : 1);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

