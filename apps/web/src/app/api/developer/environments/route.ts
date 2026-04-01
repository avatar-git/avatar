/**
 * GET /api/developer/environments — List available environments
 *
 * Environments are not stored in the DB — they are derived from
 * deployment configuration. Returns a static list based on the
 * current Vercel deployment.
 */

import { NextResponse } from "next/server";
import { requireDeveloperAuth } from "../_lib/auth";

export async function GET() {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const vercelUrl = process.env.VERCEL_URL;
  const baseUrl = vercelUrl ? `https://${vercelUrl}` : "http://localhost:3000";

  const environments = [
    {
      id: "dev",
      name: "development" as const,
      apiBaseUrl: "http://localhost:3000/api",
      webhookUrl: "",
      modelVersion: "latest",
    },
    {
      id: "staging",
      name: "staging" as const,
      apiBaseUrl: `${baseUrl}/api`,
      webhookUrl: `${baseUrl}/api/webhooks/ingest`,
      modelVersion: "latest",
    },
    {
      id: "prod",
      name: "production" as const,
      apiBaseUrl: "https://avatar.vercel.app/api",
      webhookUrl: "https://avatar.vercel.app/api/webhooks/ingest",
      modelVersion: "stable",
    },
  ];

  return NextResponse.json(environments);
}
