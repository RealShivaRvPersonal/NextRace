
import { NextRequest, NextResponse } from "next/server";

import {
    CloudFormationClient,
    DescribeStacksCommand
} from "@aws-sdk/client-cloudformation";

const envCheck = {
  hasAccessKey: Boolean(process.env.AWS_ACCESS_KEY_ID),
  accessKeyLen: process.env.AWS_ACCESS_KEY_ID?.length ?? 0,
  accessKeyPrefix: process.env.AWS_ACCESS_KEY_ID?.slice(0, 4) ?? null,
  hasSessionToken: Boolean(process.env.AWS_SESSION_TOKEN),
  region: process.env.AWS_REGION,
  defaultRegion: process.env.AWS_DEFAULT_REGION,
  execRole: process.env.AWS_EXECUTION_ENV,
};
console.log("ENV_CHECK", JSON.stringify(envCheck));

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

        const resolvedRegion = await cloudformation.config.region();
console.log("CloudFormation region:", {
  stackRegionInput: stackRegion,
  resolvedRegion,
  envRegion: process.env.AWS_REGION,
  defaultRegion: process.env.AWS_DEFAULT_REGION,
});

const creds = await cloudformation.config.credentials();
console.log("RESOLVED_CREDS", {
  prefix: creds.accessKeyId?.slice(0, 6),
  len: creds.accessKeyId?.length ?? 0,
  hasSessionToken: Boolean(creds.sessionToken),
  expiration: creds.expiration,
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
