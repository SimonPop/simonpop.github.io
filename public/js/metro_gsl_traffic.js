(function () {
  const root = d3.select("#metro-gsl-traffic-viz");
  if (root.empty() || typeof metroGslData === "undefined") return;
  root.style("display", "flex").style("flex-direction", "column").style("align-items", "center").style("gap", "0.6rem");

  const themeEl = document.querySelector(".spark, .article");
  const cssVar = (name, fallback) =>
    (themeEl && getComputedStyle(themeEl).getPropertyValue(name).trim()) || fallback;
  const mutedColor = cssVar("--text-muted", "#6b665d");
  const borderColor = cssVar("--border", "#e5e1d8");
  const textColor = cssVar("--text", "#1b1a17");

  // Fixed categorical palette (validated for CVD/contrast — see dataviz skill),
  // assigned in the same order the Python script writes traffic.series.
  const SERIES_COLOR = ["#0e9e8f", "#c2622a", "#7c4de0", "#c2367c", "#4a5fd9"];
  const SERIES_LABEL = ["Line 1 · start", "Line 1 · end", "Line 2 · interior", "Transfer node", "Line 1 · intersection (bwd)"];

  const { steps, series } = metroGslData.traffic;

  const width = 640, height = 320;
  const margin = { top: 16, right: 16, bottom: 34, left: 40 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const x = d3.scaleLinear().domain(d3.extent(steps)).range([0, innerW]);
  const maxY = d3.max(series, (s) => d3.max(s.values));
  const y = d3.scaleLinear().domain([0, maxY]).nice().range([innerH, 0]);

  const svg = root.append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("width", "100%")
    .style("max-width", "620px");

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  g.append("g")
    .attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x).ticks(6).tickSizeOuter(0))
    .call((sel) => sel.selectAll("text").attr("fill", mutedColor).attr("font-family", "var(--font-sans)").attr("font-size", "10px"))
    .call((sel) => sel.selectAll("line,path").attr("stroke", borderColor));

  g.append("g")
    .call(d3.axisLeft(y).ticks(5).tickSizeOuter(0))
    .call((sel) => sel.selectAll("text").attr("fill", mutedColor).attr("font-family", "var(--font-sans)").attr("font-size", "10px"))
    .call((sel) => sel.selectAll("line,path").attr("stroke", borderColor));

  g.append("text")
    .attr("x", -margin.left + 6).attr("y", -6)
    .attr("fill", mutedColor).attr("font-family", "var(--font-sans)").attr("font-size", "10px")
    .text("traffic");
  g.append("text")
    .attr("x", innerW).attr("y", innerH + 28).attr("text-anchor", "end")
    .attr("fill", mutedColor).attr("font-family", "var(--font-sans)").attr("font-size", "10px")
    .text("step");

  const line = d3.line().x((d, i) => x(steps[i])).y((d) => y(d)).curve(d3.curveMonotoneX);

  const lines = g.append("g");
  series.forEach((s, i) => {
    lines.append("path")
      .datum(s.values)
      .attr("fill", "none")
      .attr("stroke", SERIES_COLOR[i % SERIES_COLOR.length])
      .attr("stroke-width", 2)
      .attr("stroke-linecap", "round")
      .attr("stroke-linejoin", "round")
      .attr("d", line);
  });

  // ---- hover crosshair + tooltip ----
  const hoverLayer = g.append("g").style("display", "none");
  hoverLayer.append("line")
    .attr("y1", 0).attr("y2", innerH)
    .attr("stroke", borderColor).attr("stroke-width", 1).attr("stroke-dasharray", "3,3");
  const hoverDots = hoverLayer.append("g");
  series.forEach((s, i) => {
    hoverDots.append("circle").attr("r", 3.5).attr("fill", SERIES_COLOR[i % SERIES_COLOR.length]).attr("stroke", cssVar("--bg", "#fcfbf8")).attr("stroke-width", 1.2);
  });

  const tooltip = root.append("div")
    .style("font-family", "var(--font-sans)").style("font-size", "0.75rem").style("color", textColor)
    .style("background", cssVar("--surface", "#f4f2ec")).style("border", "1px solid " + borderColor)
    .style("border-radius", "6px").style("padding", "0.4rem 0.6rem").style("pointer-events", "none")
    .style("position", "absolute").style("top", "0").style("left", "0")
    .style("visibility", "hidden").style("white-space", "nowrap");
  root.style("position", "relative");

  const bisect = d3.bisector((d) => d).left;

  svg.append("rect")
    .attr("x", margin.left).attr("y", margin.top).attr("width", innerW).attr("height", innerH)
    .attr("fill", "transparent")
    .on("mouseenter", () => { hoverLayer.style("display", null); tooltip.style("visibility", "visible"); })
    .on("mouseleave", () => { hoverLayer.style("display", "none"); tooltip.style("visibility", "hidden"); })
    .on("mousemove", function (event) {
      const [mx] = d3.pointer(event, g.node());
      const step = Math.round(x.invert(mx));
      const i = Math.min(Math.max(bisect(steps, step), 0), steps.length - 1);
      hoverLayer.select("line").attr("x1", x(steps[i])).attr("x2", x(steps[i]));
      hoverDots.selectAll("circle").data(series).attr("cx", x(steps[i])).attr("cy", (s) => y(s.values[i]));
      tooltip.html(
        `<strong>step ${steps[i]}</strong><br>` +
        series.map((s, si) => `<span style="color:${SERIES_COLOR[si % SERIES_COLOR.length]}">●</span> ${SERIES_LABEL[si] || s.id}: ${s.values[i].toFixed(1)}`).join("<br>")
      );
      const [px, py] = d3.pointer(event, root.node());
      const rootWidth = root.node().clientWidth;
      const rootHeight = root.node().clientHeight;
      const tooltipWidth = tooltip.node().offsetWidth;
      const tooltipHeight = tooltip.node().offsetHeight;
      const left = Math.min(px + 14, Math.max(0, rootWidth - tooltipWidth - 4));
      const top = Math.min(py, Math.max(0, rootHeight - tooltipHeight - 4));
      tooltip.style("left", left + "px").style("top", top + "px");
    });

  // ---- legend ----
  const legend = root.append("div")
    .style("display", "flex").style("flex-wrap", "wrap").style("justify-content", "center")
    .style("gap", "0.4rem 0.9rem").style("font-family", "var(--font-sans)").style("font-size", "0.75rem").style("color", mutedColor);
  series.forEach((s, i) => {
    const item = legend.append("div").style("display", "flex").style("align-items", "center").style("gap", "0.3rem");
    item.append("span").style("width", "10px").style("height", "10px").style("border-radius", "50%")
      .style("background", SERIES_COLOR[i % SERIES_COLOR.length]).style("display", "inline-block");
    item.append("span").text(SERIES_LABEL[i] || s.id);
  });
})();
