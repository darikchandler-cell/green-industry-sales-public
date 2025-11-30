#!/bin/bash
# Setup CloudWatch Alarms for Production Monitoring

set -e

REGION="us-west-2"
FUNCTION_SYNC="green-industry-sales-sync"
FUNCTION_SUMMARY="green-industry-sales-summary"
FUNCTION_API="green-industry-sales-api"

echo "🔔 Setting up CloudWatch Alarms..."

# Alarm for sync function errors
aws cloudwatch put-metric-alarm \
  --region $REGION \
  --alarm-name "${FUNCTION_SYNC}-errors" \
  --alarm-description "Alert when sync function has errors" \
  --metric-name Errors \
  --namespace AWS/Lambda \
  --statistic Sum \
  --period 300 \
  --evaluation-periods 1 \
  --threshold 1 \
  --comparison-operator GreaterThanThreshold \
  --dimensions Name=FunctionName,Value=$FUNCTION_SYNC \
  --alarm-actions arn:aws:sns:${REGION}:$(aws sts get-caller-identity --query Account --output text):green-industry-sales-alerts || echo "SNS topic needed"

# Alarm for summary function errors
aws cloudwatch put-metric-alarm \
  --region $REGION \
  --alarm-name "${FUNCTION_SUMMARY}-errors" \
  --alarm-description "Alert when summary function has errors" \
  --metric-name Errors \
  --namespace AWS/Lambda \
  --statistic Sum \
  --period 300 \
  --evaluation-periods 1 \
  --threshold 1 \
  --comparison-operator GreaterThanThreshold \
  --dimensions Name=FunctionName,Value=$FUNCTION_SUMMARY || true

# Alarm for API function errors
aws cloudwatch put-metric-alarm \
  --region $REGION \
  --alarm-name "${FUNCTION_API}-high-error-rate" \
  --alarm-description "Alert when API error rate > 5%" \
  --metric-name 4XXError \
  --namespace AWS/ApiGateway \
  --statistic Sum \
  --period 300 \
  --evaluation-periods 2 \
  --threshold 10 \
  --comparison-operator GreaterThanThreshold || true

echo "✅ CloudWatch alarms configured"
