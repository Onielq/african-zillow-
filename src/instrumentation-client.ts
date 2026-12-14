import posthog from "posthog-js";

const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
const validHost = Boolean(host && /^https:\/\/(us|eu)\.i\.posthog\.com$/.test(host));

if (token && host && validHost) {
  const region = host.includes("eu.i.posthog.com") ? "eu" : "us";
  posthog.init(token, {
    api_host: "/rli-posthog",
    ui_host: `https://${region}.posthog.com`,
    defaults: "2026-08-30",
    capture_pageview: "history_change",
    capture_pageleave: true,
    capture_performance: { web_vitals: true },
    autocapture: true,
    capture_exceptions: true,
    debug: process.env.NODE_ENV === "development"
  });
} else if (process.env.NODE_ENV !== "production") {
  const missingVariable = !token ? "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN" : "NEXT_PUBLIC_POSTHOG_HOST";
  console.error(`${missingVariable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missingVariable} is configured`);
}
