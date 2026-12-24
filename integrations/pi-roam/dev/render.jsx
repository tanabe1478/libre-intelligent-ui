import React from "react";
import { createRoot } from "react-dom/client";
import { LibreUI } from "../../../dist/react.js";
import worker from "../../../dist/worker.js";
const url = URL.createObjectURL(
  new Blob([worker], { type: "text/javascript" }),
);
createRoot(document.querySelector("main")).render(
  <LibreUI source={window.data} workerFactory={() => new Worker(url)} />,
);
