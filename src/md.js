// 작은 마크다운 렌더러 — HTML은 전부 이스케이프한 뒤 안전한 서식만 다시 입힌다.
// 지원: 굵게/기울임/취소선/인라인 코드, 코드 블록, 소제목, 목록(점·번호), 인용, 구분선, 표, 링크(http/https만)
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(s) {
  // 인라인 코드는 먼저 떼어 두기
  const codes = [];
  s = s.replace(/`([^`\n]+)`/g, (_, c) => { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
  s = esc(s);
  s = s.replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, '<strong><em>$1</em></strong>');
  s = s.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/g, '$1<em>$2</em>');
  s = s.replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?!\w)/g, '$1<em>$2</em>');
  s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');
  s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => '<code>' + esc(codes[+i]) + '</code>');
  return s;
}

const isTableSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
const cells = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

export function renderMarkdown(src) {
  const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;
  let para = [];
  const flush = () => { if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; } };
  while (i < lines.length) {
    const line = lines[i];
    // 코드 블록
    const fence = line.match(/^\s*```/);
    if (fence) {
      flush();
      const buf = []; i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) { buf.push(lines[i]); i++; }
      i++;
      out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>');
      continue;
    }
    if (!line.trim()) { flush(); i++; continue; }
    // 구분선
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); out.push('<hr>'); i++; continue; }
    // 소제목
    const h = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (h) { flush(); const lv = Math.min(6, h[1].length + 2); out.push(`<h${lv}>` + inline(h[2]) + `</h${lv}>`); i++; continue; }
    // 표
    if (line.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      flush();
      const head = cells(line); i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { rows.push(cells(lines[i])); i++; }
      out.push('<div class="gmd-tw"><table><thead><tr>' + head.map((c) => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>'
        + rows.map((r) => '<tr>' + head.map((_, k) => '<td>' + inline(r[k] || '') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>');
      continue;
    }
    // 인용 (">" 다음에 공백이 오거나 줄 전체가 인용일 때)
    if (/^\s*>(\s|$)/.test(line)) {
      flush();
      const buf = [];
      while (i < lines.length && /^\s*>(\s|$)/.test(lines[i])) { buf.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
      out.push('<blockquote>' + renderMarkdown(buf.join('\n')) + '</blockquote>');
      continue;
    }
    // 목록
    const li = line.match(/^(\s*)([-*+•]|\d+[.)])\s+(.*)$/);
    if (li) {
      flush();
      const ordered = /\d/.test(li[2]);
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)([-*+•]|\d+[.)])\s+(.*)$/);
        if (m && (/\d/.test(m[2]) === ordered || m[1].length > 1)) {
          const sub = m[1].length >= 2;
          items.push({ sub, text: m[3] }); i++;
        } else if (lines[i].trim() && /^\s{2,}\S/.test(lines[i]) && items.length) {
          items[items.length - 1].text += '\n' + lines[i].trim(); i++;
        } else break;
      }
      const tag = ordered ? 'ol' : 'ul';
      let html = `<${tag}>`; let inSub = false;
      for (const it of items) {
        if (it.sub && !inSub) { html = html.replace(/<\/li>$/, ''); html += '<ul>'; inSub = true; }
        else if (!it.sub && inSub) { html += '</ul></li>'; inSub = false; }
        html += '<li>' + it.text.split('\n').map(inline).join('<br>') + '</li>';
      }
      if (inSub) html += '</ul></li>';
      html += `</${tag}>`;
      out.push(html);
      continue;
    }
    para.push(line); i++;
  }
  flush();
  return out.join('');
}

export const MD_CSS = `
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
