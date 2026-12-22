// tmux capture-pane -e 프레임을 HTML 줄 배열로 바꿉니다. 전각 문자는 2칸 폭으로 고정해 정렬을 맞춥니다
const PAL = ["#1A1D21","#E5484D","#46A758","#E0952B","#5B8DEF","#C678DD","#56B6C2","#D4D0C8",
             "#6B7079","#FF6B6F","#6BCB7F","#F0B055","#82AAFF","#D79BEA","#7FD4DE","#F5F1E8"];
const x256 = (n) => {
  if (n < 16) return PAL[n];
  if (n >= 232) { const v = 8 + (n - 232) * 10; return `rgb(${v},${v},${v})`; }
  n -= 16; const c = [Math.floor(n / 36), Math.floor(n / 6) % 6, n % 6].map((v) => (v ? v * 40 + 55 : 0));
  return `rgb(${c.join(",")})`;
};
const wide = (cp) => (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) ||
  (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe4f) || (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0x1f300 && cp <= 0x1faff);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export function convert(text) {
  return text.split("\n").map((line) => {
    let st = {}, out = "", buf = "", cur = "";
    const flush = () => { if (buf) { out += cur ? `<span style="${cur}">${buf}</span>` : buf; buf = ""; } };
    const style = () => [st.fg && `color:${st.fg}`, st.bg && `background:${st.bg}`, st.b && "font-weight:700", st.dim && "opacity:.6", st.i && "font-style:italic", st.u && "text-decoration:underline", st.inv && "filter:invert(1)"].filter(Boolean).join(";");
    for (let i = 0; i < line.length; ) {
      if (line[i] === "\x1b" && line[i + 1] === "[") {
        const m = /^\x1b\[([0-9;:]*)m/.exec(line.slice(i));
        if (!m) { i++; continue; }
        const p = m[1] === "" ? [0] : m[1].split(/[;:]/).map(Number);
        for (let k = 0; k < p.length; k++) {
          const v = p[k];
          if (v === 0) st = {}; else if (v === 1) st.b = 1; else if (v === 2) st.dim = 1; else if (v === 3) st.i = 1; else if (v === 4) st.u = 1; else if (v === 7) st.inv = 1;
          else if (v === 22) { st.b = 0; st.dim = 0; } else if (v === 23) st.i = 0; else if (v === 24) st.u = 0; else if (v === 27) st.inv = 0;
          else if (v >= 30 && v <= 37) st.fg = PAL[v - 30]; else if (v >= 90 && v <= 97) st.fg = PAL[v - 82]; else if (v === 39) st.fg = null;
          else if (v >= 40 && v <= 47) st.bg = PAL[v - 40]; else if (v >= 100 && v <= 107) st.bg = PAL[v - 92]; else if (v === 49) st.bg = null;
          else if (v === 38 || v === 48) {
            const key = v === 38 ? "fg" : "bg";
            if (p[k + 1] === 5) { st[key] = x256(p[k + 2]); k += 2; }
            else if (p[k + 1] === 2) { st[key] = `rgb(${p[k + 2]},${p[k + 3]},${p[k + 4]})`; k += 4; }
          }
        }
        const ns = style(); if (ns !== cur) { flush(); cur = ns; }
        i += m[0].length; continue;
      }
      const cp = line.codePointAt(i), ch = String.fromCodePoint(cp);
      buf += wide(cp) ? `<i class="w">${esc(ch)}</i>` : cp > 0x7f ? `<i class="n">${esc(ch)}</i>` : esc(ch);
      i += ch.length;
    }
    flush(); return out;
  });
}
