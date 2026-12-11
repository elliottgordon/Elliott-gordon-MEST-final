"use strict";

const speedInput = document.getElementById("speed");
const durationInput = document.getElementById("duration");
const destinationInput = document.getElementById("destination");
const playButton = document.getElementById("play");
const earthClock = document.getElementById("earth-clock");
const shipClock = document.getElementById("ship-clock");
const ship = document.getElementById("ship");
const phase = document.getElementById("phase");
const flightView = document.getElementById("flight-view");
const route = document.getElementById("route");
const shipDistance = document.getElementById("ship-distance");
const routeStartX = 30;
const routeEndX = 570;
const routeY = 35;
const chart = document.getElementById("chart");
const clockTraces = [
  { path: document.getElementById("earth-line"), point: document.getElementById("earth-chart-point") },
  { path: document.getElementById("ship-line"), point: document.getElementById("ship-chart-point") },
  { path: document.getElementById("difference-line"), point: document.getElementById("difference-chart-point") }
];
const differenceEquation = document.getElementById("difference-equation");
const tickFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const equationFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4
});
let chartLayout;

// Time is in years. Speed is a fraction of c, so distances are in light-years.
let speed = Number(speedInput.value);
let duration;
let millerTrip;
const millerName = "Miller’s planet";
const customName = "Vesper";
const millerDistance = 10_000_000_000;
const billion = 1_000_000_000;
let displayScale;
let clockUnit;
let earthTime = 0;
let running = false;
let previousTimestamp = null;
let animationId = null;
const playbackSeconds = 10;

function travelerTime(earthYears, fractionOfLightSpeed) {
  return earthYears * Math.sqrt(1 - fractionOfLightSpeed ** 2);
}

function turnaroundDistance() {
  return millerTrip ? millerDistance : speed * duration / 2;
}

function formatYears(years) {
  return Number(years.toFixed(4)).toString();
}

// Pick readable grid intervals while preserving the exact times used for the traces.
function layoutChart() {
  const width = chart.clientWidth;
  const height = chart.clientHeight;
  if (!width || !height) return;

  chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const left = 49;
  const right = width - 23;
  const top = 24;
  const bottom = height - 26;
  const total = duration / displayScale;
  const targetIntervals = width < 320 ? 5 : 6;
  const roughStep = (total || 1) / targetIntervals;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const step = [1, 2, 2.5, 5, 10].map(value => value * magnitude)
    .find(value => value >= roughStep);
  const intervals = Math.ceil(total / step);
  const limit = intervals * step || 1;
  const x = time => left + (right - left) * time / limit;
  const y = time => bottom - (bottom - top) * time / limit;
  chartLayout = { x, y };

  const xTicks = document.getElementById("x-ticks");
  const yTicks = document.getElementById("y-ticks");
  xTicks.replaceChildren();
  yTicks.replaceChildren();
  const gridLines = [];
  for (let tick = 0; tick <= intervals; tick++) {
    const value = tick * step;
    const tickX = x(value);
    const tickY = y(value);
    const label = tickFormat.format(value);
    addChartTick(xTicks, label, tickX, bottom + 19);
    addChartTick(yTicks, label, left - 9, tickY + 4);
    if (tick > 0) gridLines.push(`M${left} ${tickY}H${right} M${tickX} ${top}V${bottom}`);
  }
  document.getElementById("chart-grid").setAttribute("d", gridLines.join(" "));
  document.getElementById("chart-axes").setAttribute("d", `M${left} ${top}V${bottom}H${right}`);

  const turnaround = document.getElementById("chart-turnaround");
  turnaround.setAttribute("visibility", speed > 0 ? "visible" : "hidden");
  if (speed > 0) {
    const midpoint = x(total / 2);
    const line = turnaround.querySelector("line");
    line.setAttribute("x1", midpoint);
    line.setAttribute("x2", midpoint);
    line.setAttribute("y1", top);
    line.setAttribute("y2", bottom);
    const label = turnaround.querySelector("text");
    label.setAttribute("x", midpoint);
    label.setAttribute("y", top - 7);
  }
}

function addChartTick(group, label, x, y) {
  const text = document.createElementNS(chart.namespaceURI, "text");
  text.textContent = label;
  text.setAttribute("x", x);
  text.setAttribute("y", y);
  group.appendChild(text);
}

