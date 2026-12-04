import type { NeonDriftTestApi } from "../testing/TestBridge";

declare global {
  interface Window {
    __NEON_DRIFT_TEST__?: NeonDriftTestApi;
  }
}

export {};
