/**
 * Validate GitHub Token
 * 
 * Tests if the GitHub token is properly configured and has the right permissions.
 * Run with: tsx src/scripts/validate-github-token.ts
 */

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { Octokit } from '@octokit/rest';

async function validateToken() {
  const token = process.env.GITHUB_TOKEN;
  const owner = process.env.GITHUB_REPO_OWNER || 'darikchandler-cell';
  const repo = process.env.GITHUB_REPO_NAME || 'green-industry-sales';

  console.log('🔍 Validating GitHub Token Configuration...\n');

  // Check if token is set
  if (!token || token === 'your_github_token_here') {
    console.error('❌ GITHUB_TOKEN is not set or is still a placeholder');
    console.log('\n📝 To fix this:');
    console.log('1. Go to: https://github.com/settings/tokens');
    console.log('2. Click "Generate new token (classic)"');
    console.log('3. Name it: "Revnitic Bug Reporter"');
    console.log('4. Select scope: "repo" (or "public_repo" if repo is public)');
    console.log('5. Copy the token (starts with ghp_)');
    console.log('6. Add to .env: GITHUB_TOKEN=ghp_your_token_here\n');
    process.exit(1);
  }

  // Check token format
  if (!token.startsWith('ghp_') && !token.startsWith('gho_') && !token.startsWith('ghu_')) {
    console.warn('⚠️  Token format looks unusual (should start with ghp_, gho_, or ghu_)');
  }

  console.log(`✓ Token found: ${token.substring(0, 10)}...`);
  console.log(`✓ Repo: ${owner}/${repo}\n`);

  // Test token with GitHub API
  const octokit = new Octokit({ auth: token });

  try {
    console.log('🔐 Testing token authentication...');
    
    // Test 1: Get authenticated user
    const { data: user } = await octokit.rest.users.getAuthenticated();
    console.log(`✓ Authenticated as: ${user.login} (${user.name || 'No name'})`);

    // Test 2: Check repository access
    console.log(`\n📦 Testing repository access: ${owner}/${repo}...`);
    try {
      const { data: repoData } = await octokit.rest.repos.get({
        owner,
        repo,
      });
      console.log(`✓ Repository accessible: ${repoData.full_name}`);
      console.log(`  - Private: ${repoData.private ? 'Yes' : 'No'}`);
      console.log(`  - Default branch: ${repoData.default_branch}`);
    } catch (error: any) {
      if (error.status === 404) {
        console.error(`❌ Repository not found: ${owner}/${repo}`);
        console.log('   Check GITHUB_REPO_OWNER and GITHUB_REPO_NAME are correct');
        process.exit(1);
      } else if (error.status === 403) {
        console.error(`❌ Access denied to repository: ${owner}/${repo}`);
        console.log('   Token may not have "repo" scope, or repository is private and token lacks access');
        process.exit(1);
      } else {
        throw error;
      }
    }

    // Test 3: Check if can create issues
    console.log(`\n🎫 Testing issue creation permissions...`);
    try {
      // Try to list issues (requires repo scope)
      await octokit.rest.issues.listForRepo({
        owner,
        repo,
        per_page: 1,
      });
      console.log('✓ Can read issues');
    } catch (error: any) {
      if (error.status === 403) {
        console.error('❌ Cannot access issues - token may need "repo" scope');
        console.log('   For private repos, you need "repo" scope');
        console.log('   For public repos, you need "public_repo" scope');
        process.exit(1);
      } else {
        throw error;
      }
    }

    // Test 4: Check token scopes
    console.log(`\n🔑 Checking token scopes...`);
    try {
      // Make a request and check headers
      const response = await octokit.request('GET /user', {
        headers: {
          'X-GitHub-Api-Version': '2022-11-28',
        },
      });
      
      const scopes = response.headers['x-oauth-scopes'] as string | undefined;
      if (scopes) {
        console.log(`✓ Token scopes: ${scopes}`);
        if (scopes.includes('repo')) {
          console.log('  ✓ Has "repo" scope - can create issues in private repos');
        } else if (scopes.includes('public_repo')) {
          console.log('  ✓ Has "public_repo" scope - can create issues in public repos');
        } else {
          console.warn('  ⚠️  Token may not have sufficient permissions to create issues');
        }
      } else {
        console.warn('  ⚠️  Could not determine token scopes');
      }
    } catch (error) {
      console.warn('  ⚠️  Could not check token scopes');
    }

    console.log('\n✅ All checks passed! GitHub token is properly configured.');
    console.log('\n🧪 You can now test bug reporting:');
    console.log('   npm run test:bug-reporter\n');

  } catch (error: any) {
    console.error('\n❌ Token validation failed:');
    if (error.status === 401) {
      console.error('   Authentication failed - token is invalid or expired');
      console.log('\n   To fix:');
      console.log('   1. Generate a new token at: https://github.com/settings/tokens');
      console.log('   2. Update GITHUB_TOKEN in .env file');
    } else if (error.status === 403) {
      console.error('   Access denied - token may not have required permissions');
      console.log('\n   To fix:');
      console.log('   1. Ensure token has "repo" scope (for private repos)');
      console.log('   2. Or "public_repo" scope (for public repos)');
    } else {
      console.error(`   Error: ${error.message}`);
    }
    process.exit(1);
  }
}

validateToken().catch((error) => {
  console.error('Validation script failed:', error);
  process.exit(1);
});






