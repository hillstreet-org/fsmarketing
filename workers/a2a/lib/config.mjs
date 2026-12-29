// Generated from agent-card.json, mission/plan.json and mission/state.json.
// Inlined so the Worker can be uploaded as plain JS modules.
export const card = {
  "name": "FS Marketing Agent",
  "description": "FS Marketing operations agent exposed over the Agent2Agent protocol. Delegates product, job, asset, video, export, and TikTok import work to the FS Marketing MCP gateway and returns structured artifacts.",
  "version": "1.0.0",
  "provider": {
    "organization": "HillStreet",
    "url": "https://fsmarketing.pro"
  },
  "documentationUrl": "https://fsmarketing.pro/docs",
  "supportedInterfaces": [
    {
      "url": "https://mcp.fsmarketing.pro/a2a",
      "protocolBinding": "JSONRPC",
      "protocolVersion": "1.0"
    }
  ],
  "capabilities": {
    "streaming": true,
    "pushNotifications": true,
    "extendedAgentCard": false,
    "stateTransitionHistory": true
  },
  "securitySchemes": {
    "bearerAuth": {
      "httpAuthSecurityScheme": {
        "scheme": "bearer",
        "bearerFormat": "JWT",
        "description": "Clerk-issued OAuth access token minted for audience https://mcp.fsmarketing.pro/mcp"
      }
    }
  },
  "securityRequirements": [
    {
      "schemes": {
        "bearerAuth": {
          "list": [
            "openid",
            "profile",
            "email",
            "offline_access"
          ]
        }
      }
    }
  ],
  "defaultInputModes": [
    "text/plain",
    "application/json"
  ],
  "defaultOutputModes": [
    "text/plain",
    "application/json"
  ],
  "skills": [
    {
      "id": "health_check",
      "name": "Health Check",
      "description": "Report gateway health and environment. Use before and after any delegated work to confirm the FS Marketing MCP gateway is reachable.",
      "tags": [
        "health",
        "status",
        "diagnostics"
      ],
      "examples": [
        "Check FS Marketing gateway health",
        "{\"skillId\":\"health_check\"}"
      ],
      "inputModes": [
        "text/plain",
        "application/json"
      ],
      "outputModes": [
        "application/json"
      ]
    },
    {
      "id": "list_products",
      "name": "List Products",
      "description": "List products in the FS Marketing catalog. Optional limit and cursor arguments narrow the result.",
      "tags": [
        "products",
        "catalog",
        "read"
      ],
      "examples": [
        "List the first 5 products",
        "{\"skillId\":\"list_products\",\"input\":{\"limit\":5}}"
      ],
      "inputModes": [
        "text/plain",
        "application/json"
      ],
      "outputModes": [
        "application/json"
      ]
    },
    {
      "id": "list_jobs",
      "name": "List Jobs",
      "description": "List background jobs (renders, exports, imports) and their states.",
      "tags": [
        "jobs",
        "queue",
        "read"
      ],
      "examples": [
        "List recent jobs"
      ],
      "inputModes": [
        "text/plain",
        "application/json"
      ],
      "outputModes": [
        "application/json"
      ]
    },
    {
      "id": "list_assets",
      "name": "List Assets",
      "description": "List uploaded assets in the workspace and report the total count.",
      "tags": [
        "assets",
        "media",
        "read"
      ],
      "examples": [
        "List assets"
      ],
      "inputModes": [
        "text/plain",
        "application/json"
      ],
      "outputModes": [
        "application/json"
      ]
    },
    {
      "id": "list_videos",
      "name": "List Videos",
      "description": "List produced videos with their metadata.",
      "tags": [
        "videos",
        "media",
        "read"
      ],
      "examples": [
        "List videos"
      ],
      "inputModes": [
        "text/plain",
        "application/json"
      ],
      "outputModes": [
        "application/json"
      ]
    },
    {
      "id": "export_products",
      "name": "Export Products",
      "description": "Export the product catalog to a downloadable file and return the export reference.",
      "tags": [
        "products",
        "export",
        "write"
      ],
      "examples": [
        "Export products to CSV"
      ],
      "inputModes": [
        "text/plain",
        "application/json"
      ],
      "outputModes": [
        "application/json"
      ]
    },
    {
      "id": "import_tiktok",
      "name": "Import TikTok Video",
      "description": "Import a TikTok video by URL. The backend requires explicit rights confirmation; without it the call returns 422 rights_confirmation_required.",
      "tags": [
        "tiktok",
        "import",
        "write"
      ],
      "examples": [
        "Import https://www.tiktok.com/@user/video/123"
      ],
      "inputModes": [
        "text/plain",
        "application/json"
      ],
      "outputModes": [
        "application/json"
      ]
    }
  ]
};

export const plan = {
  "missionId": "fsmarketing-autopilot-a2a",
  "description": "Autopilot A2A loop for the FS Marketing agent stack. Each step is an A2A task delegated to the agent endpoint; a step passes only when its artifact satisfies the declared expectation.",
  "steps": [
    {
      "id": "S1",
      "criterion": "C1",
      "skillId": "health_check",
      "title": "Verify the FS Marketing gateway is healthy",
      "input": {},
      "expect": {
        "path": "status",
        "equals": "ok"
      }
    },
    {
      "id": "S2",
      "criterion": "C2",
      "skillId": "list_products",
      "title": "Read the product catalog through the gateway",
      "input": {
        "limit": 5
      },
      "expect": {
        "path": "products",
        "type": "array"
      }
    },
    {
      "id": "S3",
      "criterion": "C3",
      "skillId": "list_assets",
      "title": "Read the asset library through the gateway",
      "input": {},
      "expect": {
        "path": "count",
        "type": "number"
      }
    },
    {
      "id": "S4",
      "criterion": "C4",
      "skillId": "list_videos",
      "title": "Read the video library through the gateway",
      "input": {},
      "expect": {
        "path": "videos",
        "type": "array"
      }
    }
  ]
};

export const seedState = {
  "schema_version": 1,
  "mission_id": "fsmarketing-autopilot-a2a",
  "run_id": null,
  "target": "https://mcp.fsmarketing.pro/a2a",
  "criteria": [
    "C1",
    "C2",
    "C3",
    "C4"
  ],
  "verification": [],
  "status": "fresh",
  "last_result": null,
  "cycle_count": 0,
  "last_run_at": null,
  "next_wakeup_at": null,
  "cycle_started_at": null,
  "last_tool_used": null,
  "consecutive_failures": 0,
  "consecutive_idle": 0,
  "current_proposal_id": null,
  "defect_baselines": {},
  "compaction_history": [],
  "last_update_check_at": null,
  "available_version": null,
  "interruption_history": []
};
