/* Stacked daily bar chart with hover tooltip, legend and a table view. */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function h(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
    return 10 * p;
  }
  function topRounded(x, y, w, hgt, r) {
    r = Math.min(r, w / 2, hgt);
    return "M" + x + "," + (y + hgt) + "V" + (y + r) + "Q" + x + "," + y + " " + (x + r) + "," + y +
      "H" + (x + w - r) + "Q" + (x + w) + "," + y + " " + (x + w) + "," + (y + r) + "V" + (y + hgt) + "Z";
  }

  /* opts: {labels: [..], fullLabels: [..], series: [{name, color, values}], fmt: v => string} */
  function stackedBars(container, opts) {
    container.textContent = "";
    const fmt = opts.fmt || ((v) => String(v));
    const n = opts.labels.length;
    const totals = opts.labels.map((_, i) => opts.series.reduce((s, se) => s + (se.values[i] || 0), 0));
    const yMax = niceMax(Math.max(0, ...totals));
    const W = 600, H = 190, ml = 44, mr = 6, mt = 8, mb = 22;
    const pw = W - ml - mr, ph = H - mt - mb;
    const band = pw / n, bw = Math.max(4, Math.min(28, band * 0.62));
    const y = (v) => mt + ph - (v / yMax) * ph;

    const legend = h("div", "legend");
    for (const s of opts.series) {
      const it = h("span");
      const sw = h("i"); sw.style.background = s.color;
      it.append(sw, document.createTextNode(s.name));
      legend.appendChild(it);
    }

    const wrap = h("div", "chart");
    const svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": opts.aria || "" }, wrap);
    const grid = el("g", { class: "grid" }, svg);
    const axis = el("g", { class: "axis" }, svg);
    for (let k = 0; k <= 4; k++) {
      const v = (yMax * k) / 4, yy = y(v);
      el("line", { x1: ml, x2: W - mr, y1: yy, y2: yy }, grid);
      const t = el("text", { x: ml - 6, y: yy + 4, "text-anchor": "end" }, axis);
      t.textContent = fmt(v);
    }
    const step = Math.ceil(n / 7);
    opts.labels.forEach((lab, i) => {
      if ((n - 1 - i) % step !== 0) return;
      const t = el("text", { x: ml + band * i + band / 2, y: H - 6, "text-anchor": "middle" }, axis);
      t.textContent = lab;
    });

    const bars = el("g", {}, svg);
    opts.labels.forEach((_, i) => {
      const x = ml + band * i + (band - bw) / 2;
      let acc = 0;
      const segs = opts.series.map((s) => ({ s, v: s.values[i] || 0 })).filter((d) => d.v > 0);
      segs.forEach((d, j) => {
        const y0 = y(acc), y1 = y(acc + d.v);
        acc += d.v;
        const top = j === segs.length - 1;
        const hgt = Math.max(0, y0 - y1 - (top ? 0 : 2));
        if (hgt <= 0) return;
        const node = top ? el("path", { d: topRounded(x, y1, bw, hgt, 4) }, bars)
          : el("rect", { x, y: y1 + 2, width: bw, height: hgt }, bars);
        node.setAttribute("style", "fill:" + d.s.color);
      });
    });

    const tip = h("div", "tip");
    tip.hidden = true;
    wrap.appendChild(tip);
    const hits = el("g", {}, svg);
    opts.labels.forEach((lab, i) => {
      const r = el("rect", { class: "hit", x: ml + band * i, y: mt, width: band, height: ph }, hits);
      r.addEventListener("mouseenter", () => {
        tip.textContent = "";
        tip.appendChild(h("b", "", (opts.fullLabels || opts.labels)[i]));
        for (const s of opts.series) {
          const row = h("div", "tr");
          const name = h("span");
          const sw = h("i"); sw.style.cssText = "display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;background:" + s.color;
          name.append(sw, document.createTextNode(s.name));
          row.append(name, h("span", "", fmt(s.values[i] || 0)));
          tip.appendChild(row);
        }
        const tot = h("div", "tr"); tot.append(h("span", "muted", "Total"), h("b", "", fmt(totals[i])));
        tip.appendChild(tot);
        tip.hidden = false;
        const px = (ml + band * i + band / 2) / W * wrap.clientWidth;
        tip.style.left = Math.min(Math.max(0, px - 80), wrap.clientWidth - 170) + "px";
        tip.style.top = "0px";
      });
      r.addEventListener("mouseleave", () => { tip.hidden = true; });
    });

    const tableBtn = h("button", "linkish", "Show table");
    tableBtn.type = "button";
    const tableWrap = h("div", "table-wrap");
    tableWrap.hidden = true;
    const tbl = h("table", "data");
    const thr = h("tr");
    thr.appendChild(h("th", "", "Day"));
    for (const s of opts.series) thr.appendChild(h("th", "r", s.name));
    thr.appendChild(h("th", "r", "Total"));
    const thead = h("thead"); thead.appendChild(thr); tbl.appendChild(thead);
    const tb = h("tbody");
    opts.labels.forEach((_, i) => {
      const tr = h("tr");
      tr.appendChild(h("td", "", (opts.fullLabels || opts.labels)[i]));
      for (const s of opts.series) tr.appendChild(h("td", "r", fmt(s.values[i] || 0)));
      tr.appendChild(h("td", "r", fmt(totals[i])));
      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    tableWrap.appendChild(tbl);
    tableBtn.addEventListener("click", () => {
      tableWrap.hidden = !tableWrap.hidden;
      tableBtn.textContent = tableWrap.hidden ? "Show table" : "Hide table";
    });

    container.append(legend, wrap, tableBtn, tableWrap);
  }

  window.LabCharts = { stackedBars };
})();
