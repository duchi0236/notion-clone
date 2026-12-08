import { NextRequest, NextResponse } from "next/server";
import { registerDynamicClient } from "@/lib/oidc";

export const runtime = "nodejs";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

// RFC 7591 Dynamic Client Registration for ChatGPT Remote MCP / Apps SDK connectors.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const redirectUris = Array.isArray(body?.redirect_uris) ? body.redirect_uris.map(String) : [];
  const clientName = typeof body?.client_name === "string" ? body.client_name : undefined;

  try {
    const client = registerDynamicClient({ redirectUris, clientName });
    return NextResponse.json(
      {
        client_id: client.clientId,
        client_id_issued_at: Math.floor(Date.now() / 1000),
        client_name: client.name,
        redirect_uris: client.redirectUris,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        scope: typeof body?.scope === "string" ? body.scope : "openid profile email offline_access mcp:tools",
      },
      { status: 201, headers: CORS_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { error: "invalid_redirect_uri", error_description: "Only ChatGPT, OpenAI, Claude, or localhost redirect URIs are allowed." },
      { status: 400, headers: CORS_HEADERS },
    );
  }
}
