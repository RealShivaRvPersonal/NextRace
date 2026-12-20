
import os
import json

from datetime import datetime, timedelta, timezone

from aws_cdk import (
    Stack,
    CfnOutput,
    aws_ec2 as ec2,
    aws_iam as iam,
    aws_scheduler as scheduler
)

from constructs import Construct


# ---------------------------------------------------------
# 1. Get environment variables
# ---------------------------------------------------------

target_region = os.getenv("CDK_DEFAULT_REGION")
sg1_id = os.getenv("DEFAULT_SECURITY_GROUP_ID")
sg2_id = os.getenv("DEFAULT_INTERNET_ACCESS_GROUP")
ami_id = os.getenv("VICTIM_EC2_AMI_ID")
ec2_instance_type = os.getenv("VICTIM_EC2_INSTANCE_TYPE")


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


# ---------------------------------------------------------
# 2. Build victim EC2 machine
# ---------------------------------------------------------

def build_victim_machine(self) -> None:

    user_data = ec2.UserData.for_linux()

    user_data.add_commands(
        "apt-get update -y",
        "apt-get upgrade -y",
        'bash -c "$(curl --fail --show-error --silent --location https://raw.githubusercontent.com/IamCarron/DVWA-Script/main/Install-DVWA.sh)"',
    )

    vpc = ec2.Vpc.from_lookup(
        self,
        "ExistingVpc",
        is_default=True
    )

    sg1 = ec2.SecurityGroup.from_security_group_id(
        self,
        "Sg1",
        sg1_id
    )

    sg2 = ec2.SecurityGroup.from_security_group_id(
        self,
        "Sg2",
        sg2_id
    )

    instance = ec2.Instance(
        self,
        "VictimMachine",

        vpc=vpc,

        machine_image=ec2.MachineImage.generic_linux({
            target_region: ami_id
        }),

        instance_type=ec2.InstanceType(
            ec2_instance_type
        ),

        user_data=user_data,
    )

    instance.add_security_group(sg1)
    instance.add_security_group(sg2)


# ---------------------------------------------------------
# 3. Infrastructure Stack
# ---------------------------------------------------------

class InfrastructureStack(Stack):

    def __init__(
        self,
        scope: Construct,
        construct_id: str,
        **kwargs
    ) -> None:

        super().__init__(
            scope,
            construct_id,
            **kwargs
        )

        # Build victim infrastructure
        build_victim_machine(self)


        # -------------------------------------------------
        # 4. Calculate automatic deletion timestamp
        # -------------------------------------------------

        deletion_time = (
            datetime.now(timezone.utc)
            + timedelta(minutes=20)
        )

        schedule_expression = (
            f"at({deletion_time.strftime('%Y-%m-%dT%H:%M:%S')})"
        )


        # -------------------------------------------------
        # 5. Create EventBridge Scheduler IAM Role
        # -------------------------------------------------

        scheduler_role = iam.Role(
            self,
            "SchedulerExecutionRole",

            assumed_by=iam.ServicePrincipal(
                "scheduler.amazonaws.com"
            )
        )

        # Allow the scheduler to delete this stack only

        stack_arn = self.format_arn(
            service="cloudformation",
            resource="stack",
            resource_name=f"{self.stack_name}/*"
        )

        scheduler_role.add_to_policy(
            iam.PolicyStatement(
                effect=iam.Effect.ALLOW,

                actions=[
                    "cloudformation:DeleteStack"
                ],

                resources=[
                    stack_arn
                ]
            )
        )


        # -------------------------------------------------
        # 6. Create EventBridge Scheduler
        # -------------------------------------------------

        deletion_schedule = scheduler.CfnSchedule(
            self,
            "AutomaticStackDeletion",

            name=f"auto-delete-{self.stack_name}",

            description=(
                "Automatically deletes the InfrastructureStack "
                "after 20 minutes."
            ),

            schedule_expression=schedule_expression,

            schedule_expression_timezone="UTC",

            flexible_time_window=(
                scheduler.CfnSchedule.FlexibleTimeWindowProperty(
                    mode="OFF"
                )
            ),

            action_after_completion="DELETE",

            target=scheduler.CfnSchedule.TargetProperty(

                arn=(
                    "arn:aws:scheduler:::aws-sdk:"
                    "cloudformation:deleteStack"
                ),

                role_arn=scheduler_role.role_arn,

                input=json.dumps({
                    "StackName": self.stack_name
                })
            )
        )


        # -------------------------------------------------
        # 7. Output scheduled deletion information
        # -------------------------------------------------

        CfnOutput(
            self,
            "ScheduledDeletionTime",

            value=deletion_time.isoformat(),

            description="Scheduled automatic stack deletion time (UTC)"
        )

        CfnOutput(
            self,
            "SchedulerName",

            value=deletion_schedule.name
        )
