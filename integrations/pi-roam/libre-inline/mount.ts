// Only complete, flush-left fences. Skip other fenced examples, including longer fences.
export function blocks(md: string) {
  const out: { source: string; format: string }[] = [];
  const lines = md.replaceAll("\r\n", "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const open = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(lines[i]);
    if (!open) continue;
    const first = i,
      mark = open[1],
      end = new RegExp("^ {0,3}" + mark[0] + "{" + mark.length + ",}\\s*$");
    while (++i < lines.length && !end.test(lines[i])) {}
    if (i === lines.length || !/^```libre-(ui|md)\s*$/.test(lines[first]))
      continue;
    const source = lines
      .slice(first + 1, i)
      .join("\n")
      .trim();
    if (source && source.length <= 48000)
      out.push({
        source,
        format: open[2].trim() === "libre-md" ? "document" : "app",
      });
  }
  return out.slice(0, 8);
}
type Revision = { source: string; format: string; streaming: boolean };
const selector = "[data-code-snippet]";
function snippets(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
    (n) => !n.closest("[data-transcript-markdown] :is(blockquote,li,details)"),
  );
}
function content(n: HTMLElement) {
  return n.querySelector("pre code")?.textContent?.trim() ?? "";
}
function figure(
  node: HTMLElement,
  index: number,
  initial: Revision,
  path: string,
) {
  const frame = document.createElement("iframe");
  frame.title = "Libre UI · 図 " + (index + 1);
  frame.setAttribute("sandbox", "allow-scripts");
  frame.referrerPolicy = "no-referrer";
  frame.style.cssText = "display:block;width:100%;height:0;border:0;margin:0;";
  const prev = node.style.display;
  let port: MessagePort | undefined,
    latest = initial;
  function send() {
    port?.postMessage({
      ...latest,
      dark: matchMedia("(prefers-color-scheme: dark)").matches,
    });
  }
  function receive(e: MessageEvent) {
    if (
      e.source !== frame.contentWindow ||
      e.origin !== "null" ||
      e.data !== "libre-stream-v2" ||
      !e.ports[0]
    )
      return;
    port?.close();
    port = e.ports[0];
    port.onmessage = ({ data }) => {
      if (!Number.isFinite(data) || data < 32) return;
      frame.style.height = Math.min(1400, Math.ceil(data) + 2) + "px";
      node.style.display = "none";
    };
    send();
  }
  window.addEventListener("message", receive);
  frame.src = path;
  node.after(frame);
  return {
    frame,
    update(next: Revision) {
      if (
        latest.format !== next.format ||
        !next.source.startsWith(latest.source) ||
        !frame.isConnected
      )
        return false;
      if (
        next.source !== latest.source ||
        next.streaming !== latest.streaming
      ) {
        latest = next;
        send();
      }
      return true;
    },
    dispose() {
      window.removeEventListener("message", receive);
      port?.close();
      frame.remove();
      node.style.display = prev;
    },
  };
}
const active = new Map<HTMLElement, ReturnType<typeof figure>>();
const finished = new WeakSet<HTMLElement>();
function drop(n: HTMLElement) {
  active.get(n)?.dispose();
  active.delete(n);
}
function render(n: HTMLElement, i: number, r: Revision, path: string) {
  if (active.get(n)?.update(r)) return;
  drop(n);
  active.set(n, figure(n, i, r, path));
}
// The footer supplies the authoritative fence language. Adopt the live iframe rather than reloading it.
export function mount(root: HTMLElement, md: string, path: string) {
  finished.add(root);
  const nodes = snippets(root),
    used = new Set<HTMLElement>();
  let cursor = 0;
  for (const [i, props] of blocks(md).entries()) {
    const at = nodes.findIndex(
      (n, j) => j >= cursor && content(n) === props.source,
    );
    if (at < 0) continue;
    cursor = at + 1;
    used.add(nodes[at]);
    render(nodes[at], i, { ...props, streaming: false }, path);
  }
  for (const n of nodes) if (!used.has(n)) drop(n);
  return () => {
    finished.delete(root);
    for (const n of used) drop(n);
  };
}
// Pi suppresses the fence language while writing. Require an explicit first-line opt-in,
// never guess that an arbitrary JS example should be evaluated.
function preview(root: HTMLElement, path: string) {
  if (
    finished.has(root) ||
    !root.isConnected ||
    !root.closest('article[data-transcript-answer="note"]')
  )
    return;
  let index = 0;
  for (const n of snippets(root)) {
    const source = content(n);
    if (
      !/^\/\/ libre-ui\r?\n/.test(source) ||
      source.length > 48000 ||
      index >= 8
    ) {
      drop(n);
      continue;
    }
    render(n, index++, { source, format: "app", streaming: true }, path);
  }
}
export function observe(path: string) {
  const roots = new Set<HTMLElement>();
  let raf = 0;
  const mark =
    'article[data-transcript-answer="note"] [data-transcript-markdown]';
  function flush() {
    raf = 0;
    for (const [n, f] of active)
      if (!n.isConnected || !f.frame.isConnected) drop(n);
    for (const r of roots) preview(r, path);
    roots.clear();
  }
  const watch = new MutationObserver((records) => {
    for (const rec of records) {
      const t =
        rec.target instanceof Element ? rec.target : rec.target.parentElement;
      const r = t?.closest<HTMLElement>(mark);
      if (r) roots.add(r);
      else if (rec.type === "childList")
        for (const child of rec.addedNodes)
          if (child instanceof HTMLElement) {
            if (child.matches(mark)) roots.add(child);
            child
              .querySelectorAll<HTMLElement>(mark)
              .forEach((n) => roots.add(n));
          }
    }
    if (
      !raf &&
      (roots.size ||
        (active.size && records.some((r) => r.removedNodes.length)))
    )
      raf = requestAnimationFrame(flush);
  });
  watch.observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  document.querySelectorAll<HTMLElement>(mark).forEach((r) => preview(r, path));
  return () => {
    watch.disconnect();
    cancelAnimationFrame(raf);
    for (const n of active.keys()) drop(n);
  };
}
