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

// RFC 8414 OAuth 2.0 Authorization Server Metadata for MCP clients.
export function GET() {
  const iss = issuerUrl();
  return NextResponse.json(
    {
      issuer: iss,
      authorization_endpoint: `${iss}/api/auth/oidc/authorize`,
      token_endpoint: `${iss}/api/auth/oidc/token`,
      userinfo_endpoint: `${iss}/api/auth/oidc/userinfo`,
      registration_endpoint: `${iss}/api/auth/oidc/register`,
      jwks_uri: `${iss}/.well-known/jwks.json`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
      scopes_supported: ["openid", "profile", "email", "offline_access", "mcp:tools"],
    },
    { headers: CORS_HEADERS },
  );
}
