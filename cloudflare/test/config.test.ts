import { describe, expect, it } from "vitest";
import wranglerConfigText from "../wrangler.jsonc?raw";

const config = JSON.parse(wranglerConfigText);

describe("Cloudflare deployment configuration", () => {
  it("does not set unsupported per-Worker CPU limits on the Free plan", () => {
    expect(config.limits).toBeUndefined();
    expect(config.preview_urls).toBe(false);
  });

  it("keeps production data bindings unchanged", () => {
    expect(config.d1_databases[0].database_name).toBe("fsmarketing-db");
    expect(config.r2_buckets[0].bucket_name).toBe("fsmarketing-os");
    expect(config.queues.producers[0].queue).toBe("fsmarketing-jobs");
    expect(config.queues.consumers[0].queue).toBe("fsmarketing-jobs");
  });

  it("isolates staging from production databases and queues", () => {
    const staging = config.env.staging;
    expect(staging.name).toBe("fsmarketing-api-staging");
    expect(staging.vars.APP_ENV).toBe("staging");
    expect(staging.preview_urls).toBe(false);
    expect(staging.vars.R2_STORAGE_ENABLED).toBe("false");
    expect(staging.vars.CLERK_ISSUER).toBe("https://clerk.fsmarketing.pro");
    expect(staging.vars.CLERK_JWKS_URL).toBe("https://clerk.fsmarketing.pro/.well-known/jwks.json");
    expect(staging.vars.CLERK_AUTHORIZED_PARTIES).toBe("https://fsmarketing.pro,https://admin.fsmarketing.pro");
    expect(staging.d1_databases ?? []).toHaveLength(0);
    expect(staging.queues).toBeUndefined();
    expect(staging.r2_buckets).toHaveLength(1);
    expect(staging.r2_buckets[0].bucket_name).toBe("fsmarketing-staging-os");
  });
});
