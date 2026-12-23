import { describe, expect, it } from "vitest";
import wranglerConfigText from "../wrangler.jsonc?raw";

const config = JSON.parse(wranglerConfigText);

describe("Cloudflare deployment configuration", () => {
  it("does not set unsupported per-Worker CPU limits on the Free plan", () => {
    expect(config.limits).toBeUndefined();
    expect(config.preview_urls).toBe(false);
  });

  it("defines an isolated staging Worker with the existing D1 and no queue consumer", () => {
    const staging = config.env.staging;
    expect(staging.name).toBe("fsmarketing-api-staging");
    expect(staging.vars.APP_ENV).toBe("staging");
    expect(staging.preview_urls).toBe(false);
    expect(staging.vars.R2_STORAGE_ENABLED).toBe("false");
    expect(staging.d1_databases[0].database_id).toBe(config.d1_databases[0].database_id);
    expect(staging.queues.consumers ?? []).toHaveLength(0);
  });
});