function drawClockTraces(travelerYears) {
  const ageDifference = earthTime - travelerYears;
  const readings = [earthTime, travelerYears, ageDifference].map(time => time / displayScale);
  const [earth, traveler, difference] = readings;
  // Indicate when subtracting the displayed, rounded operands gives a different last digit.
  const roundedDigits = time => Math.round(time * 10_000);
  const operator = roundedDigits(earth) - roundedDigits(traveler) === roundedDigits(difference)
    ? "=" : "≈";
  differenceEquation.textContent = `${equationFormat.format(earth)} − ${equationFormat.format(traveler)} ${operator} ${equationFormat.format(difference)} ${clockUnit}`;

  if (!chartLayout) return;
  const { x, y } = chartLayout;
  const currentX = x(earth);
  const origin = `M${x(0)} ${y(0)}`;
  clockTraces.forEach(({ path, point }, index) => {
    const currentY = y(readings[index]);
    path.setAttribute("d", `${origin}L${currentX} ${currentY}`);
    point.setAttribute("cx", currentX);
    point.setAttribute("cy", currentY);
  });
}

// Update the ship, clocks, and graph using the same Earth-frame time.
function render() {
  const shipTime = travelerTime(earthTime, speed);
  const progress = duration > 0 ? earthTime / duration : 0;
  const finished = duration > 0 && earthTime >= duration;

  earthClock.textContent = (earthTime / displayScale).toFixed(2);
  shipClock.textContent = (shipTime / displayScale).toFixed(2);

  // The schematic route spans this trip's Earth-frame turnaround distance.
  const distanceFraction = 2 * Math.min(progress, 1 - progress);
  const moving = speed > 0;
  const shipX = moving ? routeStartX + (routeEndX - routeStartX) * distanceFraction : routeStartX;
  const direction = progress < 0.5 || !moving ? 1 : -1;
  ship.setAttribute("transform", `translate(${shipX} ${routeY}) scale(${direction} 1)`);

  const distance = turnaroundDistance() * distanceFraction / displayScale;
  const distanceUnit = millerTrip ? "billion ly" : "ly";
  const visibleDistance = distance.toFixed(2) + " " + distanceUnit;
  if (shipDistance.textContent !== visibleDistance) {
    shipDistance.textContent = visibleDistance;
    const routeDescription = moving
      ? `Spaceship is ${visibleDistance} from Earth on the route to ${millerTrip ? millerName : customName} and back.`
      : "The spaceship stays at Earth at zero speed.";
    route.setAttribute("aria-label", routeDescription);
  }

  drawClockTraces(shipTime);

  let status = progress < 0.5 ? "Outbound" : "Inbound";
  if (!running) status += " (paused)";
  if (duration === 0 || (speed === 0 && running)) status = "At rest";
  if (earthTime === 0 && !running && duration > 0) status = "Ready";
  if (speed === 0 && earthTime > 0 && !running) status = "At rest (paused)";
  if (finished) status = "Reunion";
  if (phase.textContent !== status) phase.textContent = status;
  playButton.disabled = running || finished || duration === 0;
  document.dispatchEvent(new Event("trip-time-update"));
}

function stopPlayback() {
  cancelAnimationFrame(animationId);
  running = false;
  previousTimestamp = null;
}

function animate(timestamp) {
  if (!running) return;
  const seconds = previousTimestamp === null ? 0 : (timestamp - previousTimestamp) / 1000;
  previousTimestamp = timestamp;
  earthTime = Math.min(duration, earthTime + seconds * duration / playbackSeconds);
  if (earthTime >= duration) stopPlayback();
  render();
  if (running) animationId = requestAnimationFrame(animate);
}

