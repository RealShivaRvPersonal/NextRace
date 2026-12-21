import { NextRequest, NextResponse } from "next/server";
import { Octokit } from "octokit";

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