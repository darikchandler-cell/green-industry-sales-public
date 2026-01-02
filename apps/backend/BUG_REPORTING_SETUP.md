# Bug Reporting System Setup

The bug reporting system automatically detects user issues and bugs, then:
1. Sends detailed email reports to `darikchandler@gmail.com`
2. Creates GitHub issue tickets in the repository

## Environment Variables

Add these environment variables to enable bug reporting:

```bash
# GitHub Integration (required for issue creation)
GITHUB_TOKEN=your_github_personal_access_token
GITHUB_REPO_OWNER=darikchandler-cell
GITHUB_REPO_NAME=green-industry-sales

# Email is already configured via AWS SES
# Ensure ALERT_EMAIL_FROM is set (already required)
```

## GitHub Token Setup

1. Go to GitHub Settings → Developer settings → Personal access tokens → Tokens (classic)
2. Generate a new token with these scopes:
   - `repo` (full control of private repositories)
   - Or at minimum: `public_repo` (if repo is public)
3. Copy the token and set it as `GITHUB_TOKEN` environment variable

## How It Works

### Automatic Detection

The system automatically reports bugs when:

1. **API Errors**: Any unhandled errors in API endpoints (except 401 authentication errors to avoid spam)
2. **Sync Failures**: Critical sync failures (can be manually triggered)
3. **Database Errors**: Database connection or query failures
4. **External API Errors**: Failures from third-party APIs

### Bug Report Contents

Each bug report includes:

- **Error Details**: Error type, message, and full stack trace
- **Context**: API endpoint, HTTP method, user agent, IP address
- **Request Data**: Request body and query parameters (sanitized)
- **Environment**: Production/staging/development
- **Timestamp**: When the error occurred
- **Severity**: Automatically determined (low/medium/high/critical)
- **Category**: API, sync, database, validation, etc.

### Email Report

A detailed HTML email is sent to `darikchandler@gmail.com` with:
- Full error details
- Context information
- Link to GitHub issue (if created)

### GitHub Issue

A GitHub issue is created with:
- Proper labels (bug, auto-reported, priority, category)
- Full markdown-formatted details
- Deduplication (checks for similar existing issues)

## Manual Bug Reporting

You can manually report bugs from anywhere in the codebase:

```typescript
import { reportBug, createBugReport } from './utils/bugReporter.js';

// Simple usage
try {
  // ... some operation
} catch (error) {
  const bug = createBugReport(error as Error, {
    storeCode: 'store1',
    additionalContext: 'Custom context here',
  });
  await reportBug(bug);
}

// Advanced usage
await reportBug({
  title: 'Custom Bug Title',
  description: 'Detailed description of what went wrong',
  error: error,
  context: {
    storeCode: 'store1',
    userId: 'user123',
    customField: 'value',
  },
  severity: 'high',
  category: 'sync',
});
```

## Integration Points

### API Error Handler

Already integrated in `src/api/index.ts` - automatically reports all API errors (except 401 auth errors).

### Sync Processes

To add bug reporting to sync processes, wrap critical operations:

```typescript
import { reportBug, createBugReport } from '../utils/bugReporter.js';

try {
  // ... sync operation
} catch (error) {
  // Existing error handling...
  
  // Also report as bug
  const bug = createBugReport(error as Error, {
    storeCode: store.code,
    platform: 'woocommerce',
  });
  await reportBug(bug).catch(err => {
    logger.error('Failed to report bug', err);
  });
}
```

## Testing

To test the bug reporting system:

```bash
# Trigger a test error in the API
curl -X POST http://localhost:3002/test-endpoint \
  -H "Authorization: Bearer your-token" \
  -H "Content-Type: application/json" \
  -d '{"test": "data"}'
```

Or create a test script:

```typescript
import { reportBug, createBugReport } from './utils/bugReporter.js';

const testError = new Error('Test bug report');
const bug = createBugReport(testError, {
  path: '/test',
  method: 'GET',
  testContext: 'This is a test',
});

await reportBug(bug);
console.log('Test bug report sent!');
```

## Deduplication

The system automatically checks for similar existing GitHub issues to avoid duplicates. If a similar issue exists, it will:
- Log the existing issue number
- Still send the email report
- Not create a duplicate issue

## Disabling Bug Reporting

To disable bug reporting (e.g., in development):

1. Don't set `GITHUB_TOKEN` - issues won't be created, but emails will still be sent
2. Or modify the error handler to skip reporting in development mode

## Troubleshooting

### Issues not being created

- Check `GITHUB_TOKEN` is set and valid
- Check `GITHUB_REPO_OWNER` and `GITHUB_REPO_NAME` are correct
- Check token has `repo` scope
- Check repository exists and token has access

### Emails not being sent

- Check AWS SES is configured
- Check `ALERT_EMAIL_FROM` is set
- Check AWS credentials/permissions
- Check CloudWatch logs for email errors

### Too many duplicate issues

- The deduplication checks title similarity
- If you're getting duplicates, the titles may be too different
- Consider adjusting the deduplication logic in `bugReporter.ts`






