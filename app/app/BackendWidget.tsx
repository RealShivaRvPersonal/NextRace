'use client';
import { useState } from "react";

const BackendWidget = () => {

      const [backendOnline, setBackendOnline] = useState(false);

      const triggerGithubWorkflow = async () => {
        console.log("Triggering GitHub workflow...");
        const response = await fetch("/api/backend/build", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ deploy_request_id: "some_random_id" }),
        });
        if (!response.ok) {
          throw new Error(`GitHub workflow request failed: ${response.status} ${response.statusText}`);
        }

        const responseData = await response.json();
        console.log("GitHub workflow response:", responseData);
      };

      return(
        <div>
          <p>Backend Status:- {backendOnline ? <span>Online</span>: <span>Offline</span>}</p>
          {backendOnline ? <>
            <button>Stop Backend</button>
          </>: <>
            <button onClick={triggerGithubWorkflow}>Start Backend</button>
          </>}         
        </div>
      );

};

export default BackendWidget;