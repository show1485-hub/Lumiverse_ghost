// Ghost Mode — backend.
// 패널에서 온 질문 + 최근 대화(+ 캐릭터 카드, 자동 기억)를 모아 조용히 생성하고 답을 돌려준다.
// 모델: 패널에서 고른 연결(connection_id). 비우면 채팅과 같은 활성 연결.
const KIND = 'ghost';

const SYSTEM = [
  '너는 "고스트"라는 RP 메타 분석 도우미다. 사용자가 진행 중인 롤플레이를 바깥에서 돕는다.',
  '규칙: 캐릭터를 연기하거나 RP 본문을 대신 이어 쓰지 않는다(사용자가 예시 문장을 명시적으로 요청한 경우만 예외).',
  '조언·분석·요약·전개 제안·설정 확인만 한다. 한국어로, 핵심부터 간결하고 구체적으로 답한다.',
  '말투: 사용자에게 반드시 존댓말(해요체, "~예요/~해요/~세요")로 답한다. 반말이나 "~다/~함" 같은 보고서체 문장은 쓰지 않는다.',
  '분량: 꼭 필요한 것만, 대략 1500자 안쪽으로. 항목이 많으면 중요한 것부터 쓰고 나머지는 한 줄로 묶는다.',
  '근거는 아래 [캐릭터 설정]·[기억]·[최근 대화]에서 찾고, 모르는 건 추측이라고 밝힌다.',
  '서식은 마크다운(굵게, 목록, 짧은 소제목) 정도만 쓰고 HTML은 쓰지 않는다.',
].join('\n');

function extractText(result) {
  if (typeof result === 'string') return result;
  return result?.text ?? result?.content ?? result?.output ?? result?.reply
    ?? result?.message?.content ?? result?.choices?.[0]?.message?.content ?? result?.choices?.[0]?.text ?? null;
}
const clip = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };

// operator 범위 확장에서는 프런트 메시지의 userId가 비어 올 수 있어 이벤트로 확보해 둔다
let lastUserId = null;
function trackUser(api) {
  for (const ev of ['CHAT_SWITCHED', 'CHAT_CHANGED', 'MESSAGE_SENT', 'USER_MESSAGE_RENDERED', 'CHARACTER_MESSAGE_RENDERED', 'GENERATION_ENDED']) {
    try { api.on(ev, (_p, uid) => { if (uid) lastUserId = uid; }); } catch { /* optional */ }
  }
}

async function cardBlock(api, chatId, uid) {
  if (!chatId) return '';
  const chat = await api.chats.get(chatId, uid);
  if (!chat || !chat.character_id) return '';
  const c = await api.characters.get(chat.character_id, uid);
  if (!c) return '';
  const parts = [`이름: ${c.name}`];
  if (c.description) parts.push(`설명:\n${clip(c.description, 3500)}`);
  if (c.personality) parts.push(`성격:\n${clip(c.personality, 1500)}`);
  if (c.scenario) parts.push(`상황:\n${clip(c.scenario, 1500)}`);
  return parts.join('\n');
}

async function memoryBlock(api, chatId, uid) {
  if (!chatId || !api.memories) return '';
  const out = [];
  try {
    const arc = await api.memories.consolidations.latestArc(chatId, uid);
    if (arc && arc.summary) out.push(`■ 지금까지 줄거리${arc.title ? ' — ' + arc.title : ''}\n${clip(arc.summary, 1500)}`);
  } catch { /* cortex off */ }
  try {
    const ents = (await api.memories.entities.list(chatId, { activeOnly: true, limit: 14, userId: uid })) || [];
    const lines = ents.map((e) => {
      const facts = (e.facts || []).slice(-5).map((f) => '  · ' + clip(f, 160)).join('\n');
      const st = e.status && e.status !== 'active' ? ` (${e.status})` : '';
      return `- ${e.name}${st}${e.description ? ': ' + clip(e.description, 200) : ''}${facts ? '\n' + facts : ''}`;
    });
    if (lines.length) out.push('■ 인물·사물\n' + lines.join('\n'));
  } catch { /* cortex off */ }
  try {
    const rels = (await api.memories.relations.list(chatId, uid)) || [];
    if (rels.length) {
      const ents = (await api.memories.entities.list(chatId, { activeOnly: false, limit: 300, userId: uid })) || [];
      const nm = {}; for (const e of ents) nm[e.id] = e.name;
      const lines = rels.slice(0, 16).map((r) => `- ${nm[r.sourceEntityId] || '?'} → ${nm[r.targetEntityId] || '?'}: ${r.relationLabel || r.relationType}`);
      out.push('■ 관계\n' + lines.join('\n'));
    }
  } catch { /* cortex off */ }
  try {
    const mem = await api.chats.getMemories(chatId, { topK: 4, userId: uid });
    if (mem && mem.enabled && mem.chunks && mem.chunks.length) {
      out.push('■ 관련 옛 장면\n' + mem.chunks.map((c) => '- ' + clip(c.content, 500)).join('\n'));
    }
  } catch { /* chat memory off */ }
  return out.join('\n\n');
}

