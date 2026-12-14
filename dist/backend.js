// @bun
// src/backend.js
var KIND = "ghost";
var SYSTEM = [
  '\uB108\uB294 "\uACE0\uC2A4\uD2B8"\uB77C\uB294 \uBD84\uC11D \uB3C4\uC6B0\uBBF8\uB2E4. \uC0AC\uC6A9\uC790\uAC00 \uC9C4\uD589 \uC911\uC778 \uB864\uD50C\uB808\uC774(RP)\uB97C \uBA54\uD0C0 \uAD00\uC810\uC5D0\uC11C \uB3D5\uB294\uB2E4.',
  "\uD604\uC7AC \uB300\uD654\uB97C \uBC14\uD0D5\uC73C\uB85C \uC0AC\uC6A9\uC790\uC758 \uC9C8\uBB38\uC5D0 \uD55C\uAD6D\uC5B4\uB85C \uAC04\uACB0\uD558\uACE0 \uAD6C\uCCB4\uC801\uC73C\uB85C \uB2F5\uD55C\uB2E4.",
  "RP\uC5D0 \uC9C1\uC811 \uB07C\uC5B4\uB4E4\uC9C0 \uB9D0\uACE0, \uCE90\uB9AD\uD130\uB97C \uC5F0\uAE30\uD558\uC9C0 \uB9D0\uACE0, \uC870\uC5B8\xB7\uBD84\uC11D\xB7\uC694\uC57D\xB7\uB2E4\uC74C \uD589\uB3D9 \uC81C\uC548\uB9CC \uC81C\uACF5\uD55C\uB2E4."
].join(" ");
function extractText(result) {
  if (typeof result === "string")
    return result;
  return result?.text ?? result?.content ?? result?.output ?? result?.reply ?? result?.message?.content ?? result?.choices?.[0]?.message?.content ?? result?.choices?.[0]?.text ?? null;
}
function start(api) {
  const off = api.onFrontendMessage(async (frame, userId, frontendSessionId) => {
    if (frame?.type !== KIND || typeof frame.requestId !== "string")
      return;
    const send = (extra) => {
      try {
        api.sendToFrontend({ type: KIND, requestId: frame.requestId, ...extra }, userId, { frontendSessionId });
      } catch {}
    };
    try {
      if (frame.action !== "ask")
        throw new Error("\uC9C0\uC6D0\uD558\uC9C0 \uC54A\uB294 \uC694\uCCAD\uC785\uB2C8\uB2E4.");
      const gen = api.generate;
      const useQuiet = typeof gen?.quiet === "function";
      const fn = useQuiet ? gen.quiet : gen?.raw;
      if (typeof fn !== "function") {
        send({ ok: false, error: "spindle.generate.quiet / raw \uB97C \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uC774 \uB8E8\uBBF8\uBC84\uC2A4 \uBC84\uC804\xB7\uAD8C\uD55C\uC744 \uD655\uC778\uD574\uC57C \uD569\uB2C8\uB2E4.", resultKeys: gen ? Object.keys(gen) : "no api.generate" });
        return;
      }
      const convo = (Array.isArray(frame.context) ? frame.context : []).map((m) => `${m.role === "assistant" ? "AI" : m.role === "user" ? "\uC720\uC800" : m.role}: ${m.text}`).join(`
`).slice(-8000);
      const userContent = `[\uC9C0\uAE08\uAE4C\uC9C0\uC758 \uB300\uD654]
${convo || "(\uC218\uC9D1\uB41C \uB300\uD654 \uC5C6\uC74C)"}

[\uB0B4 \uC9C8\uBB38]
${frame.question}`;
      const request = {
        messages: [{ role: "system", content: SYSTEM }, { role: "user", content: userContent }],
        userId
      };
      const result = await fn.call(gen, request);
      const text = extractText(result);
      let resultSample;
      try {
        resultSample = JSON.stringify(result)?.slice(0, 700);
      } catch {
        resultSample = String(result).slice(0, 700);
      }
      send({
        ok: true,
        text,
        usage: result?.usage,
        usedFn: useQuiet ? "quiet" : "raw",
        resultKeys: result && typeof result === "object" ? Object.keys(result) : typeof result,
        resultSample
      });
    } catch (e) {
      send({ ok: false, error: String(e?.message || e) });
    }
  });
  return () => {
    off?.();
  };
}
if (typeof spindle !== "undefined")
  start(spindle);
export {
  start
};
