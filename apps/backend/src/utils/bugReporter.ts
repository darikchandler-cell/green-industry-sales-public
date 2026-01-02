/**
 * Bug Reporting Service
 * 
 * Automatically detects user issues/bugs and:
 * 1. Sends detailed email report to darikchandler@gmail.com
 * 2. Creates GitHub issue ticket
 * 
 * Integrated into error handling middleware and sync processes.
 */

import { Octokit } from '@octokit/rest';
import { sendEmail } from '../email/sendEmail.js';
import { logger } from './logger.js';

export interface BugReport {
  title: string;
  description: string;
  error?: Error;
  context?: {
    path?: string;
    method?: string;
    userId?: string;
    storeCode?: string;
    requestBody?: unknown;
    queryParams?: unknown;
    userAgent?: string;
    ip?: string;
    timestamp?: string;
    environment?: string;
    stack?: string;
    [key: string]: unknown;
  };
  severity?: 'low' | 'medium' | 'high' | 'critical';
  category?: 'api' | 'sync' | 'database' | 'authentication' | 'validation' | 'external-api' | 'other';
}

interface GitHubConfig {
  token: string;
  owner: string;
  repo: string;
}

let githubClient: Octokit | null = null;
let githubConfig: GitHubConfig | null = null;

/**
 * Initialize GitHub client
 */
function initGitHub(config: GitHubConfig): void {
  githubConfig = config;
  githubClient = new Octokit({
    auth: config.token,
  });
}

/**
 * Get or initialize GitHub client
 */
function getGitHubClient(): Octokit | null {
  if (!githubClient && process.env.GITHUB_TOKEN && process.env.GITHUB_REPO_OWNER && process.env.GITHUB_REPO_NAME) {
    initGitHub({
      token: process.env.GITHUB_TOKEN,
      owner: process.env.GITHUB_REPO_OWNER,
      repo: process.env.GITHUB_REPO_NAME,
    });
  }
  return githubClient;
}

/**
 * Generate a unique fingerprint for deduplication
 */
function generateFingerprint(bug: BugReport): string {
  const parts = [
    bug.category || 'other',
    bug.error?.name || 'Error',
    bug.context?.path || '',
    bug.error?.message?.substring(0, 100) || bug.title.substring(0, 100),
  ];
  return Buffer.from(parts.join('|')).toString('base64').substring(0, 50);
}

/**
 * Check if a similar issue already exists (to avoid duplicates)
 */
async function findExistingIssue(bug: BugReport): Promise<number | null> {
  const client = getGitHubClient();
  if (!client || !githubConfig) {
    return null;
  }

  try {
    // Search for issues with similar title
    const searchQuery = `repo:${githubConfig.owner}/${githubConfig.repo} is:issue is:open "${bug.title.substring(0, 50)}"`;
    const response = await client.rest.search.issuesAndPullRequests({
      q: searchQuery,
    });

    // Check if any open issues match
    for (const issue of response.data.items) {
      if (issue.title.includes(bug.title.substring(0, 30))) {
        return issue.number;
      }
    }
  } catch (error) {
    logger.warn('Failed to search for existing GitHub issues', error as Error);
  }

  return null;
}

/**
 * Create GitHub issue
 */
async function createGitHubIssue(bug: BugReport): Promise<number | null> {
  const client = getGitHubClient();
  if (!client || !githubConfig) {
    logger.warn('GitHub client not configured - skipping issue creation');
    return null;
  }

  try {
    // Check for existing similar issues
    const existingIssue = await findExistingIssue(bug);
    if (existingIssue) {
      logger.info('Similar issue already exists', { issueNumber: existingIssue });
      return existingIssue;
    }

    // Build issue body
    const issueBody = buildIssueBody(bug);

    // Determine labels
    const labels = determineLabels(bug);

    // Create issue
    const response = await client.rest.issues.create({
      owner: githubConfig.owner,
      repo: githubConfig.repo,
      title: bug.title,
      body: issueBody,
      labels: labels,
    });

    logger.info('GitHub issue created', { 
      issueNumber: response.data.number,
      url: response.data.html_url 
    });

    return response.data.number;
  } catch (error) {
    logger.error('Failed to create GitHub issue', error as Error, { bug: bug.title });
    return null;
  }
}

/**
 * Build GitHub issue body markdown
 */