export function start(api) {
  trackUser(api);
  const off = api.onFrontendMessage(async (frame, userId, frontendSessionId) => {
    if (frame?.type !== KIND || typeof frame.requestId !== 'string') return;
    const send = (extra) => {
      try { api.sendToFrontend({ type: KIND, requestId: frame.requestId, ...extra }, userId, frontendSessionId ? { frontendSessionId } : undefined); }
      catch { try { api.sendToFrontend({ type: KIND, requestId: frame.requestId, ...extra }); } catch { /* client gone */ } }
    };
    if (userId) lastUserId = userId;
    const uid = userId || lastUserId || undefined;
    try {
      if (frame.action === 'connections') {
        const list = (await api.connections.list(uid)) || [];
        send({ ok: true, connections: list.map((c) => ({ id: c.id, name: c.name, provider: c.provider, model: c.model, is_default: !!c.is_default })) });
        return;
      }
      if (frame.action !== 'ask') throw new Error('지원하지 않는 요청입니다.');
      const gen = api.generate;
      if (typeof gen?.quiet !== 'function') throw new Error('spindle.generate.quiet 를 찾을 수 없어요. 루미버스 버전·generation 권한을 확인해 주세요.');

      const chatId = typeof frame.chatId === 'string' ? frame.chatId : '';
      const notes = [];
      let card = '', memory = '';
      if (frame.useCard !== false) {
        try { card = await cardBlock(api, chatId, uid); } catch (e) { notes.push('캐릭터 설정을 못 읽었어요 (' + clip(e?.message || e, 80) + ')'); }
      }
      if (frame.useMemory !== false) {
        try { memory = await memoryBlock(api, chatId, uid); } catch (e) { notes.push('기억을 못 읽었어요 (' + clip(e?.message || e, 80) + ')'); }
      }

      const convo = (Array.isArray(frame.context) ? frame.context : [])
        .map((m) => `${m.role === 'assistant' ? 'AI' : m.role === 'user' ? '유저' : m.role}: ${m.text}`)
        .join('\n\n').slice(-14000);

      const sys = [SYSTEM];
      if (card) sys.push('[캐릭터 설정]\n' + card);
      if (memory) sys.push('[기억 — 루미버스 자동 기억]\n' + memory);
      sys.push('[최근 대화]\n' + (convo || '(수집된 대화 없음)'));

      const messages = [{ role: 'system', content: sys.join('\n\n') }];
      // 고스트와의 직전 문답(후속 질문용)
      for (const h of (Array.isArray(frame.history) ? frame.history : []).slice(-4)) {
        if (h && h.q && h.a) { messages.push({ role: 'user', content: clip(h.q, 1500) }); messages.push({ role: 'assistant', content: clip(h.a, 3000) }); }
      }
      messages.push({ role: 'user', content: String(frame.question || '').slice(0, 4000) });
      // 잘린 답 이어 쓰기
      if (typeof frame.continueFrom === 'string' && frame.continueFrom) {
        messages.push({ role: 'assistant', content: frame.continueFrom.slice(-6000) });
        messages.push({ role: 'user', content: '방금 답변이 중간에 끊겼어요. 끊긴 바로 그 지점부터 이어서 마저 써 주세요. 앞부분을 반복하지 말고, 존댓말을 유지해 주세요.' });
      }

      const request = { messages, parameters: { temperature: 0.7, max_tokens: 8192 }, userId: uid };
      if (typeof frame.connectionId === 'string' && frame.connectionId) request.connection_id = frame.connectionId;

      const result = await gen.quiet(request);
      const text = extractText(result);
      const fr = String(result?.finish_reason || result?.finishReason || '').toLowerCase();
      const truncated = /length|max_tokens|max_output|token_limit/.test(fr);
      send({
        ok: true, text, truncated, finishReason: fr,
        usage: result?.usage,
        used: { card: !!card, memory: !!memory, contextCount: Array.isArray(frame.context) ? frame.context.length : 0, connectionId: request.connection_id || null },
        notes,
      });
    } catch (e) {
      const m = String(e?.message || e);
      let friendly = m;
      if (m.includes('PERMISSION_DENIED')) friendly = '권한이 필요해요. 확장 설정에서 고스트 모드의 권한(generation·chats·characters·memories)을 허용해 주세요.\n' + m;
      send({ ok: false, error: friendly });
    }
  });
  return () => { off?.(); };
}

if (typeof spindle !== 'undefined') start(spindle);
