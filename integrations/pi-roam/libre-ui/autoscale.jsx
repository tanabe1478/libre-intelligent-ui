function App() {
  const [rate, set] = useState(20);
  const count = Math.min(10, Math.ceil(100 / rate));
  const done = Math.min(100, count * rate);
  const cost = (count / 4).toFixed(2);
  const status =
    done < 100 ? "処理能力が不足" : rate === 25 ? "正常稼働" : "外見上は正常";
  const note =
    done < 100
      ? "上限の10台でも毎秒" + (100 - done) + "件が処理しきれません。"
      : rate === 25
        ? "4台で毎秒100件を処理できます。"
        : "自動増設で性能低下が隠れています。あと" +
          (10 - count) +
          "台まで増設できます。";
  return (
    <box>
      <title>自動化による異常の隠蔽</title>
      <caption>
        毎秒100件のリクエストを最大10台で処理します。スライダーを左に動かして、1台の性能を下げてみてください。
      </caption>
      <slider min={5} max={25} step={1} value={rate} onChange={set}>
        1台あたりの処理能力
      </slider>
      <row>
        <caption>性能劣化</caption>
        <caption>正常時</caption>
      </row>
      <divider />
      <row>
        <box>
          <caption>外から見える処理件数</caption>
          <metric>{done}件/秒</metric>
        </box>
        <box>
          <caption>内部のサーバー台数</caption>
          <metric>{count}台</metric>
        </box>
      </row>
      <row>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
          <box key={i}>
            {i <= 4 ? (
              <badge>標準</badge>
            ) : i <= count ? (
              <text>増設</text>
            ) : (
              <caption>待機</caption>
            )}
            <caption>{i}</caption>
          </box>
        ))}
      </row>
      <row>
        <caption>正常時と比較したサーバー費用</caption>
        <title>{cost}倍</title>
      </row>
      <progress value={count} max={10}>
        稼働率（台数）
      </progress>
      <card>
        <title>{status}</title>
        <text>{note}</text>
      </card>
      <button onClick={() => set(25)}>正常な状態に戻す</button>
    </box>
  );
}
