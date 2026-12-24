import { defineFacet } from "@earendil-works/pi-roam/v1";
import { Components, componentOf } from "@earendil-works/pi-roam/v1/web";
import { AnswerFoot } from "@earendil-works/pi-roam/v1/web/transcript";
import { useState, useEffect, useRef, type ComponentProps } from "react";
import { parse } from "./parse.ts";
function Panel({ kind, data }: { kind: string; data: string }) {
  const [ready, set] = useState(false),
    ref = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const resize = (e: MessageEvent) => {
      const el = ref.current;
      if (!el || e.source !== el.contentWindow) return;
      if (e.data?.visualReady === true)
        el.contentWindow?.postMessage({ source: data }, "*");
      if (Number.isFinite(e.data?.visual)) {
        el.style.height = Math.min(720, Math.max(90, e.data.visual)) + "px";
        set(true);
      }
    };
    window.addEventListener("message", resize);
    if (ref.current) ref.current.src = "/x/tanabe.visual/render/" + kind;
    return () => window.removeEventListener("message", resize);
  }, [kind, data]);
  return (
    <details open style={{ marginBlock: 12 }}>
      <summary style={{ cursor: "pointer", fontSize: 13 }}>
        {kind === "ui"
          ? "Libre UI"
          : kind === "chart"
            ? "グラフ"
            : "構成・流れ"}
      </summary>
      {!ready && <small>図を読み込んでいます…</small>}
      <iframe
        title="Visual Answers"
        ref={ref}
        sandbox="allow-scripts"
        style={{
          display: "block",
          width: "100%",
          height: 280,
          border: 0,
          borderRadius: 12,
          marginTop: 6,
        }}
      />
    </details>
  );
}
function Foot(p: ComponentProps<typeof AnswerFoot>) {
  const m = parse(p.answer.markdown);
  return (
    <>
      {m && <Panel key={p.answer.key} kind={m[0]} data={m[1]} />}
      <p.BuiltIn {...p} />
    </>
  );
}
export default defineFacet((_, self) => {
  self.contribute(Components, [
    componentOf(AnswerFoot, Foot, { replaces: true }),
  ]);
});
