
import { NextRequest, NextResponse } from "next/server";

import {
    CloudFormationClient,
    DescribeStacksCommand
} from "@aws-sdk/client-cloudformation";

import {
    STSClient,
    GetCallerIdentityCommand
} from "@aws-sdk/client-sts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const region = process.env.BACKEND_AWS_REGION;

if (!region) {
    throw new Error("BACKEND_AWS_REGION environment variable is not set");
}

export async function GET(request: NextRequest) {

    const stackName = request.nextUrl.searchParams.get("stackName");
    const stackRegion =
        request.nextUrl.searchParams.get("stackRegion") || region;

    if (!stackName?.trim()) {
        return NextResponse.json({
            success: false,
            error: "CloudFormation stack name is required"
        }, { status: 400 });
    }

    try {

        // Initialize AWS clients
        const cloudformation = new CloudFormationClient({
            region: stackRegion
        });

        const sts = new STSClient({
            region: stackRegion
        });

        // Verify the AWS identity
        const identity = await sts.send(
            new GetCallerIdentityCommand({})
        );

        console.log("AWS Identity:", {
            account: identity.Account,
            arn: identity.Arn
        });

        // Retrieve CloudFormation stack
        const response = await cloudformation.send(
            new DescribeStacksCommand({
                StackName: stackName.trim()
            })
        );

        const stack = response.Stacks?.[0];

        if (!stack) {
            return NextResponse.json({
                success: true,
                exists: false,
                deployed: false,
                message: "CloudFormation stack not found"
            });
        }

        const status = stack.StackStatus;

        const isDeployed =
            status === "CREATE_COMPLETE" ||
            status === "UPDATE_COMPLETE";

        const isDeploymentInProgress =
            status === "CREATE_IN_PROGRESS" ||
            status === "UPDATE_IN_PROGRESS" ||
            status === "UPDATE_COMPLETE_CLEANUP_IN_PROGRESS";

        return NextResponse.json({
            success: true,
            exists: true,
            deployed: isDeployed,
            inProgress: isDeploymentInProgress,
            stack: {
                name: stack.StackName,
                status: status
            }
        });

    } catch (error: unknown) {

        console.error("AWS API error:", error);

        return NextResponse.json({
            success: false,
            error: error instanceof Error
                ? error.name
                : "UnknownError",
            message: error instanceof Error
                ? error.message
                : "Unknown AWS error"
        }, { status: 500 });
    }
}
