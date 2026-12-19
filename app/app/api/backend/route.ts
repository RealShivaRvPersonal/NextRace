import { NextRequest, NextResponse } from "next/server";

import {
    CloudFormationClient,
    DescribeStacksCommand
} from "@aws-sdk/client-cloudformation";

if(!process.env.BACKEND_AWS_REGION){
    throw new Error("BACKEND_AWS_REGION environment variable is not set");
}

// Initialize AWS CloudFormation client


export async function GET(request: NextRequest) {

    try {

        // 1. Get stack name from query parameters
        const stackName = request.nextUrl.searchParams.get("stackName");
        const stackRegion = request.nextUrl.searchParams.get("stackRegion") ?? process.env.BACKEND_AWS_REGION;

        const cloudformation = new CloudFormationClient({
            region: stackRegion
        });
        if (!stackName || !stackName.trim()) {
            return NextResponse.json(
                {
                    success: false,
                    error: "CloudFormation stack name is required"
                },
                { status: 400 }
            );
        }

        // 2. Query CloudFormation
        const command = new DescribeStacksCommand({
            StackName: stackName.trim()           
        });

        const response = await cloudformation.send(command);

        // 3. Check whether stack exists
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

        // A stack is deployed when it has finished creating or updating.
        const isDeployed =
            status === "CREATE_COMPLETE" ||
            status === "UPDATE_COMPLETE";

        // These statuses mean CloudFormation is still working on the stack.
        const isDeploymentInProgress =
            status === "CREATE_IN_PROGRESS" ||
            status === "UPDATE_IN_PROGRESS" ||
            status === "UPDATE_COMPLETE_CLEANUP_IN_PROGRESS";

        // 5. Return stack information
        return NextResponse.json({
            success: true,
            exists: true,
            deployed: isDeployed,
            inProgress: isDeploymentInProgress,
            // stack: {
            //     name: stack.StackName,
            //     id: stack.StackId,
            //     status,
            //     creationTime: stack.CreationTime,
            //     lastUpdatedTime: stack.LastUpdatedTime
            // }
        });

    } catch (error: unknown) {

        // Handle stack not found
        if (
            error instanceof Error &&
            error.name === "ValidationError" &&
            error.message.toLowerCase().includes("does not exist")
        ) {
            return NextResponse.json({
                success: true,
                exists: false,
                deployed: false,
                message: "CloudFormation stack not found"
            });
        }

        console.error("CloudFormation API error:", error);

        return NextResponse.json(
            {
                success: false,
                error: "Unable to retrieve CloudFormation stack status"
            },
            { status: 500 }
        );
    }
}
