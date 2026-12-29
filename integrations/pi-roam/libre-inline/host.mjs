import React from "react";
import { createRoot } from "react-dom/client";
import { LibreUI } from "libre-intelligent-ui/react";
async function start() {
  const main = document.querySelector("main");
  const root = createRoot(main);
  const { port1, port2 } = new MessageChannel();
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
  const workerFactory = () => new Worker(url, { type: "classic" });
  new ResizeObserver(() => {
    if (main.querySelector(".liui"))
      port1.postMessage(main.getBoundingClientRect().height);
  }).observe(main);
  port1.onmessage = ({ data: { source, streaming, format, dark } }) => {
    document.documentElement.classList.toggle("dark", dark);
    root.render(
      React.createElement(LibreUI, {
        source,
        streaming,
        format,
        locale: "ja",
        workerFactory,
      }),
    );
  };
  parent.postMessage("libre-stream-v2", "*", [port2]);
}
start().catch(() => {
  document.querySelector("main").textContent = "UI を起動できませんでした。";
});
