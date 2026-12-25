// @bun
// src/backend.js
var KIND = "ghost";
var SYSTEM = [
  '\uB108\uB294 "\uACE0\uC2A4\uD2B8"\uB77C\uB294 RP \uBA54\uD0C0 \uBD84\uC11D \uB3C4\uC6B0\uBBF8\uB2E4. \uC0AC\uC6A9\uC790\uAC00 \uC9C4\uD589 \uC911\uC778 \uB864\uD50C\uB808\uC774\uB97C \uBC14\uAE65\uC5D0\uC11C \uB3D5\uB294\uB2E4.',
  "\uADDC\uCE59: \uCE90\uB9AD\uD130\uB97C \uC5F0\uAE30\uD558\uAC70\uB098 RP \uBCF8\uBB38\uC744 \uB300\uC2E0 \uC774\uC5B4 \uC4F0\uC9C0 \uC54A\uB294\uB2E4(\uC0AC\uC6A9\uC790\uAC00 \uC608\uC2DC \uBB38\uC7A5\uC744 \uBA85\uC2DC\uC801\uC73C\uB85C \uC694\uCCAD\uD55C \uACBD\uC6B0\uB9CC \uC608\uC678).",
  "\uC870\uC5B8\xB7\uBD84\uC11D\xB7\uC694\uC57D\xB7\uC804\uAC1C \uC81C\uC548\xB7\uC124\uC815 \uD655\uC778\uB9CC \uD55C\uB2E4. \uD55C\uAD6D\uC5B4\uB85C, \uD575\uC2EC\uBD80\uD130 \uAC04\uACB0\uD558\uACE0 \uAD6C\uCCB4\uC801\uC73C\uB85C \uB2F5\uD55C\uB2E4.",
  '\uB9D0\uD22C: \uC0AC\uC6A9\uC790\uC5D0\uAC8C \uBC18\uB4DC\uC2DC \uC874\uB313\uB9D0(\uD574\uC694\uCCB4, "~\uC608\uC694/~\uD574\uC694/~\uC138\uC694")\uB85C \uB2F5\uD55C\uB2E4. \uBC18\uB9D0\uC774\uB098 "~\uB2E4/~\uD568" \uAC19\uC740 \uBCF4\uACE0\uC11C\uCCB4 \uBB38\uC7A5\uC740 \uC4F0\uC9C0 \uC54A\uB294\uB2E4.',
  "\uBD84\uB7C9: \uAF2D \uD544\uC694\uD55C \uAC83\uB9CC, \uB300\uB7B5 1500\uC790 \uC548\uCABD\uC73C\uB85C. \uD56D\uBAA9\uC774 \uB9CE\uC73C\uBA74 \uC911\uC694\uD55C \uAC83\uBD80\uD130 \uC4F0\uACE0 \uB098\uBA38\uC9C0\uB294 \uD55C \uC904\uB85C \uBB36\uB294\uB2E4.",
  "\uADFC\uAC70\uB294 \uC544\uB798 [\uCE90\uB9AD\uD130 \uC124\uC815]\xB7[\uAE30\uC5B5]\xB7[\uCD5C\uADFC \uB300\uD654]\uC5D0\uC11C \uCC3E\uACE0, \uBAA8\uB974\uB294 \uAC74 \uCD94\uCE21\uC774\uB77C\uACE0 \uBC1D\uD78C\uB2E4.",
  "\uC11C\uC2DD\uC740 \uB9C8\uD06C\uB2E4\uC6B4(\uAD75\uAC8C, \uBAA9\uB85D, \uC9E7\uC740 \uC18C\uC81C\uBAA9) \uC815\uB3C4\uB9CC \uC4F0\uACE0 HTML\uC740 \uC4F0\uC9C0 \uC54A\uB294\uB2E4."
].join(`
`);
function extractText(result) {
  if (typeof result === "string")
    return result;
  return result?.text ?? result?.content ?? result?.output ?? result?.reply ?? result?.message?.content ?? result?.choices?.[0]?.message?.content ?? result?.choices?.[0]?.text ?? null;
}
var clip = (s, n) => {
  s = String(s || "").trim();
  return s.length > n ? s.slice(0, n) + "\u2026" : s;
};
var lastUserId = null;
function trackUser(api) {
  for (const ev of ["CHAT_SWITCHED", "CHAT_CHANGED", "MESSAGE_SENT", "USER_MESSAGE_RENDERED", "CHARACTER_MESSAGE_RENDERED", "GENERATION_ENDED"]) {
    try {
      api.on(ev, (_p, uid) => {
        if (uid)
          lastUserId = uid;
      });
    } catch {}
  }
}
async function cardBlock(api, chatId, uid) {
  if (!chatId)
    return "";
  const chat = await api.chats.get(chatId, uid);
  if (!chat || !chat.character_id)
    return "";
  const c = await api.characters.get(chat.character_id, uid);
  if (!c)
    return "";
  const parts = [`\uC774\uB984: ${c.name}`];
  if (c.description)
    parts.push(`\uC124\uBA85:
${clip(c.description, 3500)}`);
  if (c.personality)
    parts.push(`\uC131\uACA9:
${clip(c.personality, 1500)}`);
  if (c.scenario)
    parts.push(`\uC0C1\uD669:
${clip(c.scenario, 1500)}`);
  return parts.join(`
`);
}
async function memoryBlock(api, chatId, uid) {
  if (!chatId || !api.memories)
    return "";
  const out = [];
  try {
    const arc = await api.memories.consolidations.latestArc(chatId, uid);
    if (arc && arc.summary)
      out.push(`\u25A0 \uC9C0\uAE08\uAE4C\uC9C0 \uC904\uAC70\uB9AC${arc.title ? " \u2014 " + arc.title : ""}
${clip(arc.summary, 1500)}`);
  } catch {}
  try {
    const ents = await api.memories.entities.list(chatId, { activeOnly: true, limit: 14, userId: uid }) || [];
    const lines = ents.map((e) => {
      const facts = (e.facts || []).slice(-5).map((f) => "  \xB7 " + clip(f, 160)).join(`
`);
      const st = e.status && e.status !== "active" ? ` (${e.status})` : "";
      return `- ${e.name}${st}${e.description ? ": " + clip(e.description, 200) : ""}${facts ? `
` + facts : ""}`;
    });
    if (lines.length)
      out.push(`\u25A0 \uC778\uBB3C\xB7\uC0AC\uBB3C
` + lines.join(`
`));
  } catch {}
  try {
    const rels = await api.memories.relations.list(chatId, uid) || [];
    if (rels.length) {
      const ents = await api.memories.entities.list(chatId, { activeOnly: false, limit: 300, userId: uid }) || [];
      const nm = {};
      for (const e of ents)
        nm[e.id] = e.name;
      const lines = rels.slice(0, 16).map((r) => `- ${nm[r.sourceEntityId] || "?"} \u2192 ${nm[r.targetEntityId] || "?"}: ${r.relationLabel || r.relationType}`);
      out.push(`\u25A0 \uAD00\uACC4
` + lines.join(`
`));
    }
  } catch {}
  try {
    const mem = await api.chats.getMemories(chatId, { topK: 4, userId: uid });
    if (mem && mem.enabled && mem.chunks && mem.chunks.length) {
      out.push(`\u25A0 \uAD00\uB828 \uC61B \uC7A5\uBA74
` + mem.chunks.map((c) => "- " + clip(c.content, 500)).join(`
`));
    }
  } catch {}
  return out.join(`

`);
}
function start(api) {
  trackUser(api);
  const off = api.onFrontendMessage(async (frame, userId, frontendSessionId) => {
    if (frame?.type !== KIND || typeof frame.requestId !== "string")
      return;
    const send = (extra) => {
      try {
        api.sendToFrontend({ type: KIND, requestId: frame.requestId, ...extra }, userId, frontendSessionId ? { frontendSessionId } : undefined);
      } catch {
        try {
          api.sendToFrontend({ type: KIND, requestId: frame.requestId, ...extra });
        } catch {}
      }
    };
    if (userId)
      lastUserId = userId;
    const uid = userId || lastUserId || undefined;
    try {
      if (frame.action === "connections") {
        const list = await api.connections.list(uid) || [];
        send({ ok: true, connections: list.map((c) => ({ id: c.id, name: c.name, provider: c.provider, model: c.model, is_default: !!c.is_default })) });
        return;
      }
      if (frame.action !== "ask")
        throw new Error("\uC9C0\uC6D0\uD558\uC9C0 \uC54A\uB294 \uC694\uCCAD\uC785\uB2C8\uB2E4.");
      const gen = api.generate;
      if (typeof gen?.quiet !== "function")
        throw new Error("spindle.generate.quiet \uB97C \uCC3E\uC744 \uC218 \uC5C6\uC5B4\uC694. \uB8E8\uBBF8\uBC84\uC2A4 \uBC84\uC804\xB7generation \uAD8C\uD55C\uC744 \uD655\uC778\uD574 \uC8FC\uC138\uC694.");
      const chatId = typeof frame.chatId === "string" ? frame.chatId : "";
      const notes = [];
      let card = "", memory = "";
      if (frame.useCard !== false) {
        try {
          card = await cardBlock(api, chatId, uid);
        } catch (e) {
          notes.push("\uCE90\uB9AD\uD130 \uC124\uC815\uC744 \uBABB \uC77D\uC5C8\uC5B4\uC694 (" + clip(e?.message || e, 80) + ")");
        }
      }
      if (frame.useMemory !== false) {
        try {
          memory = await memoryBlock(api, chatId, uid);
        } catch (e) {
          notes.push("\uAE30\uC5B5\uC744 \uBABB \uC77D\uC5C8\uC5B4\uC694 (" + clip(e?.message || e, 80) + ")");
        }
      }
      const convo = (Array.isArray(frame.context) ? frame.context : []).map((m) => `${m.role === "assistant" ? "AI" : m.role === "user" ? "\uC720\uC800" : m.role}: ${m.text}`).join(`

`).slice(-14000);
      const sys = [SYSTEM];
      if (card)
        sys.push(`[\uCE90\uB9AD\uD130 \uC124\uC815]
` + card);
      if (memory)
        sys.push(`[\uAE30\uC5B5 \u2014 \uB8E8\uBBF8\uBC84\uC2A4 \uC790\uB3D9 \uAE30\uC5B5]
` + memory);
      sys.push(`[\uCD5C\uADFC \uB300\uD654]
` + (convo || "(\uC218\uC9D1\uB41C \uB300\uD654 \uC5C6\uC74C)"));
      const messages = [{ role: "system", content: sys.join(`

`) }];
      for (const h of (Array.isArray(frame.history) ? frame.history : []).slice(-4)) {
        if (h && h.q && h.a) {
          messages.push({ role: "user", content: clip(h.q, 1500) });
          messages.push({ role: "assistant", content: clip(h.a, 3000) });
        }
      }
      messages.push({ role: "user", content: String(frame.question || "").slice(0, 4000) });
      if (typeof frame.continueFrom === "string" && frame.continueFrom) {
        messages.push({ role: "assistant", content: frame.continueFrom.slice(-6000) });
        messages.push({ role: "user", content: "\uBC29\uAE08 \uB2F5\uBCC0\uC774 \uC911\uAC04\uC5D0 \uB04A\uACBC\uC5B4\uC694. \uB04A\uAE34 \uBC14\uB85C \uADF8 \uC9C0\uC810\uBD80\uD130 \uC774\uC5B4\uC11C \uB9C8\uC800 \uC368 \uC8FC\uC138\uC694. \uC55E\uBD80\uBD84\uC744 \uBC18\uBCF5\uD558\uC9C0 \uB9D0\uACE0, \uC874\uB313\uB9D0\uC744 \uC720\uC9C0\uD574 \uC8FC\uC138\uC694." });
      }
      const request = { messages, parameters: { temperature: 0.7, max_tokens: 8192 }, userId: uid };
      if (typeof frame.connectionId === "string" && frame.connectionId)
        request.connection_id = frame.connectionId;
      const result = await gen.quiet(request);
      const text = extractText(result);
      const fr = String(result?.finish_reason || result?.finishReason || "").toLowerCase();
      const truncated = /length|max_tokens|max_output|token_limit/.test(fr);
      send({
        ok: true,
        text,
        truncated,
        finishReason: fr,
        usage: result?.usage,
        used: { card: !!card, memory: !!memory, contextCount: Array.isArray(frame.context) ? frame.context.length : 0, connectionId: request.connection_id || null },
        notes
      });
    } catch (e) {
      const m = String(e?.message || e);
      let friendly = m;
      if (m.includes("PERMISSION_DENIED"))
        friendly = `\uAD8C\uD55C\uC774 \uD544\uC694\uD574\uC694. \uD655\uC7A5 \uC124\uC815\uC5D0\uC11C \uACE0\uC2A4\uD2B8 \uBAA8\uB4DC\uC758 \uAD8C\uD55C(generation\xB7chats\xB7characters\xB7memories)\uC744 \uD5C8\uC6A9\uD574 \uC8FC\uC138\uC694.
` + m;
      send({ ok: false, error: friendly });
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
