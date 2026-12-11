"use strict";

// The simulation script supplies the Earth-frame trip settings and clock state.
const spacetime = document.getElementById("spacetime");
let updateWorldLines = () => {};

function drawSpacetime() {
  spacetime.replaceChildren();
  updateWorldLines = () => {};
  spacetime.style.display = duration === 0 ? "none" : "";
  if (duration === 0) return;

  const midpoint = duration / 2;
  const distance = speed * midpoint;
  const timeUnit = millerTrip ? "billion yr" : "yr";
  const distanceUnit = millerTrip ? "billion ly" : "ly";
  const value = n => Number((n / displayScale).toFixed(4));
  // Equal screen distances represent one year and one light-year in the same scale.
  const scale = 236 / duration;
  const x = d => 88 + d * scale;
  const y = t => 276 - t * scale;
  function add(tag, attributes, text) {
    const node = document.createElementNS(spacetime.namespaceURI, tag);
    for (const [key, val] of Object.entries(attributes)) node.setAttribute(key, val);
    if (text !== undefined) node.textContent = text;
    spacetime.append(node);
    return node;
  }
  function label(text, xPosition, yPosition, anchor = "start") {
    add("text", { x: xPosition, y: yPosition, "text-anchor": anchor, fill: "currentColor", "font-size": 14 }, text);
  }
  for (let tick = 0; tick <= 4; tick++) {
    const interval = duration * tick / 4;
    add("path", { d: `M88 ${y(interval)}H324 M${x(interval)} 40V276`, class: "grid" });
    label(value(interval), 78, y(interval) + 5, "end");
    label(value(interval), x(interval), 298, "middle");
  }
  label(`Earth-frame time (${timeUnit})`, 88, 21);
  label(`Distance from Earth (${distanceUnit})`, 206, 327, "middle");
  add("path", { d: "M88 40V276H324", class: "axis" });
  const origin = "M88 276";
  const turn = `L${x(distance)} ${y(midpoint)}`;
  add("path", { d: origin + "V40", class: "earth-line", opacity: 0.3 });
  add("path", { d: origin + turn + "L88 40", class: "ship-line", opacity: 0.3 });
  const earthTrace = add("path", { class: "earth-line" });
  const shipTrace = add("path", { class: "ship-line" });
  const earthDot = add("circle", { r: 5, fill: "#80c8ff" });
  const shipDot = add("circle", { r: 3, fill: "#ffb36b" });
  updateWorldLines = () => {
    const height = y(earthTime);
    const shipX = x(speed * Math.min(earthTime, duration - earthTime));
    earthTrace.setAttribute("d", origin + `V${height}`);
    const traveledTurn = earthTime > midpoint ? turn : "";
    shipTrace.setAttribute("d", origin + traveledTurn + `L${shipX} ${height}`);
    earthDot.setAttribute("cx", 88);
    earthDot.setAttribute("cy", height);
    shipDot.setAttribute("cx", shipX);
    shipDot.setAttribute("cy", height);
  };
  updateWorldLines();
  label(speed > 0 ? "Turnaround" : "Midpoint", x(distance) + 8, y(midpoint) - 8);
  label("Reunion", 96, 35);
}

document.addEventListener("trip-time-update", () => updateWorldLines());
speedInput.addEventListener("input", drawSpacetime);
durationInput.addEventListener("input", drawSpacetime);
destinationInput.addEventListener("change", drawSpacetime);
drawSpacetime();