// Read the settings and update everything that stays fixed during a trip.
function resetTrip() {
  stopPlayback();
  earthTime = 0;
  speed = Number(speedInput.value);
  millerTrip = destinationInput.value === "miller";
  // With speed in units of c, a distance in light-years divided by speed gives years.
  duration = millerTrip
    ? (speed > 0 ? 2 * millerDistance / speed : 0)
    : Number(durationInput.value);
  displayScale = millerTrip ? billion : 1;
  clockUnit = millerTrip ? "billion yr" : "yr";
  const axisUnit = millerTrip ? "billion years" : "years";
  const displayedDuration = duration / displayScale;

  document.getElementById("fixed-duration").hidden = !millerTrip;
  document.getElementById("custom-duration").hidden = millerTrip;
  document.getElementById("miller-duration").textContent = duration > 0
    ? formatYears(displayedDuration) + " billion years"
    : "Unreachable at 0 c";
  document.getElementById("earth-axis-title").textContent = `Earth-frame time (${axisUnit})`;
  document.getElementById("clock-axis-title").textContent = `Time (${axisUnit})`;
  for (const unit of document.querySelectorAll(".clock-unit, .worked-unit")) {
    unit.textContent = clockUnit;
  }

  document.getElementById("speed-value").textContent = speed.toFixed(2) + " c";
  document.getElementById("duration-value").textContent = durationInput.value + " yr";
  speedInput.setAttribute("aria-valuetext", speed.toFixed(2) + " times the speed of light");
  durationInput.setAttribute("aria-valuetext", durationInput.value + " Earth-years");
  flightView.toggleAttribute("data-at-rest", speed === 0);
  const destinationName = document.getElementById("destination-name");
  destinationName.textContent = millerTrip ? millerName : customName;
  destinationName.hidden = !millerTrip && speed === 0;
  let distanceLabel = "Turnaround · " + turnaroundDistance().toFixed(2) + " light-years away";
  if (speed === 0) distanceLabel = "Ship stays at Earth";
  if (millerTrip) distanceLabel = "Turnaround · 10 billion light-years away";
  document.getElementById("distance").textContent = distanceLabel;
  route.setAttribute("aria-label", speed === 0
    ? "The spaceship stays at Earth at zero speed."
    : "Spaceship at Earth, ready for departure.");

  layoutChart();
  document.getElementById("plot-note").textContent = duration === 0
    ? "Choose a speed above zero to plot the trip to Miller’s planet."
    : speed === 0 ? "At zero speed the twins’ clock traces overlap and the age difference stays at zero."
      : "The age difference grows at a steady rate on both legs because the ship’s speed has the same magnitude.";

  updateReunion(displayedDuration);
  render();
}

function updateReunion(displayedDuration) {
  const result = document.getElementById("result");
  const workedCaption = document.getElementById("worked-caption");
  const workedEquation = document.getElementById("worked-equation");
  workedCaption.hidden = duration === 0;
  // MathML is outside the HTML namespace, so set its display directly.
  workedEquation.style.display = duration === 0 ? "none" : "";

  if (duration === 0) {
    result.textContent = "At 0 c the ship stays on Earth. Choose a positive speed or select Custom trip.";
    return;
  }

  const finalShipTime = travelerTime(duration, speed) / displayScale;
  const ageDifference = displayedDuration - finalShipTime;
  result.textContent = `Earth twin: ${formatYears(displayedDuration)} ${clockUnit}. ` +
    `Traveling twin: ${formatYears(finalShipTime)} ${clockUnit}. ` +
    (speed === 0 ? "Both twins age equally." :
      `The traveler ages ${formatYears(ageDifference)} ${clockUnit} less.`);
  const roundedTime = formatYears(finalShipTime);
  const roundedDuration = formatYears(displayedDuration);
  const exact = Math.abs(Number(roundedTime) - finalShipTime) < 1e-12 &&
    Math.abs(Number(roundedDuration) - displayedDuration) < 1e-12;
  const texUnit = millerTrip ? String.raw`	ext{billion yr}` : String.raw`\mathrm{yr}`;
  document.getElementById("worked-years").textContent = roundedDuration;
  document.getElementById("worked-speed").textContent = speed.toFixed(2);
  document.getElementById("worked-result").textContent = roundedTime;
  document.getElementById("worked-equality").textContent = exact ? "=" : "≈";
  document.getElementById("worked-tex").textContent =
    String.raw`\Delta t_0 = (${roundedDuration}\,${texUnit})\sqrt{1-${speed.toFixed(2)}^2} ${exact ? "=" : "\approx"} ${roundedTime}\,${texUnit}`;
}

playButton.addEventListener("click", function () {
  if (running || earthTime >= duration) return;
  running = true;
  render();
  animationId = requestAnimationFrame(animate);
});

document.getElementById("restart").addEventListener("click", resetTrip);
speedInput.addEventListener("input", resetTrip);
durationInput.addEventListener("input", resetTrip);
destinationInput.addEventListener("change", resetTrip);

// Do not advance the trip while the browser tab is hidden.
document.addEventListener("visibilitychange", function () {
  if (document.hidden && running) {
    stopPlayback();
    render();
  }
});

resetTrip();
new ResizeObserver(() => {
  layoutChart();
  drawClockTraces(travelerTime(earthTime, speed));
}).observe(chart);
