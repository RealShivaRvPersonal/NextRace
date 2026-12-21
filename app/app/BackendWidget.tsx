'use client';
import { useState, useEffect } from "react";

const BackendWidget = () => {

      const [backendOnline, setBackendOnline] = useState(false);

      const getBackendStatus = async () => {
        console.log("Fetching backend status...");
        try {        
          const response = await fetch("/api/backend?stackName=InfrastructureStack");
          if (!response.ok) {
            setBackendOnline(false);
            // throw new Error(`GitHub workflow request failed: ${response.status} ${response.statusText}`);
          } 
          const responseData = await response.json();
          console.log("Backend creation response:", responseData);
          if(response.ok && responseData.exists && responseData.deployed)
            setBackendOnline(true);
        } catch (error) {
          console.log("Error fetching backend status:", error);
          setBackendOnline(false);
        }
      };

      useEffect(() => {
        getBackendStatus();
        console.log("Backend status fetched:", backendOnline ? "Online" : "Offline");
      }, []); 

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

      const destroyBackend = async () => {
        console.log("Started Destroying Backend...");
        const response = await fetch("/api/backend?stackName=InfrastructureStack", {
            method: "DELETE"
        });
        // if (!response.ok) 
        const responseData = await response.json();
        console.log("Backend destruction response:", responseData);
          if(response.ok && !responseData.exists && !responseData.deployed)
            setBackendOnline(false);
      };

      return(
        <div>
          <p>Backend Status:- {backendOnline ? <span>Online</span>: <span>Offline</span>}</p>
          {backendOnline ? <>
            <button onClick={destroyBackend}>Stop Backend</button>
          </>: <>
            <button onClick={triggerGithubWorkflow}>Start Backend</button>
          </>}         
        </div>
      );

};

export default BackendWidget;