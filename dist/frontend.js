// src/md.js
var esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function inline(s) {
  const codes = [];
  s = s.replace(/`([^`\n]+)`/g, (_, c) => {
    codes.push(c);
    return "\x00" + (codes.length - 1) + "\x00";
  });
  s = esc(s);
  s = s.replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, "<strong><em>$1</em></strong>");
  s = s.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/__(?=\S)([\s\S]*?\S)__/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/g, "$1<em>$2</em>");
  s = s.replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?!\w)/g, "$1<em>$2</em>");
  s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, "<del>$1</del>");
  s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => "<code>" + esc(codes[+i]) + "</code>");
  return s;
}
var isTableSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
var cells = (l) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
function renderMarkdown(src) {
  const lines = String(src || "").replace(/\r\n?/g, `
`).split(`
`);
  const out = [];
  let i = 0;
  let para = [];
  const flush = () => {
    if (para.length) {
      out.push("<p>" + para.map(inline).join("<br>") + "</p>");
      para = [];
    }
  };
  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(/^\s*```/);
    if (fence) {
      flush();
      const buf = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      out.push("<pre><code>" + esc(buf.join(`
`)) + "</code></pre>");
      continue;
    }
    if (!line.trim()) {
      flush();
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush();
      out.push("<hr>");
      i++;
      continue;
    }
    const h = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (h) {
      flush();
      const lv = Math.min(6, h[1].length + 2);
      out.push(`<h${lv}>` + inline(h[2]) + `</h${lv}>`);
      i++;
      continue;
    }
    if (line.includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      flush();
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(cells(lines[i]));
        i++;
      }
      out.push('<div class="gmd-tw"><table><thead><tr>' + head.map((c) => "<th>" + inline(c) + "</th>").join("") + "</tr></thead><tbody>" + rows.map((r) => "<tr>" + head.map((_, k) => "<td>" + inline(r[k] || "") + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>");
      continue;
    }
    if (/^\s*>(\s|$)/.test(line)) {
      flush();
      const buf = [];
      while (i < lines.length && /^\s*>(\s|$)/.test(lines[i])) {
        buf.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      out.push("<blockquote>" + renderMarkdown(buf.join(`
`)) + "</blockquote>");
      continue;
    }
    const li = line.match(/^(\s*)([-*+•]|\d+[.)])\s+(.*)$/);
    if (li) {
      flush();
      const ordered = /\d/.test(li[2]);
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)([-*+•]|\d+[.)])\s+(.*)$/);
        if (m && (/\d/.test(m[2]) === ordered || m[1].length > 1)) {
          const sub = m[1].length >= 2;
          items.push({ sub, text: m[3] });
          i++;
        } else if (lines[i].trim() && /^\s{2,}\S/.test(lines[i]) && items.length) {
          items[items.length - 1].text += `
` + lines[i].trim();
          i++;
        } else
          break;
      }
      const tag = ordered ? "ol" : "ul";
      let html = `<${tag}>`;
      let inSub = false;
      for (const it of items) {
        if (it.sub && !inSub) {
          html = html.replace(/<\/li>$/, "");
          html += "<ul>";
          inSub = true;
        } else if (!it.sub && inSub) {
          html += "</ul></li>";
          inSub = false;
        }
        html += "<li>" + it.text.split(`
`).map(inline).join("<br>") + "</li>";
      }
      if (inSub)
        html += "</ul></li>";
      html += `</${tag}>`;
      out.push(html);
      continue;
    }
    para.push(line);
    i++;
  }
  flush();
  return out.join("");
}
var MD_CSS = `
.gmd{white-space:normal;line-height:1.7;word-break:keep-all;overflow-wrap:anywhere}
.gmd p{margin:0 0 .7em}.gmd p:last-child{margin-bottom:0}
.gmd strong{font-weight:800;color:var(--lumiverse-text,#fff)}
.gmd em{font-style:italic}
.gmd h3,.gmd h4,.gmd h5,.gmd h6,.gmd h7,.gmd h8{margin:.9em 0 .4em;font-size:15px;font-weight:800;line-height:1.4}
.gmd h3:first-child,.gmd h4:first-child{margin-top:0}
.gmd ul,.gmd ol{margin:.2em 0 .7em;padding-left:1.35em}
.gmd li{margin:.2em 0}
.gmd li::marker{color:var(--lumiverse-primary,#c9a7ff)}
.gmd blockquote{margin:.4em 0 .7em;padding:.45em .8em;border-left:3px solid var(--lumiverse-primary,#c9a7ff);background:var(--lumiverse-fill,#8881);border-radius:0 8px 8px 0;color:var(--lumiverse-text-muted,#bbb)}
.gmd code{font:12.5px ui-monospace,Menlo,Consolas,monospace;background:var(--lumiverse-fill,#8882);padding:1px 5px;border-radius:5px}
.gmd pre{margin:.4em 0 .8em;padding:10px;border-radius:9px;background:var(--lumiverse-fill,#8882);overflow:auto}
.gmd pre code{background:none;padding:0;white-space:pre}
.gmd hr{border:0;border-top:1px solid var(--lumiverse-border,#444);margin:.9em 0}
.gmd a{color:var(--lumiverse-primary,#c9a7ff)}
.gmd .gmd-tw{overflow-x:auto;margin:.4em 0 .8em}
.gmd table{border-collapse:collapse;font-size:13px;min-width:100%}
.gmd th,.gmd td{border:1px solid var(--lumiverse-border,#444);padding:6px 8px;text-align:left;vertical-align:top}
.gmd th{background:var(--lumiverse-fill,#8882);font-weight:800}
`;