function buildIssueBody(bug: BugReport): string {
  const lines: string[] = [];

  lines.push('## Bug Report');
  lines.push('');
  lines.push(`**Severity:** ${bug.severity || 'medium'}`);
  lines.push(`**Category:** ${bug.category || 'other'}`);
  lines.push(`**Timestamp:** ${bug.context?.timestamp || new Date().toISOString()}`);
  lines.push('');

  lines.push('### Description');
  lines.push(bug.description);
  lines.push('');

  if (bug.error) {
    lines.push('### Error Details');
    lines.push('```');
    lines.push(`Error: ${bug.error.name}`);
    lines.push(`Message: ${bug.error.message}`);
    if (bug.error.stack) {
      lines.push('');
      lines.push('Stack Trace:');
      lines.push(bug.error.stack);
    }
    lines.push('```');
    lines.push('');
  }

  if (bug.context) {
    lines.push('### Context');
    lines.push('');
    
    if (bug.context.path) {
      lines.push(`- **Path:** ${bug.context.method || 'GET'} ${bug.context.path}`);
    }
    if (bug.context.userId) {
      lines.push(`- **User ID:** ${bug.context.userId}`);
    }
    if (bug.context.storeCode) {
      lines.push(`- **Store Code:** ${bug.context.storeCode}`);
    }
    if (bug.context.userAgent) {
      lines.push(`- **User Agent:** ${bug.context.userAgent}`);
    }
    if (bug.context.ip) {
      lines.push(`- **IP Address:** ${bug.context.ip}`);
    }
    if (bug.context.environment) {
      lines.push(`- **Environment:** ${bug.context.environment}`);
    }
    lines.push('');

    if (bug.context.requestBody) {
      lines.push('### Request Body');
      lines.push('```json');
      lines.push(JSON.stringify(bug.context.requestBody, null, 2));
      lines.push('```');
      lines.push('');
    }

    if (bug.context.queryParams) {
      lines.push('### Query Parameters');
      lines.push('```json');
      lines.push(JSON.stringify(bug.context.queryParams, null, 2));
      lines.push('```');
      lines.push('');
    }

    // Add any additional context
    const additionalContext: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(bug.context)) {
      if (!['path', 'method', 'userId', 'storeCode', 'requestBody', 'queryParams', 'userAgent', 'ip', 'timestamp', 'environment', 'stack'].includes(key)) {
        additionalContext[key] = value;
      }
    }
    if (Object.keys(additionalContext).length > 0) {
      lines.push('### Additional Context');
      lines.push('```json');
      lines.push(JSON.stringify(additionalContext, null, 2));
      lines.push('```');
      lines.push('');
    }
  }

  lines.push('---');
  lines.push(`*Auto-generated bug report - ${new Date().toISOString()}*`);

  return lines.join('\n');
}

/**
 * Determine GitHub issue labels
 */
function determineLabels(bug: BugReport): string[] {
  const labels: string[] = ['bug', 'auto-reported'];

  // Severity labels
  if (bug.severity === 'critical') {
    labels.push('priority:critical');
  } else if (bug.severity === 'high') {
    labels.push('priority:high');
  } else if (bug.severity === 'medium') {
    labels.push('priority:medium');
  } else {
    labels.push('priority:low');
  }

  // Category labels
  if (bug.category) {
    labels.push(`category:${bug.category}`);
  }

  return labels;
}

/**
 * Get GitHub config safely
 */
function getGitHubConfig(): GitHubConfig | null {
  if (!githubConfig && process.env.GITHUB_TOKEN && process.env.GITHUB_REPO_OWNER && process.env.GITHUB_REPO_NAME) {
    initGitHub({
      token: process.env.GITHUB_TOKEN,
      owner: process.env.GITHUB_REPO_OWNER,
      repo: process.env.GITHUB_REPO_NAME,
    });
  }
  return githubConfig;
}

/**
 * Build email HTML content
 */
