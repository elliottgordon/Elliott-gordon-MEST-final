"use strict";

(() => {
  const byId = id => document.getElementById(id);
  const initialRadius = 9;
  const startRoot = Math.sqrt(initialRadius);
  const horizonX = 88;
  const detectorX = 580;
  const detectorRadius = 15;
  const radiusScale = (detectorX - horizonX) / (detectorRadius - 1);
  const detectorClockRate = Math.sqrt(1 - 1 / detectorRadius);
  // r_s / c in seconds for a 60,000-solar-mass Schwarzschild black hole.
  const timeUnit = 2 * 6.67430e-11 * 60000 * 1.98847e30 / 299792458 ** 3;
  const horizonTime = 2 * timeUnit / 3 * (startRoot ** 3 - 1);
  const tortoise = r => r + Math.log(r - 1);
  const projection = r => horizonX + (r - 1) * radiusScale;
  const travelSpan = timeUnit * (tortoise(detectorRadius) - tortoise(initialRadius));

  // For radial free fall from rest at infinity, dr/dτ = -c / sqrt(r/r_s).
  // Integrating du/dτ = 1 / (1 - 1/y), with y = sqrt(r/r_s), gives
  // outgoing retarded time u = t - r*/c, zeroed at the first emission.
  function retardedTime(r) {
    const y = Math.sqrt(r);
    return 2 * timeUnit * ((startRoot ** 3 - y ** 3) / 3 +
      (startRoot ** 2 - r) / 2 + startRoot - y + Math.log((startRoot - 1) / (y - 1)));
  }
  function coordinateTime(r) {
    return retardedTime(r) + timeUnit * (tortoise(r) - tortoise(initialRadius));
  }
  function bisectRadius(low, high, moveLow) {
    for (let i = 0; i < 42; i++) {
      const mid = (low + high) / 2;
      if (moveLow(mid)) low = mid;
      else high = mid;
    }
    return (low + high) / 2;
  }

  const emittedWavelength = 420;
  const pulses = [];
  for (let second = 0; second < horizonTime; second++) {
    const radius = (startRoot ** 3 - 1.5 * second / timeUnit) ** (2 / 3);
    const mark = document.createElementNS("http://www.w3.org/2000/svg", "path");
    mark.setAttribute("d", "M-2 -8 Q3 0 -2 8");
    mark.setAttribute("stroke", "#e2daff");
    mark.setAttribute("stroke-width", "3");
    mark.setAttribute("fill", "none");
    byId("signal-train").append(mark);
    pulses.push({second, radius, mark, emission: coordinateTime(radius),
      arrival: retardedTime(radius) + travelSpan, wavelength: emittedWavelength * detectorClockRate / (1 - 1 / Math.sqrt(radius))});
  }

  const chart = byId("redshift-chart");
  const redshift = pulse => pulse.wavelength / emittedWavelength - 1;
  const step = Math.ceil(redshift(pulses[pulses.length - 1]) / 4);
  const axes = byId("redshift-axes");
  const redshiftLine = byId("redshift-line");
  const redshiftPoints = byId("redshift-points");
  let chartLayout;

  function addChartElement(tag, attributes, text, parent = chart) {
    const element = document.createElementNS(chart.namespaceURI, tag);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (text !== undefined) element.textContent = text;
    parent.append(element);
    return element;
  }

  function chartLabel(text, xPosition, yPosition, anchor) {
    addChartElement("text", { x: xPosition, y: yPosition, "text-anchor": anchor }, text, axes);
  }

  function layoutRedshiftChart() {
    const width = chart.clientWidth;
    const height = chart.clientHeight;
    if (!width || !height) return;
    chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
    const left = 49, right = width - 23, top = 24, bottom = height - 26;
    const x = radius => left + (initialRadius - radius) / (initialRadius - 1) * (right - left);
    const y = z => bottom - z / (4 * step) * (bottom - top);
    chartLayout = { x, y };
    axes.replaceChildren();
    for (let tick = 0; tick <= 4; tick++) {
      const radius = initialRadius - tick * (initialRadius - 1) / 4;
      const z = tick * step;
      if (tick > 0) {
        addChartElement("path", {
          d: `M${left} ${y(z)}H${right} M${x(radius)} ${top}V${bottom}`, class: "grid"
        }, undefined, axes);
      }
      chartLabel(z, left - 9, y(z) + 4, "end");
      chartLabel(radius, x(radius), bottom + 19, "middle");
    }
    addChartElement("path", { d: `M${left} ${top}V${bottom}H${right}`, class: "axis" }, undefined, axes);
  }

  function plotDetectedPulses(detected) {
    if (!chartLayout) return;
    const { x, y } = chartLayout;
    const points = pulses.slice(0, detected + 1);
    redshiftLine.setAttribute("d", points.map((pulse, index) =>
      `${index === 0 ? "M" : "L"}${x(pulse.radius)} ${y(redshift(pulse))}`).join(" "));
    redshiftPoints.replaceChildren();
    for (const pulse of points) {
      addChartElement("circle", { cx: x(pulse.radius), cy: y(redshift(pulse)), r: 3.5 },
        undefined, redshiftPoints);
    }
  }

  const duration = pulses[pulses.length - 1].arrival;
  const slider = byId("flight-time");
  const play = byId("flight-play");
  const next = byId("next-arrival");
  let elapsed = 0;
  let running = false;
  let frameId = 0;
  let lastFrame = null;
  let lastDetected = -2;

  function draw(time) {
    elapsed = Math.min(duration, Math.max(0, time));
    const radius = bisectRadius(1, initialRadius, r => coordinateTime(r) > elapsed);
    byId("falling-ship").setAttribute("transform", "translate(" + projection(radius) + " 95)");
    slider.value = String(Math.round(1000 * elapsed / duration));
    slider.setAttribute("aria-valuetext", (elapsed * detectorClockRate).toFixed(1) + " seconds on the detector clock");

    let detected = -1;
    pulses.forEach((pulse, i) => {
      const active = elapsed >= pulse.emission && elapsed < pulse.arrival;
      pulse.mark.style.display = active ? "" : "none";
      if (active) {
        const target = tortoise(pulse.radius) + (elapsed - pulse.emission) / timeUnit;
        const r = bisectRadius(pulse.radius, detectorRadius, value => tortoise(value) < target);
        pulse.mark.setAttribute("transform", "translate(" + projection(r) + " 95)");
      }
      if (elapsed >= pulse.arrival) detected = i;
    });

    const pulse = pulses[detected];
    if (detected !== lastDetected) {
      lastDetected = detected;
      plotDetectedPulses(detected);
      byId("fall-wave").textContent = pulse ? Math.round(pulse.wavelength) + " nm" : "—";
      byId("detector-flash").setAttribute("stroke", pulse && pulse.wavelength >= 780 ? "#f5bb98" : "#ff886a");
      byId("detector-flash").setAttribute("stroke-dasharray", pulse && pulse.wavelength >= 780 ? "3 3" : "none");
    }
    byId("detector-flash").setAttribute("opacity", pulse ? Math.max(0, 1 - (elapsed - pulse.arrival) / .6) : 0);
    next.disabled = elapsed >= duration;
    if (!running) play.textContent = elapsed >= duration ? "Replay approach" : elapsed > 0 ? "Resume" : "Play approach";
  }

  function pause() {
    running = false;
    cancelAnimationFrame(frameId);
    lastFrame = null;
    draw(elapsed);
  }
  function tick(timestamp) {
    const delta = lastFrame === null ? 0 : (timestamp - lastFrame) / 1000;
    lastFrame = timestamp;
    draw(elapsed + delta);
    if (elapsed >= duration) pause();
    else frameId = requestAnimationFrame(tick);
  }
  play.addEventListener("click", () => {
    if (running) return pause();
    if (elapsed >= duration) draw(0);
    running = true;
    play.textContent = "Pause";
    frameId = requestAnimationFrame(tick);
  });
  next.addEventListener("click", () => {
    pause();
    const pulse = pulses.find(item => item.arrival > elapsed);
    if (pulse) draw(pulse.arrival);
  });
  byId("flight-reset").addEventListener("click", () => { pause(); draw(0); });
  slider.addEventListener("input", () => {
    const time = Number(slider.value) * duration / 1000;
    pause();
    draw(time);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && running) pause();
  });
  layoutRedshiftChart();
  new ResizeObserver(() => {
    layoutRedshiftChart();
    plotDetectedPulses(lastDetected);
  }).observe(chart);
  draw(0);
})();
