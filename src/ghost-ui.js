// Ghost Mode — frontend. Input-bar button opens a floating ghost panel.
// POC goal: confirm spindle.generate.quiet works and learn its request/response shape.

const GHOST_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 21V9a7 7 0 0 1 14 0v12l-2.5-1.8L14 21l-2-1.8L10 21l-2.5-1.8L5 21z"/><circle cx="9.5" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="14.5" cy="10" r="1" fill="currentColor" stroke="none"/></svg>';

// Round-trip helper to the backend over sendToBackend / onBackendMessage.
function backendLink(ctx, timeout = 60000) {
  // Spindle blocks direct crypto.randomUUID in frontend bundles; use ctx.uuid for HTTP/LAN compatibility.
  const prefix = (ctx.uuid?.v4?.() || ctx.uuid?.v7?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
  const pending = new Map();
  let seq = 0, stopped = false;
  const off = ctx.onBackendMessage(frame => {
    if (frame?.type !== 'ghost') return;
    const p = pending.get(frame.requestId);
    if (!p) return;
    pending.delete(frame.requestId); clearTimeout(p.timer); p.resolve(frame);
  });
  return {
    call(action, payload) {
      return new Promise((resolve, reject) => {
        if (stopped) { reject(new Error('Extension stopped')); return; }
        const requestId = `${prefix}:${++seq}`;
        const timer = setTimeout(() => { pending.delete(requestId); reject(new Error('고스트 응답 시간 초과 (60초)')); }, timeout);
        pending.set(requestId, { resolve, reject, timer });
        try { ctx.sendToBackend({ type: 'ghost', requestId, action, ...payload }); }
        catch (e) { clearTimeout(timer); pending.delete(requestId); reject(e); }
      });
    },
    dispose() { stopped = true; off?.(); for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error('stopped')); } pending.clear(); },
  };
}

// Best-effort text extraction from a host store message (field name unknown yet).
function pickText(m) {
  for (const k of ['mes', 'content', 'text', 'message', 'body', 'swipe']) {
    const v = m?.[k];
    if (typeof v === 'string' && v.trim()) return v;
  }
  if (Array.isArray(m?.content)) return m.content.map(c => (typeof c === 'string' ? c : c?.text || '')).join(' ').trim();
  return '';
}

