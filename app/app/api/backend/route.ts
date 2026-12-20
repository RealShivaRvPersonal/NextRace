import { NextRequest, NextResponse } from "next/server";
import {
    CloudFormationClient,
    DescribeStacksCommand, DeleteStackCommand
} from "@aws-sdk/client-cloudformation";
import { Octokit } from "octokit";

const region = process.env.BACKEND_AWS_REGION;

if (!region) {
    throw new Error("BACKEND_AWS_REGION environment variable is not set");
}

const ACCESS_KEY_ID = process.env.NODE_ENV === "development" ? 
    process.env.ACCESS_KEY_ID : process.env.NEXTRACE_AMPLIFY_ACCESS_KEY_ID;

if (!ACCESS_KEY_ID) {
    throw new Error("NEXTRACE_AMPLIFY_ACCESS_KEY_ID environment variable is not set");
}

const SECRET_ACCESS_KEY = process.env.NODE_ENV === "development" ? 
    process.env.SECRET_ACCESS_KEY : process.env.NEXTRACE_AMPLIFY_SECRET_ACCESS_KEY;

if (!SECRET_ACCESS_KEY) {
    throw new Error("NEXTRACE_AMPLIFY_SECRET_ACCESS_KEY environment variable is not set");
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
            region: stackRegion as string,
            credentials: {
                accessKeyId: ACCESS_KEY_ID as string,
                secretAccessKey: SECRET_ACCESS_KEY as string
            }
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

export async function POST(request: NextRequest){
    const body: any = await request.json();

    // GitHub configuration
    const GITHUB_OWNER = process.env.GITHUB_OWNER;
    const GITHUB_REPO = process.env.GITHUB_REPO;
    const GITHUB_WORKFLOW_ID = process.env.GITHUB_WORKFLOW_ID;
    const GITHUB_DEFAULT_BRANCH = process.env.GITHUB_DEFAULT_BRANCH;
    const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

    if(!GITHUB_OWNER || !GITHUB_REPO || !GITHUB_WORKFLOW_ID || !GITHUB_DEFAULT_BRANCH || !GITHUB_TOKEN){
        return NextResponse.json({
            error: "GitHub configuration is incomplete"
        }, { status: 200 });
    }

    const octokit = new Octokit({
        auth: GITHUB_TOKEN
    });
    
    const response = await octokit.request(
        'POST /repos/{owner}/{repo}/actions/workflows/{workflow_id}/dispatches', 
        {
            owner: GITHUB_OWNER,
            repo: GITHUB_REPO,
            workflow_id: GITHUB_WORKFLOW_ID,
            ref: GITHUB_DEFAULT_BRANCH,
            inputs: {
                name: 'Mona the Octocat',
                home: 'San Francisco, CA'
            },
            headers: {
                'X-GitHub-Api-Version': '2026-03-10'
            }
        }
    )
    if(response.status === 200){
        return NextResponse.json({
           ...body, ...response
        },
        { status: 200 });
    } else {
        return NextResponse.json({
            error: "Failed to trigger GitHub workflow"
        }, { status: 500 });
    }
}

export async function DELETE(request: Request) {

    try {

    const url = new URL(request.url);
    const stackName = url.searchParams.get("stackName");
    const stackRegion = url.searchParams.get("stackRegion") || region;

    if (!stackName?.trim()) {
        return NextResponse.json({
            success: false,
            error: "CloudFormation stack name is required"
        }, { status: 400 });
    }


        // Initialize AWS clients
        const cloudformation = new CloudFormationClient({
            region: stackRegion as string,
            credentials: {
                accessKeyId: ACCESS_KEY_ID as string,
                secretAccessKey: SECRET_ACCESS_KEY as string
            }
        });


                // Check whether stack exists
        const existence_check = await cloudformation.send(
            new DescribeStacksCommand({
                StackName: stackName.trim()
            })
        );

        // Request CloudFormation stack deletion
        const response = await cloudformation.send(
            new DeleteStackCommand({
                StackName: stackName.trim(),
                // DeletionMode: "FORCE_DELETE_STACK"
            })
        );

        return NextResponse.json({
            success: true,
            message: "CloudFormation stack deletion initiated",
            stack: {
                name: stackName.trim()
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