
#!/bin/bash

set -e

# -----------------------------------------
# Configuration
# -----------------------------------------

AWS_REGION=$CDK_AWS_REGION                                                             
STACK_NAME=$CDK_STACK_NAME                                                             

SCHEDULE_NAME="auto-delete-infrastructure-stack"

ROLE_NAME="InfrastructureEventBridgeCloudFormationDeleteRole"

ACCOUNT_ID=$(aws sts get-caller-identity \
    --query Account \
    --output text \
    --region "$AWS_REGION")

# Calculate deletion time: 20 minutes from now (UTC)
DELETE_AT=$(date -u -d "+20 minutes" +"%Y-%m-%dT%H:%M:%S")

SCHEDULE_EXPRESSION="at(${DELETE_AT})"

echo "AWS Account: $ACCOUNT_ID"
echo "Region: $AWS_REGION"
echo "Stack: $STACK_NAME"
echo "Scheduled deletion: $DELETE_AT UTC"


# -----------------------------------------
# 1. Create IAM trust policy
# -----------------------------------------

cat > trust-policy.json <<EOF
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Principal": {
                "Service": "scheduler.amazonaws.com"
            },
            "Action": "sts:AssumeRole"
        }
    ]
}
EOF


# -----------------------------------------
# 2. Create IAM execution role
# -----------------------------------------

# Check if the role already exists, and if so, delete it first
if $(aws iam get-role --role-name $ROLE_NAME); then
    # 1. Remove the role from any EC2 Instance Profiles
    for PROFILE in $(aws iam list-instance-profiles-for-role --role-name "$ROLE_NAME" --query "InstanceProfiles[].InstanceProfileName" --output text); do
        aws iam remove-role-from-instance-profile --instance-profile-name "$PROFILE" --role-name "$ROLE_NAME"
    done

    # 2. Detach all AWS-managed and Customer-managed policies
    for POLICY_ARN in $(aws iam list-attached-role-policies --role-name "$ROLE_NAME" --query "AttachedPolicies[].PolicyArn" --output text); do
        aws iam detach-role-policy --role-name "$ROLE_NAME" --policy-arn "$POLICY_ARN"
    done

    # 3. Delete all inline policies embedded in the role
    for POLICY_NAME in $(aws iam list-role-policies --role-name "$ROLE_NAME" --query "PolicyNames[]" --output text); do
        aws iam delete-role-policy --role-name "$ROLE_NAME" --policy-name "$POLICY_NAME"
    done

    # 4. Delete the IAM role
    aws iam delete-role --role-name "$ROLE_NAME"
fi

# 5. Recreate Role with the trust policy
aws iam create-role \
    --role-name "$ROLE_NAME" \
    --assume-role-policy-document file://trust-policy.json \
    --region "$AWS_REGION" \
    || echo "IAM role may already exist."


# -----------------------------------------
# 3. Attach DeleteStack permission
# -----------------------------------------

cat > permissions-policy.json <<EOF
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": "cloudformation:DeleteStack",
            "Resource": "arn:aws:cloudformation:${AWS_REGION}:${ACCOUNT_ID}:stack/${STACK_NAME}/*"
        }
    ]
}
EOF

aws iam put-role-policy \
    --role-name "$ROLE_NAME" \
    --policy-name "AllowCloudFormationStackDeletion" \
    --policy-document file://permissions-policy.json


# -----------------------------------------
# 4. Get execution role ARN
# -----------------------------------------

ROLE_ARN="arn:aws:iam::${ACCOUNT_ID}:role/${ROLE_NAME}"


# -----------------------------------------
# 5. Create EventBridge Scheduler
# -----------------------------------------

aws scheduler create-schedule \
    --name "$SCHEDULE_NAME" \
    --region "$AWS_REGION" \
    --schedule-expression "$SCHEDULE_EXPRESSION" \
    --schedule-expression-timezone "UTC" \
    --flexible-time-window '{"Mode":"OFF"}' \
    --action-after-completion DELETE \
    --target "{
        \"Arn\": \"arn:aws:scheduler:::aws-sdk:cloudformation:deleteStack\",
        \"RoleArn\": \"$ROLE_ARN\",
        \"Input\": \"{\\\"StackName\\\":\\\"$STACK_NAME\\\"}\"
    }"

echo ""
echo "========================================"
echo "EventBridge deletion schedule created!"
echo "Stack: $STACK_NAME"
echo "Deletion time: $DELETE_AT UTC"
echo "========================================"