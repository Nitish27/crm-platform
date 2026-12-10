# MCP integrations

Milestone 4.11 adds two read-only integrations. A compatible AI app can search CRM records and preview live reports. The CRM assistant can search an approved support system and display ticket IDs, titles, and statuses.

Run the normal `pnpm db:migrate` deployment step before starting the API with MCP enabled.

## Connect an AI app to the CRM

1. Configure an OAuth authorization server and register the external AI app with it. Configure the `crm:read` scope and use the workspace MCP URL as the access token resource and audience.
2. Set `MCP_OAUTH` in the API environment and restart the API. The public HTTPS proxy must forward `/api/v1/mcp/*` and `/.well-known/oauth-protected-resource/*` to the API.
3. Open **Settings → MCP integrations** as a workspace owner. Use the displayed MCP URL in the AI app. Approve the app's OAuth client ID and your subject from the configured identity provider.
4. Connect through the AI app's OAuth flow. Try asking for matching contacts or a workspace report. Revoke the connection from the same settings page when access ends.

```json
{
  "publicOrigin": "https://crm.example.com",
  "issuer": "https://identity.example.com",
  "introspectionUrl": "https://identity.example.com/introspect",
  "clientId": "crm-resource-server",
  "clientSecret": "<resource-server introspection secret>"
}
```

Set `MCP_OAUTH` to this object as a single JSON string. The API uses Basic client authentication at the configured RFC 7662 introspection endpoint. The provider must return an active token's `iss`, `aud`, `sub`, `client_id`, `scope`, and `exp`. The introspection credentials identify the CRM resource server. The client ID in workspace settings identifies the external app that obtained the user's token. Verify the subject and app ID with the identity provider before approving a connection.

The MCP SDK serves modern and legacy Streamable HTTP discovery and tool calls. The available tools are `find_records` and `run_report`. The OAuth audience is the exact workspace URL. Current CRM permissions determine available record types and report datasets. Searches return up to five matches with CRM links. Report previews return up to eight rows. Revoking the grant, removing the membership, or revoking read permissions takes effect on subsequent calls.

## Enable support ticket search

Configure a support MCP endpoint with credentials restricted to the selected workspace's support data. Set `MCP_SUPPORT` to a single JSON value and restart the API.

```json
{
  "organizationId": "<workspace UUID>",
  "url": "https://support.example.com/mcp",
  "bearerToken": "<workspace-specific read-only support token>"
}
```

The connector implements `search_support_tickets` over Streamable HTTP. It accepts `{ "query": "Morgan", "limit": 5 }` and returns structured content with the following shape.

```json
{
  "tickets": [{ "id": "T-17", "title": "Account question", "status": "Open" }]
}
```

A workspace owner enables search in **Settings → MCP integrations**. Members with Directory access can use **CRM assistant → Support tickets**. The search sends the text typed in that form and the fixed result limit. Connector results display as plain text sources. Changing the endpoint or token requires fresh workspace approval. Revocation or permission loss while a lookup is in flight prevents the CRM from returning its result.

CRM MCP calls and support lookup attempts each have workspace limits of 20 per rolling hour and 200 per UTC month. Workspace audit history records approvals, revocations, and lookup activity. Provider credentials stay in the API environment.
