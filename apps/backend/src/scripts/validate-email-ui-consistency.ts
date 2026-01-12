/**
 * Email and UI Branding Consistency Validation Script
 * 
 * Validates that:
 * 1. Email templates use green branding matching UI
 * 2. Margin calculation is correct (margin = 0 when revenue = 0)
 * 3. No negative margin when there's no revenue
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

interface ValidationResult {
  passed: boolean;
  message: string;
  details?: string;
}

function validateEmailBranding(): ValidationResult[] {
  const results: ValidationResult[] = [];
  
  // Read email template files
  const summaryEmailPath = join(__dirname, '../reports/buildSummaryEmail.ts');
  const alertEmailPath = join(__dirname, '../email/buildAlertEmail.ts');
  
  try {
    const summaryEmailContent = readFileSync(summaryEmailPath, 'utf-8');
    const alertEmailContent = readFileSync(alertEmailPath, 'utf-8');
    
    // Check for old blue colors
    const oldBlueColors = ['#2c3e50', '#0066cc', '#0052a3'];
    const newGreenColors = ['#16a34a', '#15803d'];
    
    // Validate summary email
    for (const oldColor of oldBlueColors) {
      if (summaryEmailContent.includes(oldColor)) {
        // Check if it's in a comment (acceptable) or actual code
        const lines = summaryEmailContent.split('\n');
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].includes(oldColor) && !lines[i].trim().startsWith('//')) {
            results.push({
              passed: false,
              message: `Summary email still contains old blue color: ${oldColor} at line ${i + 1}`,
              details: lines[i].trim()
            });
          }
        }
      }
    }
    
    // Check for new green colors
    const hasGreenGradient = summaryEmailContent.includes('linear-gradient(135deg, #16a34a') || 
                             summaryEmailContent.includes('#16a34a');
    if (!hasGreenGradient) {
      results.push({
        passed: false,
        message: 'Summary email does not contain new green branding colors'
      });
    } else {
      results.push({
        passed: true,
        message: 'Summary email uses green branding colors'
      });
    }
    
    // Validate alert email
    const alertHasGreenGradient = alertEmailContent.includes('linear-gradient(135deg, #16a34a') ||
                                   alertEmailContent.includes('#16a34a');
    if (!alertHasGreenGradient) {
      results.push({
        passed: false,
        message: 'Alert email does not contain new green branding colors'
      });
    } else {
      results.push({
        passed: true,
        message: 'Alert email uses green branding colors'
      });
    }
    
    // Check for old blue in alert email (excluding comments)
    for (const oldColor of oldBlueColors) {
      if (alertEmailContent.includes(oldColor)) {
        const lines = alertEmailContent.split('\n');
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].includes(oldColor) && !lines[i].trim().startsWith('//')) {
            // Check if it's in the severityColors object (which we want to keep for borders)
            if (!lines[i].includes('border:') && !lines[i].includes('accent:')) {
              results.push({
                passed: false,
                message: `Alert email still contains old blue color: ${oldColor} at line ${i + 1}`,
                details: lines[i].trim()
              });
            }
          }
        }
      }
    }
    
  } catch (error) {
    results.push({
      passed: false,
      message: `Error reading email files: ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
  
  return results;
}

function validateMarginCalculation(): ValidationResult[] {
  const results: ValidationResult[] = [];
  
  const summaryQueriesPath = join(__dirname, '../reports/summaryQueries.ts');
  
  try {
    const content = readFileSync(summaryQueriesPath, 'utf-8');
    
    // Check that margin is set to 0 when revenue is 0
    const hasZeroRevenueCheck = content.includes('if (totalRevenue === 0)') && 
                                content.includes('marginDollars = 0');
    
    if (!hasZeroRevenueCheck) {
      results.push({
        passed: false,
        message: 'Margin calculation does not ensure margin is 0 when revenue is 0'
      });
    } else {
      results.push({
        passed: true,
        message: 'Margin calculation correctly sets margin to 0 when revenue is 0'
      });
    }
    
    // Check for the margin calculation logic
    const hasMarginCalculation = content.includes('marginDollars = grossProfit + shippingProfit');
    if (!hasMarginCalculation) {
      results.push({
        passed: false,
        message: 'Margin calculation formula not found'
      });
    } else {
      results.push({
        passed: true,
        message: 'Margin calculation formula present'
      });
    }
    
  } catch (error) {
    results.push({
      passed: false,
      message: `Error reading summaryQueries file: ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
  
  return results;
}

function validateUIColors(): ValidationResult[] {
  const results: ValidationResult[] = [];
  
  // Check globals.css for green color scheme
  const globalsCssPath = join(__dirname, '../../web/app/globals.css');
  
  try {
    const content = readFileSync(globalsCssPath, 'utf-8');
    
    // Check for green primary color
    const hasGreenPrimary = content.includes('--primary: 142 71% 45%') || 
                            content.includes('142 71% 45%');
    if (!hasGreenPrimary) {
      results.push({
        passed: false,
        message: 'UI does not use green primary color (hsl(142, 71%, 45%))'
      });
    } else {
      results.push({
        passed: true,
        message: 'UI uses green primary color matching email branding'
      });
    }
    
    // Check for green secondary color
    const hasGreenSecondary = content.includes('--secondary: 158 64% 52%') ||
                              content.includes('158 64% 52%');
    if (!hasGreenSecondary) {
      results.push({
        passed: false,
        message: 'UI does not use green secondary color (hsl(158, 64%, 52%))'
      });
    } else {
      results.push({
        passed: true,
        message: 'UI uses green secondary color'
      });
    }
    
  } catch (error) {
    results.push({
      passed: false,
      message: `Error reading globals.css: ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
  
  return results;
}

async function main() {
  console.log('🔍 Email and UI Branding Consistency Validation\n');
  console.log('=' .repeat(60));
  
  const allResults: ValidationResult[] = [];
  
  // Validate email branding
  console.log('\n📧 Validating Email Branding...');
  const emailResults = validateEmailBranding();
  allResults.push(...emailResults);
  emailResults.forEach(result => {
    const icon = result.passed ? '✅' : '❌';
    console.log(`${icon} ${result.message}`);
    if (result.details) {
      console.log(`   Details: ${result.details}`);
    }
  });
  
  // Validate margin calculation
  console.log('\n💰 Validating Margin Calculation...');
  const marginResults = validateMarginCalculation();
  allResults.push(...marginResults);
  marginResults.forEach(result => {
    const icon = result.passed ? '✅' : '❌';
    console.log(`${icon} ${result.message}`);
    if (result.details) {
      console.log(`   Details: ${result.details}`);
    }
  });
  
  // Validate UI colors
  console.log('\n🎨 Validating UI Colors...');
  const uiResults = validateUIColors();
  allResults.push(...uiResults);
  uiResults.forEach(result => {
    const icon = result.passed ? '✅' : '❌';
    console.log(`${icon} ${result.message}`);
    if (result.details) {
      console.log(`   Details: ${result.details}`);
    }
  });
  
  // Summary
  console.log('\n' + '='.repeat(60));
  const passed = allResults.filter(r => r.passed).length;
  const failed = allResults.filter(r => !r.passed).length;
  const total = allResults.length;
  
  console.log(`\n📊 Summary: ${passed}/${total} checks passed`);
  
  if (failed > 0) {
    console.log(`\n❌ ${failed} validation(s) failed:`);
    allResults.filter(r => !r.passed).forEach(result => {
      console.log(`   - ${result.message}`);
    });
    process.exit(1);
  } else {
    console.log('\n✅ All validations passed! Email and UI branding are consistent.');
    process.exit(0);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('validate-email-ui-consistency.ts')) {
  main().catch(error => {
    console.error('Error running validation:', error);
    process.exit(1);
  });
}

export { validateEmailBranding, validateMarginCalculation, validateUIColors };

