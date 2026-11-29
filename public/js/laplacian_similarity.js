 var laplacian_colors = d3.scaleLinear([-1, 0, 1], ["#053e7a", "white", "#f7bf2c"])


// set the dimensions and margins of the graph
var margin = {top: 0, right: 10, bottom: 10, left: 10},
    width = 780 - margin.left - margin.right,
    height = 311 - margin.top - margin.bottom;

// append the svg object to the body of the page
var svg = d3.select("#laplacian_similarity")
.append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
.append("g")
    .attr("transform",
        "translate(" + margin.left + "," + margin.top + ")");

var laplacian_legend = d3.select("#laplacian_similarity")
.append("div")
    .style("display", "flex")
    .style("align-items", "center")
    .style("justify-content", "center")
    .style("gap", "0.5rem")
    .style("font-family", "var(--font-sans)")
    .style("font-size", "0.78rem")
    .style("color", "var(--text-muted)")
    .style("margin-top", "0.4rem");
laplacian_legend.append("span").text("dissimilar (-1)");
laplacian_legend.append("div")
    .style("width", "140px")
    .style("height", "10px")
    .style("border-radius", "4px")
    .style("background", "linear-gradient(to right, #053e7a, white, #f7bf2c)");
laplacian_legend.append("span").text("similar (+1)");

function graph(data) {

    // Fit the projection to the data itself (nodes + land outline) instead of
    // hardcoding it, so the map background and the nodes always line up even
    // as the underlying country graph changes.
    const allX = data.nodes.map(function(n) { return n.ox; })
        .concat((data.land || []).flatMap(function(ring) { return ring.map(function(p) { return p[0]; }); }));
    const allY = data.nodes.map(function(n) { return n.oy; })
        .concat((data.land || []).flatMap(function(ring) { return ring.map(function(p) { return p[1]; }); }));
    const x0 = Math.min.apply(null, allX), x1 = Math.max.apply(null, allX);
    const y0 = Math.min.apply(null, allY), y1 = Math.max.apply(null, allY);
    const pad = 15;
    const pos_scale = Math.min((width - 2 * pad) / (x1 - x0), (height - 2 * pad) / (y1 - y0));
    const posx_offset = pad - pos_scale * x0 + (width - 2 * pad - pos_scale * (x1 - x0)) / 2;
    const posy_offset = pad - pos_scale * y0 + (height - 2 * pad - pos_scale * (y1 - y0)) / 2;
    const px = (x) => posx_offset + pos_scale * x;
    const py = (y) => posy_offset + pos_scale * y;

    const idToNode = {};
    data.nodes.forEach(function (n) { idToNode[n.id] = n; });

    var landLine = d3.line().x(function(p) { return px(p[0]); }).y(function(p) { return py(p[1]); });
    svg.selectAll("path.land")
    .data(data.land || [])
    .enter()
    .append("path")
        .attr("class", "land")
        .attr("d", function(d) { return landLine(d) + "Z"; })
        .style("fill", "#eef0f7")
        .style("stroke", "#dde0ec")
        .style("stroke-width", 0.5);

    var link = svg
    .selectAll("line")
    .data(data.links)
    .enter()
    .append("line")
        .style("stroke", "#aaa")
        .style("stroke-width", 0.75)
        .attr("x1", function(d) { return px(idToNode[d.source].ox); })
        .attr("y1", function(d) { return py(idToNode[d.source].oy); })
        .attr("x2", function(d) { return px(idToNode[d.target].ox); })
        .attr("y2", function(d) { return py(idToNode[d.target].oy); });

    var nodes = svg
    .selectAll("circle")
    .data(data.nodes)
    .enter()
    .append("circle")
        .attr("r", 3.5)
        .attr("fill", "white")
        .attr("id", function(d,i) { return i; })
        .attr("stroke", "rgb(170, 170, 170)").style('stroke-width', 1.2)
        .attr("cx", function (d) { return px(d.ox); })
        .attr("cy", function(d) { return py(d.oy); });

    var label = svg.append("text")
        .attr("text-anchor", "middle")
        .style("font-size", "11px")
        .style("font-family", "sans-serif")
        .style("fill", "#191b22")
        .style("stroke", "white")
        .style("stroke-width", 3)
        .style("paint-order", "stroke")
        .style("pointer-events", "none")
        .style("opacity", 0);

    nodes
    .on('mouseover', function (event, d) {
        index=this.__data__.id;
        d3.select(this).style('stroke-width', 2).attr("r", 4.5).raise()
        nodes.style("fill", function(d) {return laplacian_colors(d.laplacian_similarity[index])});
        label.attr("x", px(d.ox)).attr("y", py(d.oy) - 8).text(d.name).style("opacity", 1).raise();
    }).on('mouseout', function (d) {
        d3.select(this).style('stroke-width', 1.2).attr("r", 3.5)
        label.style("opacity", 0);
    })


}
graph(data)