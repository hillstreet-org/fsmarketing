import type { Env as FSMarketingEnv } from "../src/index";

declare global {
  namespace Cloudflare {
    interface Env extends FSMarketingEnv {}
  }
}

export {};
