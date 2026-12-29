import React from "react";
import { createRoot } from "react-dom/client";
import { LibreUI } from "libre-intelligent-ui/react";
async function start() {
  const bytes = Uint8Array.from(
    atob(document.querySelector("#worker").textContent),
    (c) => c.charCodeAt(0),
  );
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const url = URL.createObjectURL(
    new Blob([await new Response(stream).arrayBuffer()], {
      type: "text/javascript",
    }),
  );
  const props = JSON.parse(document.querySelector("#guest").textContent);
  createRoot(document.querySelector("main")).render(
    React.createElement(LibreUI, {
      ...props,
      locale: "ja",
      workerFactory: () => new Worker(url, { type: "classic" }),
    }),
  );
}
start().catch((e) => {
  document.querySelector("main").textContent = String(e);
});