// src/ghost-ui.js
var GHOST_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 21V9a7 7 0 0 1 14 0v12l-2.5-1.8L14 21l-2-1.8L10 21l-2.5-1.8L5 21z"/><circle cx="9.5" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="14.5" cy="10" r="1" fill="currentColor" stroke="none"/></svg>';
function backendLink(ctx, timeout = 60000) {
  const prefix = ctx.uuid?.v4?.() || ctx.uuid?.v7?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const pending = new Map;
  let seq = 0, stopped = false;
  const off = ctx.onBackendMessage((frame) => {
    if (frame?.type !== "ghost")
      return;
    const p = pending.get(frame.requestId);
    if (!p)
      return;
    pending.delete(frame.requestId);
    clearTimeout(p.timer);
    p.resolve(frame);
  });
  return {
    call(action, payload) {
      return new Promise((resolve, reject) => {
        if (stopped) {
          reject(new Error("Extension stopped"));
          return;
        }
        const requestId = `${prefix}:${++seq}`;
        const timer = setTimeout(() => {
          pending.delete(requestId);
          reject(new Error("고스트 응답 시간 초과 (" + Math.round(timeout / 1000) + "초)"));
        }, timeout);
        pending.set(requestId, { resolve, reject, timer });
        try {
          ctx.sendToBackend({ type: "ghost", requestId, action, ...payload });
        } catch (e) {
          clearTimeout(timer);
          pending.delete(requestId);
          reject(e);
        }
      });
    },
    dispose() {
      stopped = true;
      off?.();
      for (const p of pending.values()) {
        clearTimeout(p.timer);
        p.reject(new Error("stopped"));
      }
      pending.clear();
    }
  };
}
function pickText(m) {
  for (const k of ["mes", "content", "text", "message", "body", "swipe"]) {
    const v = m?.[k];
    if (typeof v === "string" && v.trim())
      return v;
  }
  if (Array.isArray(m?.content))
    return m.content.map((c) => typeof c === "string" ? c : c?.text || "").join(" ").trim();
  return "";
}
function mountGhost(ctx, win = window) {
  const doc = win.document;
  const link = backendLink(ctx, 150000);
  let stopped = false, busy = false;
  const LS = win.localStorage;
  const lsGet = (k, d) => {
    try {
      const v = LS.getItem(k);
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  };
  const lsSet = (k, v) => {
    try {
      LS.setItem(k, JSON.stringify(v));
    } catch {}
  };
  const settings = Object.assign({ connectionId: "", useCard: true, useMemory: true }, lsGet("ghost-settings", {}));
  const style = doc.createElement("style");
  style.textContent = `
.ghost-panel{position:fixed;right:12px;bottom:88px;z-index:2147483000;width:min(460px,94vw);height:min(640px,74vh);display:flex;flex-direction:column;
  background:var(--lumiverse-bg-elevated,var(--lumiverse-bg,#17181d));color:var(--lumiverse-text,#eee);
  border:1px solid var(--lumiverse-border,#333);border-radius:18px;box-shadow:var(--lumiverse-shadow-xl,0 16px 44px #000a);
  font:14.5px/1.6 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;overflow:hidden}
.ghost-panel[hidden]{display:none}
@media (max-width:600px){.ghost-panel{left:3vw;right:3vw;width:auto;bottom:80px;height:70vh}}
.ghost-head{display:flex;align-items:center;gap:4px;padding:10px 8px 10px 14px;border-bottom:1px solid var(--lumiverse-border,#333);font-weight:800}
.ghost-head .gh-title{display:flex;align-items:center;gap:7px;margin-right:auto;min-width:0}
.ghost-head .gh-dot{color:var(--lumiverse-primary,#c9a7ff);display:grid}
.ghost-head .gh-model{font-size:11.5px;font-weight:600;color:var(--lumiverse-text-muted,#9aa3ae);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px}
.ghost-x{display:grid;place-items:center;width:32px;height:32px;border:0;border-radius:9px;background:transparent;color:var(--lumiverse-text-muted,#aaa);cursor:pointer;font-size:16px}
.ghost-x:hover,.ghost-x.on{background:var(--lumiverse-fill-hover,#8882);color:var(--lumiverse-text,#fff)}
.ghost-set{border-bottom:1px solid var(--lumiverse-border,#333);padding:12px 14px;display:flex;flex-direction:column;gap:10px;font-size:13px;background:var(--lumiverse-fill,#8881)}
.ghost-set[hidden]{display:none}
.ghost-set label.r{display:flex;align-items:center;gap:8px;cursor:pointer}
.ghost-set select{width:100%;padding:8px;border-radius:9px;background:var(--lumiverse-bg,#1a1b20);color:inherit;border:1px solid var(--lumiverse-border,#444);font:inherit;font-size:13px}
.ghost-set .hint{font-size:11.5px;color:var(--lumiverse-text-muted,#9aa3ae);line-height:1.5}
.ghost-body{flex:1;min-height:80px;padding:14px;overflow:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:12px}
.ghost-placeholder{color:var(--lumiverse-text-muted,#9aa3ae);line-height:1.6;white-space:pre-line}
.ghost-q{align-self:flex-end;max-width:86%;background:var(--lumiverse-primary-soft,var(--lumiverse-fill,#2a2440));border:1px solid var(--lumiverse-border,#3a3550);padding:8px 12px;border-radius:14px 14px 4px 14px;white-space:pre-wrap;overflow-wrap:anywhere}
.ghost-a{align-self:stretch;padding:2px 2px}
.ghost-a .meta{display:flex;gap:4px;align-items:center;margin-top:6px;font-size:11px;color:var(--lumiverse-text-muted,#9aa3ae)}
.ghost-a .meta button{border:0;background:transparent;color:inherit;cursor:pointer;font-size:12px;padding:3px 6px;border-radius:6px}
.ghost-a .meta button:hover{background:var(--lumiverse-fill-hover,#8882)}
.ghost-a .meta span{margin-left:auto}
.ghost-a .meta button.more{color:var(--lumiverse-primary,#c9a7ff);font-weight:800;border:1px solid var(--lumiverse-primary,#c9a7ff)}
.ghost-cutnote{font-size:12px;color:var(--lumiverse-text-muted,#9aa3ae);margin-top:4px}
.ghost-err{color:var(--lumiverse-danger,#ff6b9d);white-space:pre-wrap}
.ghost-wait{color:var(--lumiverse-text-muted,#9aa3ae);display:flex;gap:6px;align-items:center}
.ghost-wait i{width:6px;height:6px;border-radius:50%;background:currentColor;animation:ghb 1s infinite}
.ghost-wait i:nth-child(2){animation-delay:.15s}.ghost-wait i:nth-child(3){animation-delay:.3s}
@keyframes ghb{0%,80%,100%{opacity:.25}40%{opacity:1}}
.ghost-chips{display:flex;gap:6px;overflow-x:auto;padding:8px 12px 0;scrollbar-width:none}
.ghost-chips::-webkit-scrollbar{display:none}
.ghost-chips button{flex:none;border:1px solid var(--lumiverse-border,#444);background:transparent;color:var(--lumiverse-text,#eee);border-radius:999px;padding:6px 11px;font:inherit;font-size:12.5px;cursor:pointer;white-space:nowrap}
.ghost-chips button:hover{border-color:var(--lumiverse-primary,#c9a7ff)}
.ghost-foot{padding:8px 12px 12px;display:flex;gap:8px;align-items:flex-end}
.ghost-foot textarea{flex:1;resize:none;overflow-y:auto;scrollbar-width:none;outline:none;min-height:40px;max-height:140px;padding:9px 12px;border-radius:12px;
  color:inherit;background:var(--lumiverse-fill,#202127);border:1px solid var(--lumiverse-border,#444);font:inherit;font-size:14px}
.ghost-send{flex:none;height:40px;padding:0 15px;border-radius:12px;border:0;
  background:var(--lumiverse-primary,#c9a7ff);color:var(--lumiverse-primary-contrast,#fff);font-weight:800;cursor:pointer}
.ghost-send:disabled{opacity:.5;cursor:default}
${MD_CSS}
.ghost-launcher{position:fixed;top:72px;right:12px;z-index:2147482999;width:40px;height:40px;border-radius:50%;
  display:grid;place-items:center;cursor:pointer;color:var(--lumiverse-primary,#c9a7ff);touch-action:none;
  background:var(--lumiverse-bg-elevated,var(--lumiverse-bg,#1c1d22));border:1px solid var(--lumiverse-border,#3a3550);
  box-shadow:0 8px 24px #0007;opacity:.92;transition:opacity .15s}
.ghost-launcher:hover{background:var(--lumiverse-fill-hover,#2a2440);opacity:1}
.ghost-launcher.ghost-dragging{opacity:1;box-shadow:0 10px 30px #000a;cursor:grabbing}
.ghost-launcher svg{width:22px;height:22px;pointer-events:none}
`;
  doc.head.append(style);
  const QUICK = [
    ["\uD83D\uDCDD 요약", "지금까지 이야기를 핵심만 요약해 줘. 현재 장소·상황, 두 사람 관계, 남아 있는 떡밥 순으로."],
    ["\uD83D\uDCA1 다음 전개", "지금 흐름에서 자연스럽게 이어질 다음 전개를 3가지 제안해 줘. 각각 분위기와 내가 칠 수 있는 행동 한 줄씩."],
    ["\uD83D\uDC98 공략", "이 캐릭터의 성격과 지금 감정 상태를 보면 어떻게 다가가는 게 좋을까? 해도 되는 것 / 하면 역효과인 것을 나눠서."],
    ["\uD83D\uDCAD 속마음", "방금 장면에서 캐릭터가 겉으로 안 드러낸 속마음을 추측해 줘."],
    ["\uD83E\uDDD0 캐붕 체크", "최근 AI 답변들이 캐릭터 설정과 어긋나거나, 앞 내용과 모순되거나, 내(유저) 행동을 멋대로 쓴 부분이 있는지 점검해 줘."],
    ["\uD83D\uDCCA 관계 현황", "지금 두 사람의 관계를 호감·신뢰·긴장도 같은 기준으로 정리하고, 근거가 된 장면을 짚어 줘."]
  ];
  const panel = doc.createElement("div");
  panel.className = "ghost-panel";
  panel.hidden = true;
  panel.innerHTML = `
    <div class="ghost-head">
      <span class="gh-title"><span class="gh-dot">${GHOST_SVG}</span>고스트<span class="gh-model" data-g="model"></span></span>
      <button class="ghost-x" title="설정" data-g="gear">⚙</button>
      <button class="ghost-x" title="기록 지우기" data-g="clear">\uD83D\uDDD1</button>
      <button class="ghost-x" title="닫기" data-g="close">✕</button>
    </div>
    <div class="ghost-set" data-g="set" hidden>
      <div><div style="font-weight:700;margin-bottom:5px">고스트 모델</div>
        <select data-g="conn"><option value="">채팅과 같은 모델 (기본)</option></select>
        <div class="hint" style="margin-top:5px">싼 모델로 쓰고 싶으면 루미버스 연결 설정에서 Flash 같은 모델로 연결을 하나 더 만들어 두고 여기서 고르세요.</div></div>
      <label class="r"><input type="checkbox" data-g="card"> 캐릭터 설정(카드) 같이 보기</label>
      <label class="r"><input type="checkbox" data-g="mem"> 자동 기억(인물·관계·줄거리·옛 장면) 같이 보기</label>
    </div>
    <div class="ghost-body" data-g="body"></div>
    <div class="ghost-chips" data-g="chips"></div>
    <div class="ghost-foot">
      <textarea data-g="input" rows="1" placeholder="고스트에게 질문…"></textarea>
      <button class="ghost-send" data-g="send">전송</button>
    </div>`;
  doc.body.append(panel);
  const el = (k) => panel.querySelector(`[data-g="${k}"]`);
  const chatIdNow = () => {
    const m = (win.location.pathname || "").match(/\/chat\/([^/?#]+)/);
    return m ? decodeURIComponent(m[1]) : "";
  };
  const histKey = () => "ghost-hist:" + (chatIdNow() || "none");
  let history = [];
  let shownFor = null;
  const loadHistory = () => {
    history = lsGet(histKey(), []);
    if (!Array.isArray(history))
      history = [];
    shownFor = chatIdNow();
  };
  const saveHistory = () => lsSet(histKey(), history.slice(-30));
  function bubbleQ(q) {
    const d = doc.createElement("div");
    d.className = "ghost-q";
    d.textContent = q;
    return d;
  }
  function bubbleA(item) {
    const d = doc.createElement("div");
    d.className = "ghost-a";
    if (item.err) {
      const e = doc.createElement("div");
      e.className = "ghost-err";
      e.textContent = "오류: " + item.err;
      d.append(e);
      return d;
    }
    const md = doc.createElement("div");
    md.className = "gmd";
    md.innerHTML = renderMarkdown(item.a);
    d.append(md);
    const meta = doc.createElement("div");
    meta.className = "meta";
    if (item.cut) {
      const more = doc.createElement("button");
      more.className = "more";
      more.textContent = "▶ 이어서 보기";
      more.addEventListener("click", () => continueItem(item, d, more));
      meta.append(more);
    }
    const cp = doc.createElement("button");
    cp.textContent = "\uD83D\uDCCB 복사";
    cp.addEventListener("click", () => {
      try {
        win.navigator.clipboard.writeText(item.a);
        cp.textContent = "✅ 복사됨";
        setTimeout(() => {
          cp.textContent = "\uD83D\uDCCB 복사";
        }, 1200);
      } catch {}
    });
    meta.append(cp);
    const info = doc.createElement("span");
    info.textContent = [item.card ? "카드" : "", item.memory ? "기억" : "", item.n ? "대화 " + item.n + "개" : ""].filter(Boolean).join(" · ");
    meta.append(info);
    d.append(meta);
    return d;
  }
  function renderThread() {
    const body = el("body");
    body.innerHTML = "";
    if (!history.length) {
      const p = doc.createElement("div");
      p.className = "ghost-placeholder";
      p.textContent = `현재 대화를 보고 답하는 고스트예요. 채팅에는 안 올라가요.
아래 버튼을 누르거나 자유롭게 물어보세요.
(예: 얘 지금 왜 화났어? / 다음에 뭐 하면 좋을까?)`;
      body.append(p);
    }
    for (const it of history) {
      body.append(bubbleQ(it.q));
      body.append(bubbleA(it));
    }
    body.scrollTop = body.scrollHeight;
  }
  function collectContext() {
    let rows = [];
    try {
      rows = ctx.messages?.getRecent?.(30) || [];
    } catch {
      rows = [];
    }
    return rows.filter((m) => m && m.is_system !== true).map((m) => ({ role: m.is_user === false ? "assistant" : m.is_user === true ? "user" : "unknown", text: pickText(m) })).filter((m) => m.text);
  }
  async function ask(qText) {
    if (busy || stopped)
      return;
    if (shownFor !== chatIdNow()) {
      loadHistory();
      renderThread();
    }
    const question = (qText ?? el("input").value).trim();
    if (!question) {
      el("input").focus();
      return;
    }
    busy = true;
    el("send").disabled = true;
    const context = collectContext();
    const body = el("body");
    body.querySelector(".ghost-placeholder")?.remove();
    body.append(bubbleQ(question));
    const wait = doc.createElement("div");
    wait.className = "ghost-wait";
    wait.innerHTML = "<i></i><i></i><i></i> 고스트가 보는 중…";
    body.append(wait);
    body.scrollTop = body.scrollHeight;
    if (qText == null)
      el("input").value = "";
    el("input").style.height = "auto";
    let item;
    try {
      const reply = await link.call("ask", {
        question,
        context,
        chatId: chatIdNow(),
        connectionId: settings.connectionId,
        useCard: settings.useCard,
        useMemory: settings.useMemory,
        history: history.filter((h) => !h.err).slice(-4).map((h) => ({ q: h.q, a: h.a }))
      });
      if (reply.ok) {
        const answer = reply.text && reply.text.trim() ? reply.text.trim() : "(모델이 빈 응답을 돌려줬어요)";
        item = { q: question, a: answer, card: reply.used?.card, memory: reply.used?.memory, n: reply.used?.contextCount, t: Date.now(), cut: !!reply.truncated };
        if (reply.notes && reply.notes.length)
          item.a += `

> ` + reply.notes.join(" / ");
      } else
        item = { q: question, err: reply.error || "알 수 없는 오류", t: Date.now() };
    } catch (e) {
      item = { q: question, err: e.message, t: Date.now() };
    }
    wait.remove();
    if (item.err) {
      if (!el("input").value)
        el("input").value = question;
    } else {
      history.push(item);
      saveHistory();
    }
    body.append(bubbleA(item));
    body.scrollTop = body.scrollHeight;
    busy = false;
    if (!stopped)
      el("send").disabled = false;
  }
  async function continueItem(item, node, btn) {
    if (busy || stopped)
      return;
    busy = true;
    el("send").disabled = true;
    btn.disabled = true;
    btn.textContent = "이어 쓰는 중…";
    try {
      const idx = history.indexOf(item);
      const reply = await link.call("ask", {
        question: item.q,
        context: collectContext(),
        chatId: chatIdNow(),
        continueFrom: item.a,
        connectionId: settings.connectionId,
        useCard: settings.useCard,
        useMemory: settings.useMemory,
        history: history.slice(0, idx < 0 ? history.length : idx).filter((h) => !h.err).slice(-3).map((h) => ({ q: h.q, a: h.a }))
      });
      if (reply.ok && reply.text && reply.text.trim()) {
        const add = reply.text.trim();
        const joiner = /[\s]$/.test(item.a) || /^[\s]/.test(add) ? "" : /[.!?。…)\]]$/.test(item.a) ? `

` : "";
        item.a = item.a + joiner + add;
        item.conts = (item.conts || 0) + 1;
        item.cut = !!reply.truncated && item.conts < 3;
        saveHistory();
        node.replaceWith(bubbleA(item));
      } else {
        btn.disabled = false;
        btn.textContent = "▶ 이어서 보기";
        const n = doc.createElement("div");
        n.className = "ghost-cutnote";
        n.textContent = "이어 쓰기 실패: " + (reply.error || "빈 응답");
        node.append(n);
      }
    } catch (e) {
      btn.disabled = false;
      btn.textContent = "▶ 이어서 보기";
    }
    busy = false;
    if (!stopped)
      el("send").disabled = false;
  }
  for (const [label, prompt] of QUICK) {
    const b = doc.createElement("button");
    b.textContent = label;
    b.title = prompt;
    b.addEventListener("click", () => ask(prompt));
    el("chips").append(b);
  }
  const connSel = el("conn");
  let connections = [];
  function updateModelLabel() {
    const c = connections.find((x) => x.id === settings.connectionId);
    el("model").textContent = c ? "· " + (c.name || c.model) : "";
  }
  async function loadConnections() {
    try {
      const r = await link.call("connections", {});
      if (!r.ok)
        return;
      connections = r.connections || [];
      connSel.length = 1;
      for (const c of connections) {
        const o = doc.createElement("option");
        o.value = c.id;
        o.textContent = (c.name || c.model || c.id) + (c.model && c.name && !c.name.includes(c.model) ? " — " + c.model : "");
        connSel.append(o);
      }
      if (settings.connectionId && !connections.some((c) => c.id === settings.connectionId))
        settings.connectionId = "";
      connSel.value = settings.connectionId;
      updateModelLabel();
    } catch {}
  }
  el("card").checked = !!settings.useCard;
  el("mem").checked = !!settings.useMemory;
  connSel.addEventListener("change", () => {
    settings.connectionId = connSel.value;
    lsSet("ghost-settings", settings);
    updateModelLabel();
  });
  el("card").addEventListener("change", () => {
    settings.useCard = el("card").checked;
    lsSet("ghost-settings", settings);
  });
  el("mem").addEventListener("change", () => {
    settings.useMemory = el("mem").checked;
    lsSet("ghost-settings", settings);
  });
  el("gear").addEventListener("click", () => {
    const s = el("set");
    s.hidden = !s.hidden;
    el("gear").classList.toggle("on", !s.hidden);
    if (!s.hidden)
      loadConnections();
  });
  let clearArm = 0;
  el("clear").addEventListener("click", () => {
    if (!history.length)
      return;
    if (Date.now() - clearArm > 2500) {
      clearArm = Date.now();
      el("clear").textContent = "❗";
      setTimeout(() => {
        el("clear").textContent = "\uD83D\uDDD1";
      }, 2500);
      return;
    }
    history = [];
    saveHistory();
    renderThread();
    el("clear").textContent = "\uD83D\uDDD1";
    clearArm = 0;
  });
  el("send").addEventListener("click", () => ask());
  el("input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      ask();
    }
  });
  el("input").addEventListener("input", () => {
    const t = el("input");
    t.style.height = "auto";
    t.style.height = Math.min(140, t.scrollHeight) + "px";
  });
  el("close").addEventListener("click", () => {
    panel.hidden = true;
  });
  function toggle() {
    if (stopped)
      return;
    panel.hidden = !panel.hidden;
    if (!panel.hidden) {
      if (shownFor !== chatIdNow())
        loadHistory();
      renderThread();
      if (!connections.length && settings.connectionId)
        loadConnections();
      el("input").focus();
    }
  }
  const handles = [], offs = [];
  const launcher = doc.createElement("button");
  launcher.className = "ghost-launcher";
  launcher.innerHTML = GHOST_SVG;
  launcher.title = "고스트 (드래그로 이동)";
  launcher.setAttribute("aria-label", "고스트 열기");
  doc.body.append(launcher);
  const view = doc.defaultView || window;
  const POS_KEY = "ghost-launcher-pos";
  const place = (left, top) => {
    const size = launcher.offsetWidth || 40, margin = 4;
    const maxL = Math.max(margin, view.innerWidth - size - margin);
    const maxT = Math.max(margin, view.innerHeight - size - margin);
    launcher.style.left = Math.min(Math.max(margin, left), maxL) + "px";
    launcher.style.top = Math.min(Math.max(margin, top), maxT) + "px";
    launcher.style.right = "auto";
    launcher.style.bottom = "auto";
  };
  try {
    const saved = JSON.parse(view.localStorage.getItem(POS_KEY) || "null");
    if (saved && typeof saved.left === "number" && typeof saved.top === "number")
      place(saved.left, saved.top);
  } catch {}
  let drag = null;
  launcher.addEventListener("pointerdown", (e) => {
    const r = launcher.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, startX: e.clientX, startY: e.clientY, moved: false };
    try {
      launcher.setPointerCapture(e.pointerId);
    } catch {}
  });
  launcher.addEventListener("pointermove", (e) => {
    if (!drag)
      return;
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6)
      return;
    drag.moved = true;
    launcher.classList.add("ghost-dragging");
    place(e.clientX - drag.dx, e.clientY - drag.dy);
  });
  const endDrag = (e) => {
    if (!drag)
      return;
    const wasDrag = drag.moved;
    drag = null;
    launcher.classList.remove("ghost-dragging");
    try {
      launcher.releasePointerCapture(e.pointerId);
    } catch {}
    if (wasDrag) {
      const r = launcher.getBoundingClientRect();
      try {
        view.localStorage.setItem(POS_KEY, JSON.stringify({ left: r.left, top: r.top }));
      } catch {}
    } else {
      toggle();
    }
  };
  launcher.addEventListener("pointerup", endDrag);
  launcher.addEventListener("pointercancel", () => {
    drag = null;
    launcher.classList.remove("ghost-dragging");
  });
  try {
    if (typeof ctx.ui?.registerInputBarAction === "function") {
      const action = ctx.ui.registerInputBarAction({ id: "ghost-open", label: "고스트", iconSvg: GHOST_SVG });
      handles.push(action);
      if (typeof action.onClick === "function")
        offs.push(action.onClick(toggle));
    }
  } catch {}
  return function cleanup() {
    if (stopped)
      return;
    stopped = true;
    for (const o of offs) {
      try {
        o?.();
      } catch {}
    }
    for (const h of handles.reverse()) {
      try {
        h?.destroy?.();
      } catch {}
    }
    link.dispose();
    panel.remove();
    style.remove();
    launcher?.remove();
  };
}

// src/frontend.js
function setup(ctx) {
  return mountGhost(ctx);
}
export {
  setup
};
