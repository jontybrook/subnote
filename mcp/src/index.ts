import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import axios from "axios";

const API_BASE = process.env.SUBNOTE_API_URL || "http://localhost:4000/api";

const client = axios.create({
  baseURL: API_BASE,
  headers: {
    "Content-Type": "application/json",
  },
});

// Initialize MCP Server
const server = new Server(
  {
    name: "subnote-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Register Tool Discovery
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "subnote_list_pages",
        description: "List all document Pages and Databases in the Subnote workspace.",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "subnote_get_page",
        description: "Retrieve complete contents, title, properties, and Markdown content of a single Subnote page.",
        inputSchema: {
          type: "object",
          properties: {
            id: {
              type: "string",
              description: "The unique page identifier (e.g. welcome-page, task-1)",
            },
          },
          required: ["id"],
        },
      },
      {
        name: "subnote_create_page",
        description: "Create a new document Page or Database entry inside Subnote.",
        inputSchema: {
          type: "object",
          properties: {
            title: {
              type: "string",
              description: "Title of the page",
            },
            content: {
              type: "string",
              description: "Markdown body content",
            },
            parentId: {
              type: "string",
              description: "Optional parent Page ID to nest this document",
            },
            databaseId: {
              type: "string",
              description: "Optional reference Database ID if creating a structured table row",
            },
            properties: {
              type: "object",
              description: "Optional key-value custom schema properties for database rows",
            },
          },
          required: ["title"],
        },
      },
      {
        name: "subnote_update_page",
        description: "Update the title, content, or metadata properties of an existing Subnote page.",
        inputSchema: {
          type: "object",
          properties: {
            id: {
              type: "string",
              description: "Target Page ID to modify",
            },
            title: {
              type: "string",
              description: "New title",
            },
            content: {
              type: "string",
              description: "New Markdown content",
            },
            properties: {
              type: "object",
              description: "New key-value properties",
            },
          },
          required: ["id"],
        },
      },
      {
        name: "subnote_query_database",
        description: "Query rows and filter records inside a specific Subnote Database.",
        inputSchema: {
          type: "object",
          properties: {
            databaseId: {
              type: "string",
              description: "Target Database ID (e.g. task-database)",
            },
            filter: {
              type: "object",
              description: "Optional column property filters (e.g. {'Status': 'Completed'})",
            },
          },
          required: ["databaseId"],
        },
      },
      {
        name: "subnote_run_worker",
        description: "Trigger sandboxed execution of a registered automation Worker script on the server.",
        inputSchema: {
          type: "object",
          properties: {
            workerName: {
              type: "string",
              description: "Name of the target worker script (e.g. summarizer, scraper)",
            },
            payload: {
              type: "object",
              description: "JSON payload injected in environment (e.g. {'url': 'http://localhost:4000/'})",
            },
          },
          required: ["workerName"],
        },
      },
    ],
  };
});

// Register Tool Actions Handlers
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "subnote_list_pages": {
        const res = await client.get("/v1/pages");
        const list = res.data.results || [];
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(list, null, 2),
            },
          ],
        };
      }
      
      case "subnote_get_page": {
        const { id } = args as { id: string };
        const res = await client.get(`/v1/pages/${id}`);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(res.data, null, 2),
            },
          ],
        };
      }

      case "subnote_create_page": {
        const body = args as any;
        const res = await client.post("/v1/pages", body);
        return {
          content: [
            {
              type: "text",
              text: `✓ Page created successfully!\n\n${JSON.stringify(res.data, null, 2)}`,
            },
          ],
        };
      }

      case "subnote_update_page": {
        const { id, ...body } = args as any;
        const res = await client.patch(`/v1/pages/${id}`, body);
        return {
          content: [
            {
              type: "text",
              text: `✓ Page updated successfully!\n\n${JSON.stringify(res.data, null, 2)}`,
            },
          ],
        };
      }

      case "subnote_query_database": {
        const { databaseId, filter } = args as any;
        const res = await client.post(`/v1/databases/${databaseId}/query`, { filter: filter || {} });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(res.data.results || [], null, 2),
            },
          ],
        };
      }

      case "subnote_run_worker": {
        const { workerName, payload } = args as any;
        const res = await client.post(`/v1/workers/${workerName}/run`, payload || {});
        return {
          content: [
            {
              type: "text",
              text: `Worker Run Finished!\n\nSuccess: ${res.data.success}\nStdout:\n${res.data.stdout}\nStderr:\n${res.data.stderr}\nExecution time: ${res.data.executionTimeMs}ms`,
            },
          ],
        };
      }

      default:
        throw new Error(`Tool "${name}" is not supported by the Subnote MCP server.`);
    }
  } catch (err: any) {
    const errorMsg = err.response ? JSON.stringify(err.response.data) : err.message;
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `Error executing Subnote tool: ${errorMsg}`,
        },
      ],
    };
  }
});

// Run with standard stdio transport for IDE integrations
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Subnote Model Context Protocol (MCP) server running on Stdio transport bridge.");
}

main().catch((err) => {
  console.error("Fatal error starting Subnote MCP server:", err);
  process.exit(1);
});
