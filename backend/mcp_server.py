"""Run with python backend/mcp_server.py. No database access or tokens required."""
from mcp.server.fastmcp import FastMCP
from planning import draft_goal, suggest_reminder

server = FastMCP("Emotion planner")
server.tool()(draft_goal)
server.tool()(suggest_reminder)

if __name__ == "__main__":
    server.run(transport="stdio")