export function mountGhost(ctx, win = window) {
  const doc = win.document;
  const link = backendLink(ctx);
  let stopped = false, busy = false;

  const style = doc.createElement('style');
  style.textContent = `
.ghost-panel{position:fixed;right:16px;bottom:88px;z-index:2147483000;width:min(420px,92vw);max-height:62vh;display:flex;flex-direction:column;
  background:var(--lumiverse-bg-elevated,var(--lumiverse-bg,#17181d));color:var(--lumiverse-text,#eee);
  border:1px solid var(--lumiverse-border,#333);border-radius:16px;box-shadow:var(--lumiverse-shadow-xl,0 16px 44px #000a);
  font:14px/1.5 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;overflow:hidden}
.ghost-panel[hidden]{display:none}
.ghost-head{display:flex;align-items:center;gap:8px;padding:11px 12px 11px 14px;border-bottom:1px solid var(--lumiverse-border,#333);font-weight:700}
.ghost-head .gh-title{display:flex;align-items:center;gap:7px;margin-right:auto}
.ghost-head .gh-dot{color:var(--lumiverse-primary,#c9a7ff)}
.ghost-x{display:grid;place-items:center;width:28px;height:28px;border:0;border-radius:8px;background:transparent;color:var(--lumiverse-text-muted,#aaa);cursor:pointer;font-size:18px}
.ghost-x:hover{background:var(--lumiverse-fill-hover,#8882);color:var(--lumiverse-text,#fff)}
.ghost-body{flex:1;min-height:80px;padding:12px 14px;overflow:auto;overscroll-behavior:contain;white-space:pre-wrap;overflow-wrap:anywhere}
.ghost-placeholder{color:var(--lumiverse-text-muted,#9aa3ae)}
.ghost-answer{color:var(--lumiverse-text,#eee)}
.ghost-err{color:var(--lumiverse-danger,#ff6b9d)}
.ghost-foot{border-top:1px solid var(--lumiverse-border,#333);padding:10px 12px;display:flex;gap:8px;align-items:flex-end}
.ghost-foot textarea{flex:1;resize:none;min-height:38px;max-height:120px;padding:9px 10px;border-radius:10px;
  color:inherit;background:var(--lumiverse-fill,#202127);border:1px solid var(--lumiverse-border,#444);font:inherit}
.ghost-send{flex:none;height:38px;padding:0 14px;border-radius:10px;border:1px solid var(--lumiverse-primary,#c9a7ff);
  background:var(--lumiverse-primary-soft,var(--lumiverse-fill,#2a2440));color:var(--lumiverse-primary,#c9a7ff);font-weight:700;cursor:pointer}
.ghost-send:disabled{opacity:.5;cursor:default}
.ghost-debug{margin:10px 14px 2px;border-top:1px dashed var(--lumiverse-border,#333)}
.ghost-debug summary{cursor:pointer;color:var(--lumiverse-text-muted,#9aa3ae);font-size:12px;padding:8px 0}
.ghost-debug pre{margin:0 0 8px;padding:9px 10px;background:var(--lumiverse-fill,#202127);border-radius:8px;
  font:11.5px/1.45 ui-monospace,Menlo,Consolas,monospace;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px}
.ghost-launcher{position:fixed;top:72px;right:12px;z-index:2147482999;width:40px;height:40px;border-radius:50%;
  display:grid;place-items:center;cursor:pointer;color:var(--lumiverse-primary,#c9a7ff);touch-action:none;
  background:var(--lumiverse-bg-elevated,var(--lumiverse-bg,#1c1d22));border:1px solid var(--lumiverse-border,#3a3550);
  box-shadow:0 8px 24px #0007;opacity:.92;transition:opacity .15s}
.ghost-launcher:hover{background:var(--lumiverse-fill-hover,#2a2440);opacity:1}
.ghost-launcher.ghost-dragging{opacity:1;box-shadow:0 10px 30px #000a;cursor:grabbing}
.ghost-launcher svg{width:22px;height:22px;pointer-events:none}
`;
  doc.head.append(style);

  const panel = doc.createElement('div');
  panel.className = 'ghost-panel';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="ghost-head">
      <span class="gh-title"><span class="gh-dot">${GHOST_SVG}</span>고스트</span>
      <button class="ghost-x" title="닫기" data-g="close">×</button>
    </div>
    <div class="ghost-body" data-g="body"><span class="ghost-placeholder">현재 대화를 보고 답하는 고스트예요. 아래에 물어보세요. (예: 얘 어떻게 공략해? / 지금 상황 요약해줘)</span></div>
    <details class="ghost-debug"><summary>디버그: generate 응답 구조</summary><pre data-g="debug">아직 호출 전</pre></details>
    <div class="ghost-foot">
      <textarea data-g="input" rows="1" placeholder="고스트에게 질문… (Enter 전송, Shift+Enter 줄바꿈)"></textarea>
      <button class="ghost-send" data-g="send">전송</button>
    </div>`;
  doc.body.append(panel);
  const el = k => panel.querySelector(`[data-g="${k}"]`);

  function collectContext() {
    let rows = [];
    try { rows = ctx.messages?.getRecent?.(20) || []; } catch { rows = []; }
    return rows
      .filter(m => m && m.is_system !== true)
      .map(m => ({ role: m.is_user === false ? 'assistant' : (m.is_user === true ? 'user' : 'unknown'), text: pickText(m) }))
      .filter(m => m.text);
  }

  async function ask() {
    if (busy || stopped) return;
    const question = el('input').value.trim();
    if (!question) { el('input').focus(); return; }
    busy = true; el('send').disabled = true;
    const context = collectContext();
    el('body').innerHTML = '<span class="ghost-placeholder">고스트가 분석 중…</span>';
    el('debug').textContent = `context 메시지 ${context.length}개 수집됨, generate 호출 중…`;
    try {
      const reply = await link.call('ask', { question, context });
      if (reply.ok) {
        const answer = reply.text && reply.text.trim() ? reply.text : '(모델이 빈 응답을 반환했어요)';
        el('body').innerHTML = '';
        const node = doc.createElement('div'); node.className = 'ghost-answer'; node.textContent = answer; el('body').append(node);
        el('input').value = '';
      } else {
        el('body').innerHTML = '';
        const node = doc.createElement('div'); node.className = 'ghost-err';
        node.textContent = `오류: ${reply.error || '알 수 없는 오류'}`;
        el('body').append(node);
      }
      // Discovery: show what the backend learned about the generate result shape.
      el('debug').textContent = JSON.stringify({
        ok: reply.ok, contextCount: context.length,
        resultKeys: reply.resultKeys, usage: reply.usage, resultSample: reply.resultSample, error: reply.error,
      }, null, 2);
    } catch (e) {
      el('body').innerHTML = '';
      const node = doc.createElement('div'); node.className = 'ghost-err'; node.textContent = `오류: ${e.message}`; el('body').append(node);
      el('debug').textContent = String(e?.stack || e?.message || e);
    } finally {
      busy = false; if (!stopped) el('send').disabled = false;
    }
  }

  el('send').addEventListener('click', ask);
  el('input').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } });
  el('input').addEventListener('input', () => { const t = el('input'); t.style.height = 'auto'; t.style.height = Math.min(120, t.scrollHeight) + 'px'; });
  el('close').addEventListener('click', () => { panel.hidden = true; });

  function toggle() {
    if (stopped) return;
    panel.hidden = !panel.hidden;
    if (!panel.hidden) el('input').focus();
  }

  // Always-visible floating launcher, so the ghost icon lives out on the screen.
  const handles = [], offs = [];
  const launcher = doc.createElement('button');
  launcher.className = 'ghost-launcher';
  launcher.innerHTML = GHOST_SVG;
  launcher.title = '고스트 (드래그로 이동)';
  launcher.setAttribute('aria-label', '고스트 열기');
  doc.body.append(launcher);

  // Draggable launcher: tap opens the panel, drag repositions it (position persists per device).
  const view = doc.defaultView || window;
  const POS_KEY = 'ghost-launcher-pos';
  const place = (left, top) => {
    const size = launcher.offsetWidth || 40, margin = 4;
    const maxL = Math.max(margin, view.innerWidth - size - margin);
    const maxT = Math.max(margin, view.innerHeight - size - margin);
    launcher.style.left = Math.min(Math.max(margin, left), maxL) + 'px';
    launcher.style.top = Math.min(Math.max(margin, top), maxT) + 'px';
    launcher.style.right = 'auto';
    launcher.style.bottom = 'auto';
  };
  try {
    const saved = JSON.parse(view.localStorage.getItem(POS_KEY) || 'null');
    if (saved && typeof saved.left === 'number' && typeof saved.top === 'number') place(saved.left, saved.top);
  } catch { /* no saved position; CSS default (top-right) applies. */ }

  let drag = null;
  launcher.addEventListener('pointerdown', (e) => {
    const r = launcher.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, startX: e.clientX, startY: e.clientY, moved: false };
    try { launcher.setPointerCapture(e.pointerId); } catch { /* capture optional */ }
  });
  launcher.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
    drag.moved = true;
    launcher.classList.add('ghost-dragging');
    place(e.clientX - drag.dx, e.clientY - drag.dy);
  });
  const endDrag = (e) => {
    if (!drag) return;
    const wasDrag = drag.moved;
    drag = null;
    launcher.classList.remove('ghost-dragging');
    try { launcher.releasePointerCapture(e.pointerId); } catch { /* capture optional */ }
    if (wasDrag) {
      const r = launcher.getBoundingClientRect();
      try { view.localStorage.setItem(POS_KEY, JSON.stringify({ left: r.left, top: r.top })); } catch { /* best-effort persistence */ }
    } else {
      toggle();
    }
  };
  launcher.addEventListener('pointerup', endDrag);
  launcher.addEventListener('pointercancel', () => { drag = null; launcher.classList.remove('ghost-dragging'); });
  // Also register an input-bar action where the host offers one.
  try {
    if (typeof ctx.ui?.registerInputBarAction === 'function') {
      const action = ctx.ui.registerInputBarAction({ id: 'ghost-open', label: '고스트', iconSvg: GHOST_SVG });
      handles.push(action);
      if (typeof action.onClick === 'function') offs.push(action.onClick(toggle));
    }
  } catch { /* input-bar API optional; the floating launcher always works. */ }

  return function cleanup() {
    if (stopped) return;
    stopped = true;
    for (const o of offs) { try { o?.(); } catch {} }
    for (const h of handles.reverse()) { try { h?.destroy?.(); } catch {} }
    link.dispose();
    panel.remove(); style.remove(); launcher?.remove();
  };
}
