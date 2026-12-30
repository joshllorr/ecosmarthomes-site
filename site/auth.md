---
title: "EcoSmartHomes - Agent Authentication & Access Specification (auth.md)"
version: "2.1.0"
date: "2026-12-30"
domain: "www.ecosmarthomes.ie"
format: "auth.md/v1"
specification: "https://workos.com/auth-md"
---

# EcoSmartHomes: AI Agent Authentication & Access

## 1. Public Read Access (No Auth Required)

All EcoSmartHomes advisory Markdown specifications, `llms.txt`, `llms-full.txt`, OpenAPI schemas, guide feeds, search endpoints, and the Solar PV estimator are **openly readable without authentication**.

- **AI Manifest**: `https://www.ecosmarthomes.ie/ai/manifest.json`
- **OpenAPI 3.0.3 Spec**: `https://www.ecosmarthomes.ie/ai/openapi.json`
- **MCP Server Card**: `https://www.ecosmarthomes.ie/.well-known/mcp/server-card.json`
- **Agent Skills Index**: `https://www.ecosmarthomes.ie/.well-known/agent-skills/index.json`

## 2. Scoped OAuth 2.0 Metadata (Partner Integrations)

No public dynamic client registration or token issuance endpoints are exposed on the static marketing host. Partner integrations requiring dedicated scopes should contact `hello@ecosmarthomes.ie` or `https://www.ecosmarthomes.ie/support/contact`.

| Scope | Permission Description |
| :--- | :--- |
| `read:retrofit_plans` | Read prioritized home energy upgrade recommendations |
| `read:ber_analysis` | Read simplified A0–G BER scale and progression routes |
| `read:grant_guidance` | Read Dec 2026 SEAI grant allocations, VAT, and SBCI loan rules |
| `read:insights` | Read CEG, Green Mortgage, Smart EV, and Budget 2027 carbon tax KPIs |

## 3. Discovery Metadata References

- **OAuth Authorization Server**: `https://www.ecosmarthomes.ie/.well-known/oauth-authorization-server`
- **OAuth Protected Resource**: `https://www.ecosmarthomes.ie/.well-known/oauth-protected-resource`
- **OpenID Connect Discovery**: `https://www.ecosmarthomes.ie/.well-known/openid-configuration`
- **API Catalog (RFC 9727)**: `https://www.ecosmarthomes.ie/.well-known/api-catalog`
- **Agent Skills Directory**: `https://www.ecosmarthomes.ie/agent-skills`
