// The hidden WebView that runs Stockfish for the app (see lib/engine.ts).
// Its page is given peakchess.tech as its origin, so it can start the website's own engine worker
// (/engine/stockfish-19-lite-single.js and its .wasm). After the first download the WebView's cache
// keeps them. Nothing is shown: the view is 1x1 and transparent.
import { useEffect, useReducer, useRef, type ComponentRef } from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { onEngineRetry, onEngineWanted, peekEngine } from "../lib/engine";
import { SITE_BASE } from "../lib/api";

const ENGINE_JS = "/engine/stockfish-19-lite-single.js";

// Lines are batched (40 ms) so a deep search doesn't flood the bridge; "bestmove" and "readyok"
// go at once because something is waiting for them.
const PAGE = `<!doctype html><html><head><meta charset="utf-8"></head><body><script>
(function () {
  var send = function (s) { window.ReactNativeWebView.postMessage(s); };
  var buf = [], timer = null;
  function flush() { if (buf.length) { send(buf.join("\\n")); buf = []; } timer = null; }
  try {
    var w = new Worker(${JSON.stringify(ENGINE_JS)});
    w.onmessage = function (e) {
      var line = String(e.data);
      buf.push(line);
      if (line.indexOf("bestmove") === 0 || line.indexOf("readyok") === 0) { if (timer) clearTimeout(timer); flush(); }
      else if (!timer) timer = setTimeout(flush, 40);
    };
    w.onerror = function (e) { send("__error " + ((e && e.message) || "the engine could not start")); };
    window.__uci = function (cmd) { w.postMessage(cmd); };
    send("__ready");
  } catch (e) {
    send("__error " + ((e && e.message) || String(e)));
  }
})();
</script></body></html>`;

export function EngineHost() {
  const [, wake] = useReducer((n: number) => n + 1, 0);
  const [generation, restart] = useReducer((n: number) => n + 1, 0);
  const view = useRef<ComponentRef<typeof WebView>>(null);
  useEffect(() => onEngineWanted(wake), []);
  useEffect(() => onEngineRetry(restart), []);

  const engine = peekEngine();
  if (!engine) return null;

  const onMessage = (e: WebViewMessageEvent) => {
    const data = e.nativeEvent.data;
    if (data === "__ready") {
      engine.attach((cmd) => view.current?.injectJavaScript(`window.__uci(${JSON.stringify(cmd)});true;`));
      return;
    }
    if (data.startsWith("__error")) {
      engine.fail("The engine couldn't start. Check your internet connection and try again.");
      return;
    }
    for (const line of data.split("\n")) engine.feed(line);
  };

  // Android may kill the WebView's renderer to free memory: start a fresh one
  const gone = () => {
    engine.detach();
    restart();
  };

  return (
    <View style={st.host} pointerEvents="none">
      <WebView
        key={generation}
        ref={view}
        source={{ html: PAGE, baseUrl: `${SITE_BASE}/` }}
        originWhitelist={["*"]}
        javaScriptEnabled
        cacheEnabled
        cacheMode="LOAD_DEFAULT"
        onMessage={onMessage}
        onRenderProcessGone={gone}
        onError={() => engine.fail("The engine couldn't start. Check your internet connection and try again.")}
        style={st.web}
      />
    </View>
  );
}

const st = StyleSheet.create({
  host: { position: "absolute", width: 1, height: 1, opacity: 0, left: -10, top: -10, overflow: "hidden" },
  web: { width: 1, height: 1, backgroundColor: "transparent" },
});
