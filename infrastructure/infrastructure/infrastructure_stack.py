from aws_cdk import (
    Duration,
    Stack,
    aws_sqs as sqs,
    aws_ec2 as ec2,
    aws_iam as iam,
    Aws,   
    aws_scheduler as scheduler
)
from constructs import Construct
from aws_cdk import aws_ec2 as ec2
from datetime import datetime, timedelta, timezone
import os 

# Get environment variables
target_region = os.getenv('CDK_DEFAULT_REGION')
sg1_id = os.getenv('DEFAULT_SECURITY_GROUP_ID')
sg2_id = os.getenv('DEFAULT_INTERNET_ACCESS_GROUP')
ami_id = os.getenv('VICTIM_EC2_AMI_ID')
ec2_instance_type = os.getenv('VICTIM_EC2_INSTANCE_TYPE')

required_env_vars = {
    "CDK_DEFAULT_REGION": target_region,
    "DEFAULT_SECURITY_GROUP_ID": sg1_id,
    "DEFAULT_INTERNET_ACCESS_GROUP": sg2_id,
    "VICTIM_EC2_AMI_ID": ami_id,
    "VICTIM_EC2_INSTANCE_TYPE": ec2_instance_type,
}

missing = [
    name for name, value in required_env_vars.items()
    if not value
]

if missing:
    raise ValueError(
        f"Missing environment variables: {', '.join(missing)}"
    )

def build_victim_machine(self) -> None:
    user_data = ec2.UserData.for_linux()

    # 1. Read the shell script file
    with open(os.path.join(os.getcwd(), "scripts", "dvwa_user_data.sh"), "r", encoding="utf-8") as file:
      user_data_script = file.read()

    # 2. Create the UserData object
    user_data = ec2.UserData.custom(user_data_script)

    vpc = ec2.Vpc.from_lookup(self, "ExistingVpc", is_default=True)
    sg1 = ec2.SecurityGroup.from_security_group_id(self, "Sg1", sg1_id)
    sg2 = ec2.SecurityGroup.from_security_group_id(self, "Sg2", sg2_id)

    instance = ec2.Instance(
        self,
        "VictimMachine",
        vpc=vpc,
        machine_image=ec2.MachineImage.generic_linux({
            target_region: ami_id,  # Replace with your target region's AMI ID
        }),
        instance_type=ec2.InstanceType(ec2_instance_type),
        user_data=user_data,
    )
    instance.add_security_group(sg1)
    instance.add_security_group(sg2)

def set_self_destruct_schedule(self) -> None:
    # ------------------------------------------------
    # 2. IAM Role for EventBridge Scheduler
    # ------------------------------------------------

    scheduler_role = iam.Role(
        self,
        "NextraceBackendSelfDestructSchedulerExecutionRole",
        assumed_by=iam.ServicePrincipal(
            "scheduler.amazonaws.com"
        ),
    )

    # Allow scheduler to delete this CloudFormation stack
    scheduler_role.add_to_policy(
        iam.PolicyStatement(
            effect=iam.Effect.ALLOW,
            actions=[
                "cloudformation:DeleteStack"
            ],
            resources=[
                f"arn:{Aws.PARTITION}:cloudformation:"
                f"{Aws.REGION}:{Aws.ACCOUNT_ID}:"
                f"stack/{self.stack_name}/*"
            ],
        )
    )

    # ------------------------------------------------
    # 3. Calculate destruction time (20 minutes)
    # ------------------------------------------------

    destruction_time = (
        datetime.now(timezone.utc) + timedelta(minutes=20)
    )

    schedule_expression = (
        f"at({destruction_time.strftime('%Y-%m-%dT%H:%M:%S')})"
    )

    # ------------------------------------------------
    # 4. EventBridge Scheduler
    # ------------------------------------------------

    scheduler.CfnSchedule(
        self,
        "StackSelfDestructionSchedule",

        schedule_expression=schedule_expression,

        flexible_time_window=scheduler.CfnSchedule.FlexibleTimeWindowProperty(
            mode="OFF"
        ),

        schedule_expression_timezone="UTC",

        # action_after_completion="DELETE",

        state="ENABLED",

        target=scheduler.CfnSchedule.TargetProperty(
            arn="arn:aws:scheduler:::aws-sdk:cloudformation:deleteStack",

            role_arn=scheduler_role.role_arn,

            input=f'{{"StackName":"{self.stack_name}"}}',
        ),
    )

class InfrastructureStack(Stack):

    def __init__(self, scope: Construct, construct_id: str, **kwargs) -> None:
        super().__init__(scope, construct_id, **kwargs)

        # Build Victim Infrastructure
        build_victim_machine(self)

        # Set self-destruct schedule for the stack
        set_self_destruct_schedule(self)