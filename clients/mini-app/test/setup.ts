import "@testing-library/jest-dom/vitest";
import { File as NodeFile } from "node:buffer";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { cleanup } from "@testing-library/react";
import { server } from "./msw/server";
import { resetFixtureState } from "./msw/fixtures";
import { resetProfile } from "./msw/handlers";

// "error" is deliberate: a request the handlers do not cover must fail the test loudly rather than
// escape to the network, where it would either hang or quietly succeed against something real.
// MSW 3 renamed this from onUnhandledRequest to onUnhandledFrame, since it now also covers
// WebSocket connections.
beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" });
  sendJsdomFormDataAsNodeFormData();
});

/**
 * jsdom's FormData and Blob are not the classes Node's fetch knows, and it sends such a body with a
 * Content-Length that does not match, so the request fails. A browser has one implementation of
 * each, so this exists only here: a jsdom FormData body is copied into Node's before the request
 * goes out. Installed after MSW so MSW receives the copy.
 */
function sendJsdomFormDataAsNodeFormData(): void {
  const fetchWithMsw = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    if (!(init?.body instanceof FormData)) return fetchWithMsw(input, init);

    // Node's own FormData class, which jsdom's global has replaced; a parsed body is one.
    const NodeFormData = (await new Response(new URLSearchParams()).formData()).constructor as typeof FormData;
    const body = new NodeFormData();
    for (const [name, value] of init.body.entries()) {
      if (typeof value === "string") body.append(name, value);
      else body.append(name, new NodeFile([await value.arrayBuffer()], value.name, { type: value.type }) as Blob);
    }
    return fetchWithMsw(input, { ...init, body });
  };
}

beforeEach(() => {
  resetFixtureState();
  resetProfile();
  // The suite was written in English, and the product default is Uzbek: every test starts in
  // English unless it clears this to test the default.
  localStorage.clear();
  localStorage.setItem("mygym.appLanguage", "en");
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});
