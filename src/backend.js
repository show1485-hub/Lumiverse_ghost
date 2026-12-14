// Ghost Mode — backend. Receives a question + recent conversation from the frontend,
// calls the host's silent generation API, and returns the answer.
// POC: tolerant of the exact generate contract; reports what it learns back to the panel.
const KIND = 'ghost';

const SYSTEM = [
  '너는 "고스트"라는 분석 도우미다. 사용자가 진행 중인 롤플레이(RP)를 메타 관점에서 돕는다.',
  '현재 대화를 바탕으로 사용자의 질문에 한국어로 간결하고 구체적으로 답한다.',
  'RP에 직접 끼어들지 말고, 캐릭터를 연기하지 말고, 조언·분석·요약·다음 행동 제안만 제공한다.',
].join(' ');

function extractText(result) {
  if (typeof result === 'string') return result;
  return result?.text ?? result?.content ?? result?.output ?? result?.reply
    ?? result?.message?.content ?? result?.choices?.[0]?.message?.content ?? result?.choices?.[0]?.text ?? null;
}

export function start(api) {
  const off = api.onFrontendMessage(async (frame, userId, frontendSessionId) => {
    if (frame?.type !== KIND || typeof frame.requestId !== 'string') return;
    const send = extra => { try { api.sendToFrontend({ type: KIND, requestId: frame.requestId, ...extra }, userId, { frontendSessionId }); } catch { /* client gone */ } };
    try {
      if (frame.action !== 'ask') throw new Error('지원하지 않는 요청입니다.');
      const gen = api.generate;
      const useQuiet = typeof gen?.quiet === 'function';
      const fn = useQuiet ? gen.quiet : gen?.raw;
      if (typeof fn !== 'function') {
        send({ ok: false, error: 'spindle.generate.quiet / raw 를 찾을 수 없습니다. 이 루미버스 버전·권한을 확인해야 합니다.', resultKeys: gen ? Object.keys(gen) : 'no api.generate' });
        return;
      }
      const convo = (Array.isArray(frame.context) ? frame.context : [])
        .map(m => `${m.role === 'assistant' ? 'AI' : m.role === 'user' ? '유저' : m.role}: ${m.text}`)
        .join('\n').slice(-8000);
      const userContent = `[지금까지의 대화]\n${convo || '(수집된 대화 없음)'}\n\n[내 질문]\n${frame.question}`;
      // Operator-scoped extensions must tell the host which user to generate for.
      // The userId arrives with the frontend message; pass it straight through.
      const request = {
        messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: userContent }],
        userId,
      };

      const result = await fn.call(gen, request);
      const text = extractText(result);
      let resultSample;
      try { resultSample = JSON.stringify(result)?.slice(0, 700); } catch { resultSample = String(result).slice(0, 700); }
      send({
        ok: true, text,
        usage: result?.usage,
        usedFn: useQuiet ? 'quiet' : 'raw',
        resultKeys: result && typeof result === 'object' ? Object.keys(result) : typeof result,
        resultSample,
      });
    } catch (e) {
      send({ ok: false, error: String(e?.message || e) });
    }
  });
  return () => { off?.(); };
}

if (typeof spindle !== 'undefined') start(spindle);