function buildEmailHtml(bug: BugReport, issueNumber?: number | null): string {
  const lines: string[] = [];

  lines.push('<!DOCTYPE html>');
  lines.push('<html>');
  lines.push('<head>');
  lines.push('<style>');
  lines.push('body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }');
  lines.push('.container { max-width: 800px; margin: 0 auto; padding: 20px; }');
  lines.push('.header { background: #f44336; color: white; padding: 20px; border-radius: 5px 5px 0 0; }');
  lines.push('.content { background: #f9f9f9; padding: 20px; border: 1px solid #ddd; }');
  lines.push('.section { margin-bottom: 20px; }');
  lines.push('.label { font-weight: bold; color: #555; }');
  lines.push('.error-box { background: #fff; border-left: 4px solid #f44336; padding: 15px; margin: 10px 0; }');
  lines.push('.code-block { background: #f5f5f5; padding: 10px; border-radius: 3px; font-family: monospace; white-space: pre-wrap; overflow-x: auto; }');
  lines.push('.footer { margin-top: 20px; padding-top: 20px; border-top: 1px solid #ddd; font-size: 12px; color: #666; }');
  lines.push('</style>');
  lines.push('</head>');
  lines.push('<body>');
  lines.push('<div class="container">');
  lines.push('<div class="header">');
  lines.push('<h1>🐛 Bug Report Detected</h1>');
  if (issueNumber) {
    lines.push(`<p>GitHub Issue: #${issueNumber}</p>`);
  }
  lines.push('</div>');
  lines.push('<div class="content">');

  lines.push('<div class="section">');
  lines.push('<h2>Summary</h2>');
  lines.push(`<p><span class="label">Title:</span> ${escapeHtml(bug.title)}</p>`);
  lines.push(`<p><span class="label">Severity:</span> ${bug.severity || 'medium'}</p>`);
  lines.push(`<p><span class="label">Category:</span> ${bug.category || 'other'}</p>`);
  lines.push(`<p><span class="label">Timestamp:</span> ${bug.context?.timestamp || new Date().toISOString()}</p>`);
  lines.push('</div>');

  lines.push('<div class="section">');
  lines.push('<h2>Description</h2>');
  lines.push(`<p>${escapeHtml(bug.description).replace(/\n/g, '<br>')}</p>`);
  lines.push('</div>');

  if (bug.error) {
    lines.push('<div class="section">');
    lines.push('<h2>Error Details</h2>');
    lines.push('<div class="error-box">');
    lines.push(`<p><span class="label">Error Type:</span> ${escapeHtml(bug.error.name)}</p>`);
    lines.push(`<p><span class="label">Message:</span> ${escapeHtml(bug.error.message)}</p>`);
    if (bug.error.stack) {
      lines.push('<p><span class="label">Stack Trace:</span></p>');
      lines.push(`<div class="code-block">${escapeHtml(bug.error.stack)}</div>`);
    }
    lines.push('</div>');
    lines.push('</div>');
  }

  if (bug.context) {
    lines.push('<div class="section">');
    lines.push('<h2>Context</h2>');
    if (bug.context.path) {
      lines.push(`<p><span class="label">Endpoint:</span> ${bug.context.method || 'GET'} ${escapeHtml(bug.context.path)}</p>`);
    }
    if (bug.context.userId) {
      lines.push(`<p><span class="label">User ID:</span> ${escapeHtml(String(bug.context.userId))}</p>`);
    }
    if (bug.context.storeCode) {
      lines.push(`<p><span class="label">Store Code:</span> ${escapeHtml(bug.context.storeCode)}</p>`);
    }
    if (bug.context.userAgent) {
      lines.push(`<p><span class="label">User Agent:</span> ${escapeHtml(bug.context.userAgent)}</p>`);
    }
    if (bug.context.ip) {
      lines.push(`<p><span class="label">IP Address:</span> ${escapeHtml(bug.context.ip)}</p>`);
    }
    if (bug.context.environment) {
      lines.push(`<p><span class="label">Environment:</span> ${escapeHtml(bug.context.environment)}</p>`);
    }
    lines.push('</div>');

    if (bug.context.requestBody) {
      lines.push('<div class="section">');
      lines.push('<h2>Request Body</h2>');
      lines.push(`<div class="code-block">${escapeHtml(JSON.stringify(bug.context.requestBody, null, 2))}</div>`);
      lines.push('</div>');
    }

    if (bug.context.queryParams) {
      lines.push('<div class="section">');
      lines.push('<h2>Query Parameters</h2>');
      lines.push(`<div class="code-block">${escapeHtml(JSON.stringify(bug.context.queryParams, null, 2))}</div>`);
      lines.push('</div>');
    }
  }

  lines.push('</div>');
  lines.push('<div class="footer">');
  lines.push(`<p>This is an automated bug report generated by the Revnitic monitoring system.</p>`);
  lines.push(`<p>Generated at: ${new Date().toISOString()}</p>`);
  if (issueNumber) {
    const config = getGitHubConfig();
    if (config) {
      lines.push(`<p>GitHub Issue: <a href="https://github.com/${config.owner}/${config.repo}/issues/${issueNumber}">#${issueNumber}</a></p>`);
    } else {
      lines.push(`<p>GitHub Issue: #${issueNumber}</p>`);
    }
  }
  lines.push('</div>');
  lines.push('</div>');
  lines.push('</body>');
  lines.push('</html>');

  return lines.join('\n');
}

/**
 * Escape HTML special characters
 */
