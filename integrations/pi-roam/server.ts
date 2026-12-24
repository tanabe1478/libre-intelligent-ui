import { defineFacet, contribute, plugin } from "@earendil-works/pi-roam/v1";
import { Http } from "@earendil-works/pi-roam/v1/server";
import { frame } from "./frame.ts";
const v = plugin("tanabe.visual");
export default defineFacet((host) => {
  contribute(host, v.id("frames"), (self) => {
    self.contribute(Http, {
      csp: { "frame-src": ["'self'"] },
      routes: {
        [`GET ${v.route("render")}/:kind`]: {
          public: true,
          handler: async (request) => {
            const k = request.params.kind;
            if (!["ui", "chart", "mermaid"].includes(k))
              return { kind: "error", status: 404 };
            return {
              kind: "html",
              body: await frame(k),
              headers: {
                "X-Frame-Options": "SAMEORIGIN",
                "Content-Security-Policy": `sandbox allow-scripts; frame-ancestors 'self' ${request.framer ?? ""}; default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; worker-src blob:; base-uri 'none'; form-action 'none'`,
                "Referrer-Policy": "no-referrer",
              },
            };
          },
        },
      },
    });
  });
});
