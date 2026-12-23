// effort 다섯 단계 막대 패널을 그립니다. 막대 높이는 모두 0에서 시작합니다
const LV = ["low", "medium", "high", "xhigh", "max"];
window.panel = ({ top, h, title, note = "", vals, max, fmt, hot, color = "#5A616B", t0, step = 0.18 }) => {
  const H = h - 222, W = 940, cw = 172;
  const cols = vals.map((v, i) => {
    const x = 40 + i * cw, bh = Math.max(6, Math.round((v / max) * H)), d = (t0 + i * step).toFixed(2), on = hot.includes(i);
    return `<div class="pb" style="left:${x + 21}px;height:${bh}px;background:${on ? "var(--amber)" : color};animation-delay:${d}s"></div>
      <div class="pv fade" style="left:${x}px;bottom:${70 + bh + 8}px;color:${on ? "var(--amber)" : "var(--cream)"};animation-delay:${(+d + 0.25).toFixed(2)}s">${fmt(v)}</div>
      <div class="pl" style="left:${x}px;color:${on ? "var(--amber)" : "var(--muted)"}">${LV[i]}</div>`;
  }).join("");
  document.body.insertAdjacentHTML("beforeend", `<div class="pn" style="top:${top}px;height:${h}px;width:${W}px"><div class="pt">${title}<small>${note}</small></div>${cols}</div>`);
};
