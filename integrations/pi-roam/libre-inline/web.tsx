import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { Components, componentOf } from "@earendil-works/pi-roam/v1/web";
import {
  AnswerFoot,
  type AnswerFootProps,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { useLayoutEffect, useRef } from "react";
import { path, inline } from "./plugin.ts";
import { mount, observe } from "./mount.ts";
function Foot(props: AnswerFootProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const { answer, BuiltIn } = props;
  useLayoutEffect(() => {
    const root = ref.current
      ?.closest('article[data-transcript-answer="final"]')
      ?.querySelector<HTMLElement>("[data-transcript-markdown]");
    if (
      root &&
      (answer.markdown.includes("```libre-") ||
        answer.markdown.includes("// libre-ui"))
    )
      return mount(root, answer.markdown, path);
  }, [answer.key, answer.markdown]);
  return (
    <>
      <span hidden ref={ref} />
      <BuiltIn {...props} />
    </>
  );
}
export default defineFacet((_host, self) => {
  contribute(_host, inline.id("stream-observer"), (live) => {
    live.onLive(async (ctx) => {
      const stop = observe(path);
      try {
        await new Promise<void>((resolve) =>
          ctx.abortSignal?.addEventListener("abort", () => resolve(), {
            once: true,
          }),
        );
      } finally {
        stop();
      }
    });
  });
  self.contribute(Components, [
    componentOf(AnswerFoot, Foot, { replaces: true }),
  ]);
});
