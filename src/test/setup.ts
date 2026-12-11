import "@testing-library/jest-dom";
import { afterAll, afterEach, expect } from "vitest";

// Keep the real SDK and domain code. Tests that exercise a transport supply
// their own double. Remember unexpected I/O even if its caller handles errors.
let unexpectedRequest: Error | undefined;

function blockRequest(transport: string): never {
  const error = new Error(`Unexpected ${transport} in Vitest. Provide a test transport.`);
  unexpectedRequest ??= error;
  throw error;
}

function checkRequests() {
  const error = unexpectedRequest;
  unexpectedRequest = undefined;
  if (error) throw error;
}

afterEach(checkRequests);
afterAll(checkRequests);

const nativeFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  // The opt-in hierarchy integration suite starts real PostgREST at a random
  // loopback port. Keep that native path and prohibit redirects off the target.
  if (process.env.HIERARCHY_COMPAT === "1" &&
      expect.getState().testPath?.endsWith("/src/test/integration/hierarchyFrontendCompat.integration.test.ts")) {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.protocol === "http:" && url.hostname === "127.0.0.1" && url.port) {
      return nativeFetch(input, { ...init, redirect: "error" });
    }
  }
  return blockRequest("fetch");
};

XMLHttpRequest.prototype.send = () => blockRequest("XMLHttpRequest");
globalThis.WebSocket = new Proxy(globalThis.WebSocket, {
  construct: () => blockRequest("WebSocket"),
});
if (navigator.sendBeacon) {
  navigator.sendBeacon = () => blockRequest("sendBeacon");
}

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
