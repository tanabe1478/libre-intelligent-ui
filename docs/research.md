# What is public, and what Libre implements independently

Design review before implementation · 2026-12-19

## Evidence

[OpenAI, How we built Intelligent UI in ChatGPT](https://openai.com/index/how-we-built-intelligent-ui/) (full text via [reader](https://r.jina.ai/https://openai.com/index/how-we-built-intelligent-ui/)) describes architectural choices, **not** a public SDK, wire specification, benchmark suite or source tree. The component names, protocol, restrictions and tests here are our own. No training or compatibility claim.

* **Tradeoff.** Markdown is cheap and streams; generated HTML spends tokens on presentation and introduces WebView costs on mobile. Fixed cards cannot easily express e.g. a comparison instead of two independent forecasts. Keep prose as the default and use composable primitives for relationships and decisions. A visual answer is not automatically a better answer.
* **Language.** A familiar Markdown + JS + JSX blend with special JS boundaries places behavior before controls. Defaults absorb spacing, typography and platform conventions. OpenAI also describes an HTML escape hatch for exceptional content. Libre deliberately excludes raw HTML, embeds and remote resources.
* **Incremental compilation.** OpenAI describes server compilation, implicit closing tags as start tags arrive, and asynchronous resources patched in later. This avoids waiting for a full app. Public material does not specify the parser or transport. Libre uses a fenced sublanguage inside ordinary Markdown, cumulative source updates, lexical JSX checkpoints and synthetic closing tags. Never invent the body of a callback or evaluate an unfinished JS expression. Compile off the browser main thread; keep compilation separately callable for server use. Do not equate incremental display with constant-cost parsing.
* **Runtime.** Their client runs isolated JS, preserves local state and component identity across program revisions and reconciles changes. The practical test is to move a slider *before* later siblings exist and retain its value and focus. Libre uses stable hook order, validated view snapshots and React reconciliation. Replacing source is distinct from appending to it. One answer must never inherit another's state.
* **Renderer.** OpenAI ships platform-native views on mobile. A protocol alone does not confer mobile support: Libre starts with native HTML controls rendered through React DOM, not a Swift or Kotlin renderer. The view protocol must be consumable without React. Host styles, accessibility, gestures and actions belong to the renderer/host.
* **Trust.** OpenAI calls out exfiltration via fetch, narrow action APIs, synthetic-data testing and isolation from the surrounding answer. A Web Worker alone still has network APIs. Libre runs guest code in QuickJS/Wasm without a module loader or host bindings. A worker is a termination boundary, not the permission boundary. Validate all returned data; do not forward guest attributes, HTML, URLs or styles. No external side effects or generic RPC. A guest can lie within its own view. Preserve host attribution and real approval surfaces outside it.
* **Costs and quality.** OpenAI reports initially more than doubling server CPU and reducing the incremental overhead to low single digits after optimization; this is not a Libre performance claim. Their model training for judgment is not a downloadable prompt. Evaluate separately: is UI needed, can a task be completed, is a partial answer legible, does state survive, are claims understandable without interaction, and does a broken widget preserve surrounding text? Test simple prose, side-by-side comparison, quantitative simulation and checklists, including narrow screens and keyboard use.

## Related primary sources and alternatives

| Source | Implication |
| --- | --- |
| [Google A2UI](https://github.com/google/A2UI#readme) | Declarative catalog and streaming protocol with developer-granted capabilities and multiple renderers. Prefer this when no guest JS is acceptable. Borrow the strict data boundary, not its wire format. |
| [Vercel json-render](https://github.com/vercel-labs/json-render) | Catalog drives prompt and spec, registry maps to trusted components, SpecStream builds incremental state. Excellent for known host actions. Libre instead needs model-authored local calculations and closures. |
| [MDX compiler](https://mdxjs.com/packages/mdx/) and [security](https://mdxjs.com/getting-started/#security) | Familiar content plus executable expressions, but compiling to a function body is not sandboxing. Do not evaluate model MDX in the host. |
| [QuickJS-WASI](https://github.com/vercel-labs/quickjs-wasi) | Explicit Wasm bytes, memory and stack limits, interrupt callbacks and optional module/host capabilities. Keep optional capabilities absent. Pair cooperative interruption with an external deadline covering the parser and native operations too. |
| [Acorn JSX](https://github.com/acornjs/acorn-jsx) · [Sucrase](https://github.com/alangpierce/sucrase) | Lexical context distinguishes a closing tag from `<` in an expression or a quoted string. Transform JSX to guest factory calls, not DOM creation. |

## Integration constraints found in the first consumer

Dolphin formerly keyed a widget by complete source, hid streaming code, recreated workers for new source and rendered live and stored answers in different React subtrees. A parser alone cannot fix that. Preserve session identity across a live-to-saved transition, test that real path, retain old fenced answers and keep Bot permissions outside this package. Package the worker and Wasm locally for offline Electron; no CDN, remote API, global eval or per-consumer source copies.