function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  };
  return text.replace(/[&<>"']/g, (m) => map[m]);
}

/**
 * Determine severity from error
 */
function determineSeverity(error: Error, context?: BugReport['context']): BugReport['severity'] {
  // Critical: Database errors, authentication failures
  if (error.name === 'DatabaseError' || error.name === 'AuthenticationError') {
    return 'critical';
  }

  // High: API errors, sync failures
  if (error.name === 'APIError' || error.name === 'SyncError') {
    return 'high';
  }

  // Medium: Validation errors, external API issues
  if (error.name === 'ValidationError') {
    return 'medium';
  }

  // Check error message for keywords
  const message = error.message.toLowerCase();
  if (message.includes('timeout') || message.includes('connection') || message.includes('network')) {
    return 'high';
  }

  return 'medium';
}

/**
 * Determine category from error and context
 */
function determineCategory(error: Error, context?: BugReport['context']): BugReport['category'] {
  if (error.name === 'DatabaseError') {
    return 'database';
  }
  if (error.name === 'APIError' && context?.path) {
    return 'api';
  }
  if (error.name === 'SyncError') {
    return 'sync';
  }
  if (error.name === 'ValidationError') {
    return 'validation';
  }
  if (context?.path) {
    return 'api';
  }
  if (context?.storeCode) {
    return 'sync';
  }
  return 'other';
}

/**
 * Report a bug - sends email and creates GitHub issue
 */
export async function reportBug(bug: BugReport): Promise<{ emailSent: boolean; issueNumber: number | null }> {
  const log = logger.child({ action: 'reportBug' });

  // Auto-determine severity and category if not provided
  if (!bug.severity && bug.error) {
    bug.severity = determineSeverity(bug.error, bug.context);
  }
  if (!bug.category && bug.error) {
    bug.category = determineCategory(bug.error, bug.context);
  }

  // Ensure timestamp
  if (!bug.context) {
    bug.context = {};
  }
  if (!bug.context.timestamp) {
    bug.context.timestamp = new Date().toISOString();
  }
  if (!bug.context.environment) {
    bug.context.environment = process.env.NODE_ENV || 'development';
  }

  let issueNumber: number | null = null;
  let emailSent = false;

  // Create GitHub issue first (async, don't wait)
  const issuePromise = createGitHubIssue(bug).then((num) => {
    issueNumber = num;
    return num;
  }).catch((error) => {
    log.error('Failed to create GitHub issue', error as Error);
    return null;
  });

  // Send email
  try {
    const emailHtml = buildEmailHtml(bug);
    const emailText = buildEmailText(bug, issueNumber);
    
    await sendEmail(
      ['darikchandler@gmail.com'],
      `🐛 Bug Report: ${bug.title}`,
      emailHtml,
      emailText,
      undefined,
      process.env.AWS_REGION || 'us-west-2',
      'Revnitic Bug Reporter'
    );
    
    emailSent = true;
    log.info('Bug report email sent', { title: bug.title });
  } catch (error) {
    log.error('Failed to send bug report email', error as Error, { title: bug.title });
  }

  // Wait for GitHub issue (with timeout)
  try {
    await Promise.race([
      issuePromise,
      new Promise((resolve) => setTimeout(resolve, 5000)), // 5 second timeout
    ]);
  } catch {
    // Ignore timeout
  }

  return { emailSent, issueNumber };
}

/**
 * Build plain text email content
 */
function buildEmailText(bug: BugReport, issueNumber?: number | null): string {
  const lines: string[] = [];

  lines.push('BUG REPORT DETECTED');
  lines.push('==================');
  lines.push('');
  if (issueNumber) {
    lines.push(`GitHub Issue: #${issueNumber}`);
    lines.push('');
  }
  lines.push(`Title: ${bug.title}`);
  lines.push(`Severity: ${bug.severity || 'medium'}`);
  lines.push(`Category: ${bug.category || 'other'}`);
  lines.push(`Timestamp: ${bug.context?.timestamp || new Date().toISOString()}`);
  lines.push('');
  lines.push('Description:');
  lines.push(bug.description);
  lines.push('');

  if (bug.error) {
    lines.push('Error Details:');
    lines.push(`  Type: ${bug.error.name}`);
    lines.push(`  Message: ${bug.error.message}`);
    if (bug.error.stack) {
      lines.push('');
      lines.push('Stack Trace:');
      lines.push(bug.error.stack);
    }
    lines.push('');
  }

  if (bug.context) {
    lines.push('Context:');
    if (bug.context.path) {
      lines.push(`  Endpoint: ${bug.context.method || 'GET'} ${bug.context.path}`);
    }
    if (bug.context.userId) {
      lines.push(`  User ID: ${bug.context.userId}`);
    }
    if (bug.context.storeCode) {
      lines.push(`  Store Code: ${bug.context.storeCode}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Create bug report from error and context
 */
export function createBugReport(
  error: Error,
  context?: BugReport['context'],
  title?: string,
  description?: string
): BugReport {
  return {
    title: title || `${error.name}: ${error.message.substring(0, 100)}`,
    description: description || `An error occurred: ${error.message}`,
    error,
    context: {
      ...context,
      timestamp: context?.timestamp || new Date().toISOString(),
      environment: context?.environment || process.env.NODE_ENV || 'development',
      stack: error.stack,
    },
    severity: determineSeverity(error, context),
    category: determineCategory(error, context),
  };
}

