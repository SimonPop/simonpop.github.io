(function () {
  const root = d3.select("#metro-gsl-reconstruction-viz");
  if (root.empty() || typeof metroGslData === "undefined") return;
  root.style("display", "flex").style("flex-direction", "column").style("align-items", "center").style("gap", "0.5rem");

  const themeEl = document.querySelector(".spark, .article");
  const cssVar = (name, fallback) =>
    (themeEl && getComputedStyle(themeEl).getPropertyValue(name).trim()) || fallback;
  const mutedColor = cssVar("--text-muted", "#6b665d");
  const borderColor = cssVar("--border", "#e5e1d8");
  const textColor = cssVar("--text", "#1b1a17");
  const bgColor = cssVar("--bg", "#fcfbf8");

  const correctColor = "#0e9e8f";  // learned edge that matches the true network (recall)
  const spuriousColor = "#c2622a"; // learned edge with no counterpart (hurts precision)

  const { nodes, trueEdges } = metroGslData.graph;
  const snapshots = metroGslData.training;

  const pos = new Map(nodes.map((n) => [n.id, n]));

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
      .attr("stroke", colorFn)
      .attr("stroke-width", opts.width)
      .attr("stroke-dasharray", opts.dashed ? "3,2" : null)
      .attr("stroke-linecap", "round")
      .attr("opacity", opts.opacity);
  }

  const trueSet = new Set(trueEdges.map((e) => e.source + "->" + e.target));
  const isCorrect = (d) => trueSet.has(d.source + "->" + d.target);

  // Reference layer: the actual subway network, always visible, faint.
  edgeLine(trueLayer, trueEdges, () => borderColor, { width: 1.2, dashed: true, opacity: 1 });

  nodeLayer.selectAll("circle").data(nodes).join("circle")
    .attr("cx", (d) => d.x).attr("cy", (d) => d.y)
    .attr("r", (d) => (d.line === "transfer" ? 6 : 3.5))
    .attr("fill", bgColor)
    .attr("stroke", (d) => (d.line === "transfer" ? textColor : mutedColor))
    .attr("stroke-width", (d) => (d.line === "transfer" ? 1.8 : 1.2));

  function renderSnapshot(snap) {
    // spurious edges drawn first (faint, thin) so correctly-learned edges paint on top and stand out
    const learned = [...snap.edges].sort((a, b) => (isCorrect(a) ? 1 : 0) - (isCorrect(b) ? 1 : 0));
    edgeLine(learnedLayer, learned, (d) => (isCorrect(d) ? correctColor : spuriousColor), {
      width: (d) => (isCorrect(d) ? 2 : 1),
      dashed: false,
      opacity: (d) => (isCorrect(d) ? 0.95 : 0.3),
    });
  }

  // ---- precision/recall curve ----
  const cW = 640, cH = 160;
  const margin = { top: 12, right: 16, bottom: 26, left: 34 };
  const innerW = cW - margin.left - margin.right;
  const innerH = cH - margin.top - margin.bottom;

  const curveWrap = root.append("div").style("width", "100%").style("max-width", "620px");
  const curveSvg = curveWrap.append("svg").attr("viewBox", `0 0 ${cW} ${cH}`).style("width", "100%");
  const cg = curveSvg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const xEpoch = d3.scaleLinear().domain(d3.extent(snapshots, (d) => d.epoch)).range([0, innerW]);
  const yMetric = d3.scaleLinear().domain([0, 1]).range([innerH, 0]);

  cg.append("g").attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(xEpoch).ticks(6).tickSizeOuter(0))
    .call((sel) => sel.selectAll("text").attr("fill", mutedColor).attr("font-family", "var(--font-sans)").attr("font-size", "10px"))
    .call((sel) => sel.selectAll("line,path").attr("stroke", borderColor));
  cg.append("g")
    .call(d3.axisLeft(yMetric).ticks(4).tickFormat(d3.format(".0%")).tickSizeOuter(0))
    .call((sel) => sel.selectAll("text").attr("fill", mutedColor).attr("font-family", "var(--font-sans)").attr("font-size", "10px"))
    .call((sel) => sel.selectAll("line,path").attr("stroke", borderColor));
  cg.append("text").attr("x", innerW).attr("y", innerH + 22).attr("text-anchor", "end")
    .attr("fill", mutedColor).attr("font-family", "var(--font-sans)").attr("font-size", "10px").text("training epoch");

  const metricLine = (key) => d3.line().x((d) => xEpoch(d.epoch)).y((d) => yMetric(d[key])).curve(d3.curveMonotoneX);
  cg.append("path").datum(snapshots).attr("fill", "none").attr("stroke", correctColor).attr("stroke-width", 2).attr("d", metricLine("recall"));
  cg.append("path").datum(snapshots).attr("fill", "none").attr("stroke", spuriousColor).attr("stroke-width", 2).attr("d", metricLine("precision"));

  const marker = cg.append("line").attr("y1", 0).attr("y2", innerH).attr("stroke", textColor).attr("stroke-width", 1);

  const legend = root.append("div")
    .style("display", "flex").style("gap", "1rem").style("font-family", "var(--font-sans)").style("font-size", "0.75rem").style("color", mutedColor);
  [["recall", correctColor], ["precision", spuriousColor]].forEach(([label, color]) => {
    const item = legend.append("div").style("display", "flex").style("align-items", "center").style("gap", "0.3rem");
    item.append("span").style("width", "16px").style("height", "2px").style("background", color).style("display", "inline-block");
    item.append("span").text(label);
  });

  // ---- controls: step slider + play/pause ----
  const controls = root.append("div").style("display", "flex").style("align-items", "center")
    .style("gap", "0.6rem").style("width", "100%").style("max-width", "620px").style("font-family", "var(--font-sans)");

  const playBtn = controls.append("button").text("▶ Play")
    .style("font-size", "0.75rem").style("font-weight", "600").style("border-radius", "999px")
    .style("padding", "0.3rem 0.8rem").style("cursor", "pointer")
    .style("border", "1px solid " + borderColor).style("background", bgColor).style("color", textColor);

  const slider = controls.append("input")
    .attr("type", "range").attr("min", 0).attr("max", snapshots.length - 1).attr("value", 0)
    .style("flex", "1");

  const status = root.append("div")
    .style("font-family", "var(--font-sans)").style("font-size", "0.8rem").style("color", mutedColor).style("text-align", "center");

  let playing = false, timer = null;

  function update(i) {
    const snap = snapshots[+i];
    renderSnapshot(snap);
    marker.attr("x1", xEpoch(snap.epoch)).attr("x2", xEpoch(snap.epoch));
    status.text(`epoch ${snap.epoch} — precision ${(snap.precision * 100).toFixed(0)}% · recall ${(snap.recall * 100).toFixed(0)}%`);
  }

  slider.on("input", function () { update(this.value); });

  function play() {
    playing = true;
    playBtn.text("⏸ Pause");
    timer = setInterval(() => {
      let next = +slider.property("value") + 1;
      if (next > snapshots.length - 1) next = 0;
      slider.property("value", next);
      update(next);
    }, 220);
  }
  function pause() {
    playing = false;
    playBtn.text("▶ Play");
    clearInterval(timer);
  }
  playBtn.on("click", () => (playing ? pause() : play()));

  update(0);
})();
