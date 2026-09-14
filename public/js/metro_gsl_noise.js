(function () {
  const root = d3.select("#metro-gsl-noise-viz");
  if (root.empty() || typeof metroGslData === "undefined") return;
  root.style("display", "flex").style("flex-direction", "column").style("align-items", "center").style("gap", "0.6rem");

  const themeEl = document.querySelector(".spark, .article");
  const cssVar = (name, fallback) =>
    (themeEl && getComputedStyle(themeEl).getPropertyValue(name).trim()) || fallback;
  const mutedColor = cssVar("--text-muted", "#6b665d");
  const borderColor = cssVar("--border", "#e5e1d8");
  const textColor = cssVar("--text", "#1b1a17");
  const bgColor = cssVar("--bg", "#fcfbf8");

  const recallColor = "#0e9e8f";
  const precisionColor = "#c2622a";

  const { nodes, trueEdges } = metroGslData.graph;
  const { noiseSweep, noiseGraph } = metroGslData;
  const pos = new Map(nodes.map((n) => [n.id, n]));
  const trueSet = new Set(trueEdges.map((e) => e.source + "->" + e.target));

  const KINDS = [
    { key: "multiplicative", label: "Multiplicative noise" },
    { key: "additive", label: "Additive noise" },
  ];
  let kind = "additive";
  let selected = { level: noiseGraph.level, epoch: noiseGraph.epoch, precision: noiseGraph.precision,
    recall: noiseGraph.recall, edges: noiseGraph.edges, note: "mid-training snapshot" };

  // ---- toggle ----
  function styleToggle(sel) {
    return sel.style("font-family", "var(--font-sans)").style("font-size", "0.8rem").style("font-weight", "600")
      .style("border-radius", "999px").style("padding", "0.35rem 0.9rem").style("cursor", "pointer")
      .style("transition", "background 0.15s, color 0.15s, border-color 0.15s");
  }
  const toggleRow = root.append("div").style("display", "flex").style("gap", "0.5rem");
  const toggleBtns = KINDS.map((k) =>
    styleToggle(toggleRow.append("button").text(k.label)).on("click", () => selectKind(k.key))
  );
  function paintToggle() {
    toggleBtns.forEach((btn, i) => {
      const active = KINDS[i].key === kind;
      btn.style("border", active ? "1px solid " + recallColor : "1px solid " + borderColor)
        .style("background", active ? recallColor : bgColor)
        .style("color", active ? "#fff" : mutedColor);
    });
  }

  // ---- sweep chart ----
  const cW = 640, cH = 220;
  const margin = { top: 16, right: 16, bottom: 30, left: 38 };
  const innerW = cW - margin.left - margin.right;
  const innerH = cH - margin.top - margin.bottom;

  const chartWrap = root.append("div").style("width", "100%").style("max-width", "620px");
  const svg = chartWrap.append("svg").attr("viewBox", `0 0 ${cW} ${cH}`).style("width", "100%");
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear().domain([0, 1]).range([0, innerW]);
  const y = d3.scaleLinear().domain([0, 1]).range([innerH, 0]);

  g.append("g").attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x).ticks(10).tickSizeOuter(0))
    .call((sel) => sel.selectAll("text").attr("fill", mutedColor).attr("font-family", "var(--font-sans)").attr("font-size", "10px"))
    .call((sel) => sel.selectAll("line,path").attr("stroke", borderColor));
  g.append("g")
    .call(d3.axisLeft(y).ticks(4).tickFormat(d3.format(".0%")).tickSizeOuter(0))
    .call((sel) => sel.selectAll("text").attr("fill", mutedColor).attr("font-family", "var(--font-sans)").attr("font-size", "10px"))
    .call((sel) => sel.selectAll("line,path").attr("stroke", borderColor));
  g.append("text").attr("x", innerW).attr("y", innerH + 26).attr("text-anchor", "end")
    .attr("fill", mutedColor).attr("font-family", "var(--font-sans)").attr("font-size", "10px").text("noise level");

  const lineGen = (key) => d3.line().x((d) => x(d.level)).y((d) => y(d[key])).curve(d3.curveMonotoneX);
  const recallPath = g.append("path").attr("fill", "none").attr("stroke", recallColor).attr("stroke-width", 2);
  const precisionPath = g.append("path").attr("fill", "none").attr("stroke", precisionColor).attr("stroke-width", 2);

  const dotsLayer = g.append("g");
  const selMarker = g.append("circle").attr("r", 7).attr("fill", "none").attr("stroke", textColor).attr("stroke-width", 1.4).style("display", "none");

  const legend = root.append("div")
    .style("display", "flex").style("gap", "1rem").style("font-family", "var(--font-sans)").style("font-size", "0.75rem").style("color", mutedColor);
  [["recall", recallColor], ["precision", precisionColor]].forEach(([label, color]) => {
    const item = legend.append("div").style("display", "flex").style("align-items", "center").style("gap", "0.3rem");
    item.append("span").style("width", "16px").style("height", "2px").style("background", color).style("display", "inline-block");
    item.append("span").text(label);
  });

  // ---- graph view ----
  const gW = 640, gH = 260;
  const graphWrap = root.append("div").style("width", "100%").style("max-width", "620px");
  const graphSvg = graphWrap.append("svg").attr("viewBox", `0 0 ${gW} ${gH}`).style("width", "100%");
  const trueLayer = graphSvg.append("g");
  const learnedLayer = graphSvg.append("g");
  const nodeLayer = graphSvg.append("g");

  function edgeLine(sel, edges, colorFn, opts) {
    return sel.selectAll("line").data(edges, (d) => d.source + "->" + d.target).join("line")
      .attr("x1", (d) => pos.get(d.source).x).attr("y1", (d) => pos.get(d.source).y)
      .attr("x2", (d) => pos.get(d.target).x).attr("y2", (d) => pos.get(d.target).y)
      .attr("stroke", colorFn).attr("stroke-width", opts.width)
      .attr("stroke-dasharray", opts.dashed ? "3,2" : null)
      .attr("stroke-linecap", "round").attr("opacity", opts.opacity);
  }
  edgeLine(trueLayer, trueEdges, () => borderColor, { width: 1.2, dashed: true, opacity: 1 });
  nodeLayer.selectAll("circle").data(nodes).join("circle")
    .attr("cx", (d) => d.x).attr("cy", (d) => d.y)
    .attr("r", (d) => (d.line === "transfer" ? 6 : 3.5))
    .attr("fill", bgColor)
    .attr("stroke", (d) => (d.line === "transfer" ? textColor : mutedColor))
    .attr("stroke-width", (d) => (d.line === "transfer" ? 1.8 : 1.2));

  const isCorrect = (d) => trueSet.has(d.source + "->" + d.target);

  const status = root.append("div")
    .style("font-family", "var(--font-sans)").style("font-size", "0.8rem").style("color", mutedColor).style("text-align", "center");

  function renderGraph() {
    // spurious edges drawn first (faint, thin) so correctly-learned edges paint on top and stand out
    const learned = [...selected.edges].sort((a, b) => (isCorrect(a) ? 1 : 0) - (isCorrect(b) ? 1 : 0));
    edgeLine(learnedLayer, learned, (d) => (isCorrect(d) ? recallColor : precisionColor), {
      width: (d) => (isCorrect(d) ? 2 : 1),
      dashed: false,
      opacity: (d) => (isCorrect(d) ? 0.95 : 0.3),
    });
    const noteText = selected.note ? ` (${selected.note})` : "";
    status.text(
      `${KINDS.find((k) => k.key === kind).label} · level ${selected.level.toFixed(1)}${noteText} — ` +
      `precision ${(selected.precision * 100).toFixed(0)}% · recall ${(selected.recall * 100).toFixed(0)}%`
    );
  }

  function renderSweep() {
    const data = noiseSweep[kind];
    recallPath.datum(data).attr("d", lineGen("recall"));
    precisionPath.datum(data).attr("d", lineGen("precision"));

    const dots = dotsLayer.selectAll("g.pt").data(data, (d) => d.level).join((enter) => {
      const gp = enter.append("g").attr("class", "pt").style("cursor", "pointer");
      gp.append("circle").attr("class", "hit").attr("r", 10).attr("fill", "transparent");
      gp.append("circle").attr("class", "r-dot").attr("r", 3.5).attr("fill", recallColor);
      gp.append("circle").attr("class", "p-dot").attr("r", 3.5).attr("fill", precisionColor);
      return gp;
    });
    dots.attr("transform", (d) => `translate(${x(d.level)},0)`)
      .on("click", (event, d) => {
        selected = { level: d.level, epoch: d.epoch, precision: d.precision, recall: d.recall, edges: d.edges, note: null };
        selMarker.style("display", null);
        renderGraph();
        positionSelMarker();
      });
    dots.select(".r-dot").attr("cy", (d) => y(d.recall));
    dots.select(".p-dot").attr("cy", (d) => y(d.precision));

    positionSelMarker();
  }

  function positionSelMarker() {
    if (kind !== "additive" || selected.note) {
      // default snapshot belongs to the additive series at level 0.1
      if (kind === "additive") {
        selMarker.style("display", null).attr("cx", x(selected.level)).attr("cy", y(selected.recall));
      } else {
        selMarker.style("display", "none");
      }
      return;
    }
    selMarker.style("display", null).attr("cx", x(selected.level)).attr("cy", y(selected.recall));
  }

  function selectKind(k) {
    kind = k;
    paintToggle();
    if (kind !== "additive" || !selected.note) {
      const first = noiseSweep[kind][1] || noiseSweep[kind][0]; // default to a mid noise level, not 0
      selected = { level: first.level, epoch: first.epoch, precision: first.precision, recall: first.recall, edges: first.edges, note: null };
    }
    renderSweep();
    renderGraph();
  }

  paintToggle();
  renderSweep();
  renderGraph();
})();
