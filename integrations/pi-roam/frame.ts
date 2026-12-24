import { assets, css } from "./assets.ts";

function diagram() {
  const w = window as any,
    data = w.data,
    main = document.querySelector("main")!;
  const fail = () => {
    main.textContent = "図を表示できません。入力形式をご確認ください。";
  };
  try {
    if (w.mermaid) {
      if (
        !/^(flowchart (TD|TB|LR|RL|BT)|sequenceDiagram)\s/.test(data) ||
        /[%<>]|\b(click|style|linkStyle|classDef|href|links?)\b/i.test(
          data.replace(/--+>>?|->>?|==>/g, ""),
        ) ||
        data.length > 4000 ||
        data.split("\n").length > 60
      )
        throw Error();
      w.mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "base",
        themeVariables: {
          primaryColor: "#e6f6f1",
          primaryBorderColor: "#268576",
          primaryTextColor: "#163b48",
          lineColor: "#466379",
          fontFamily: "system-ui",
        },
        maxEdges: 80,
        flowchart: { htmlLabels: false, useMaxWidth: true },
      });
      w.mermaid
        .render("graph1", data)
        .then(({ svg }: any) => {
          main.innerHTML = svg;
        })
        .catch(fail);
    } else if (w.echarts) {
      const { type, labels, values, unit = "" } = JSON.parse(data);
      if (
        !["bar", "line", "pie"].includes(type) ||
        !Array.isArray(labels) ||
        !Array.isArray(values) ||
        labels.length > 60 ||
        labels.length !== values.length ||
        !values.every(Number.isFinite) ||
        !labels.every((x) => typeof x === "string") ||
        typeof unit !== "string"
      )
        throw Error();
      main.style.height = "300px";
      const chart = w.echarts.init(main);
      const pie = type === "pie";
      chart.setOption({
        color: ["#147865", "#4776bb", "#eda448", "#bb617b", "#6a5899"],
        tooltip: { renderMode: "richText", trigger: "item" },
        grid: { containLabel: true, left: 20, right: 25, bottom: 18 },
        ...(pie
          ? {}
          : {
              xAxis: { type: "category", data: labels },
              yAxis: { type: "value", name: unit },
            }),
        series: [
          {
            type,
            radius: ["35%", "60%"],
            barMaxWidth: 55,
            label: { show: true, position: pie ? "outside" : "top" },
            data: values.map((value: number, i: number) => ({
              value,
              name: labels[i],
            })),
          },
        ],
      });
      window.onresize = () => chart.resize();
    }
  } catch {
    fail();
  }
}
export async function frame(kind: string) {
  const bytes = Uint8Array.from(
    atob(assets[kind as keyof typeof assets]),
    (x) => x.charCodeAt(0),
  );
  const js = await new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).text();
  return `<!doctype html><meta charset=utf-8><style>body{font:15px system-ui;margin:8px;color:#183844;background:white}main>svg{display:block;margin:auto} ${css}</style><main>読み込み中…</main><script>
window.addEventListener('message',function receive(e){
if(e.source!==parent||parent===window||typeof e.data?.source!=='string'||e.data.source.length>16000)return;
window.removeEventListener('message',receive);window.data=e.data.source;
const main=document.querySelector('main');main.textContent='';
new ResizeObserver(()=>parent.postMessage({visual:document.body.offsetHeight+22},'*')).observe(document.body);
try{const script=document.createElement('script');script.textContent=${JSON.stringify(js).replaceAll("<", "\\u003c")};document.body.appendChild(script);(${diagram.toString()})();}catch{main.textContent='描画エラー'}
});parent.postMessage({visualReady:true},'*');</script>`;
}
