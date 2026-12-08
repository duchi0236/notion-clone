import { NextResponse } from "next/server";
import { issuerUrl } from "@/lib/oidc";

export const runtime = "nodejs";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, MCP-Protocol-Version",
  "Cache-Control": "public, max-age=300",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

// RFC 9728 OAuth 2.0 Protected Resource Metadata for /api/mcp.
export function GET() {
  const iss = issuerUrl();
  return NextResponse.json(
    {
      resource: `${iss}/api/mcp`,
      authorization_servers: [iss],
      bearer_methods_supported: ["header"],
      scopes_supported: ["openid", "profile", "email", "offline_access", "mcp:tools"],
    },
    { headers: CORS_HEADERS },
  );
}
