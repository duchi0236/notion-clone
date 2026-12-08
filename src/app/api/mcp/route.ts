import { NextRequest, NextResponse } from "next/server";
import { issuerUrl } from "@/lib/oidc";
import {
  handleMcpJsonRpc,
  McpForbiddenError,
  resolveMcpPrincipal,
} from "@/lib/mcp-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-API-Key, Mcp-Session-Id, MCP-Protocol-Version",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, WWW-Authenticate",
};

function unauthorizedResponse(message: string) {
  const iss = issuerUrl();
  return NextResponse.json(
    { error: "unauthorized", error_description: message },
    {
      status: 401,
      headers: {
        ...CORS_HEADERS,
        "WWW-Authenticate": `Bearer realm="ClawNote", resource_metadata="${iss}/.well-known/oauth-protected-resource"`,
      },
    },
  );
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  try {
    await resolveMcpPrincipal(req);
    return NextResponse.json(
      { name: "clawnote-mcp", version: "1.0.0", transport: "streamable-http", status: "ok" },
      { headers: CORS_HEADERS },
    );
  } catch (err) {
    if (err instanceof McpForbiddenError) {
      return NextResponse.json({ error: "forbidden", error_description: err.message }, { status: 403, headers: CORS_HEADERS });
    }
    return unauthorizedResponse(err instanceof Error ? err.message : "Authentication required");
  }
}

export async function DELETE() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  let principal;
  try {
    principal = await resolveMcpPrincipal(req);
  } catch (err) {
    if (err instanceof McpForbiddenError) {
      return NextResponse.json({ error: "forbidden", error_description: err.message }, { status: 403, headers: CORS_HEADERS });
    }
    return unauthorizedResponse(err instanceof Error ? err.message : "Authentication required");
  }

  const payload = await req.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  // Handle batch JSON-RPC arrays or single requests
  if (Array.isArray(payload)) {
    const responses = [];
    for (const item of payload) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      if (obj.id === undefined && String(obj.method ?? "").startsWith("notifications/")) continue;
      responses.push(await handleMcpJsonRpc(principal, obj));
    }
    if (responses.length === 0) return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
    return NextResponse.json(responses, { headers: CORS_HEADERS });
  }

  const msg = payload as Record<string, unknown>;
  if (msg.id === undefined && String(msg.method ?? "").startsWith("notifications/")) {
    return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
  }

  const response = await handleMcpJsonRpc(principal, msg);
  return NextResponse.json(response, { headers: CORS_HEADERS });
}
