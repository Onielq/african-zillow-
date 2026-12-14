import { PostHog } from "posthog-node";

let client: PostHog | null = null;
let warnedMissingConfiguration = false;

export function getPostHogClient(): PostHog | null {
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
  const validHost = Boolean(host && /^https:\/\/(us|eu)\.i\.posthog\.com$/.test(host));

  if (!token || !host || !validHost) {
    if (!warnedMissingConfiguration && process.env.NODE_ENV !== "production") {
      warnedMissingConfiguration = true;
      const missingVariable = !token ? "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN" : "NEXT_PUBLIC_POSTHOG_HOST";
      console.warn(`${missingVariable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missingVariable} is configured`);
    }
    return null;
  }

  if (!client) {
    client = new PostHog(token, { host, flushAt: 1, flushInterval: 0, requestTimeout: 1500, fetchRetryCount: 0 });
  }
  return client;
}
