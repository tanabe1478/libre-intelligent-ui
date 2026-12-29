import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { Http } from "@earendil-works/pi-roam/v1/server";
import { inline, path } from "./plugin.ts";
import { body } from "./frame.ts";
// Static renderer only. No transcript data in the URL, response, or server.
const policy =
  "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; worker-src blob:; base-uri 'none'; form-action 'none'; sandbox allow-scripts; frame-ancestors 'self'";
export default defineFacet((host) => {
  contribute(host, inline.id("figure-route"), (self) => {
    self.contribute(Http, {
      csp: { "frame-src": ["'self'"] },
      routes: {
        [`GET ${path}`]: {
          public: true,
          handler: async (request) => ({
            kind: "html",
            body,
            headers: {
              "Content-Security-Policy":
                policy + (request.framer ? " " + request.framer : ""),
              ...(!request.framer ? { "X-Frame-Options": "SAMEORIGIN" } : {}),
              "Cache-Control": "private, max-age=600",
            },
          }),
        },
      },
    });
  });
});
