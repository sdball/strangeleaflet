// <tick-timeline>: a ticker run drawn as a timeline, from the run's own
// output. Put one or more ```text blocks of output inside the element; each
// becomes a strip (or, for a block of interval rows, a strip per row) on one
// shared time axis, with the busy loop shaded and every tick a mark: late
// ones in red, and late ones that came at the same moment as one mark with
// ×N above it. The output stays on the page, under the diagram, in a
// <details>, so the diagram never stands in for it.
//
// Two formats of output are read, the ones nif.exs and fixed.mjs print:
//    351 ms  busy loop starts            (and "busy loop ends")
//   2496 ms  tick 4 (24 due)             (late when it came due during a busy
//                                         loop, at n × beat, and ran after it)
// and
//   busy loops: 501–588 ms, 1001–1411 ms
//   A  103 201 302 ...                   (late when it came as a busy loop ended)
// Anything else in a block is left out of the drawing.
//
// Attributes: labels="First block's title|Second block's|...", and beat="100"
// (the ticker's period, from the start) to draw a faint line wherever a tick
// is due.
//
// renderTimeline() is exported so a page's own diagram can draw lanes it
// builds itself, with numbered marks to explain them.

const AXIS_STEP = 500; // ms between the axis's labels

document.head.insertAdjacentHTML("beforeend", `<style>
  :is(tick-timeline, steady-interval):defined {
    display: block;
    margin: 1.75rem 0;
    padding: 1rem;
    border: 1.5px solid var(--line);
    border-radius: var(--radius);
    background: var(--bg);
  }
  .tick-timeline .group + .group {
    margin-top: .9rem;
  }
  .tick-timeline .group-title {
    margin: 0;
    font-family: var(--type);
    font-size: .95rem;
    font-weight: 700;
  }
  .tick-timeline .row {
    display: grid;
    grid-template-columns: var(--names, 0) 1fr;
    align-items: end;
  }
  .tick-timeline .row-name {
    font-family: var(--type);
    font-size: .85rem;
    font-weight: 700;
    line-height: 1.3rem;
  }
  /* Room above each strip for the ×N and numbered marks */
  .tick-timeline .band {
    position: relative;
    padding-top: 1.1rem;
  }
  .tick-timeline .strip {
    position: relative;
    height: 1.3rem;
    background: var(--code-bg);
    border-radius: 2px;
  }
  .tick-timeline .strip.beat {
    background-image: repeating-linear-gradient(to right,
      color-mix(in srgb, var(--muted) 35%, transparent) 0 1px,
      transparent 1px var(--beat));
  }
  .tick-timeline .busy-zone {
    position: absolute;
    top: 0;
    bottom: 0;
    background: color-mix(in srgb, var(--brass) 30%, transparent);
  }
  .tick-timeline .tick {
    position: absolute;
    top: 15%;
    bottom: 15%;
    width: 2px;
    margin-left: -1px;
    background: var(--ink);
  }
  .tick-timeline .tick.late {
    top: 0;
    bottom: 0;
    background: var(--code-error);
  }
  .tick-timeline .above {
    position: absolute;
    top: 0;
    transform: translateX(-50%);
    font-family: var(--type);
    font-size: .7rem;
    line-height: 1.1rem;
    font-weight: 700;
    white-space: nowrap;
  }
  .tick-timeline .bunch {
    color: var(--code-error);
  }
  .tick-timeline .mark {
    top: .05rem;
    width: 1rem;
    height: 1rem;
    line-height: 1rem;
    text-align: center;
    color: var(--bg);
    background: var(--brass);
    border-radius: 50%;
  }
  .tick-timeline .under {
    position: relative;
    height: 1.1rem;
  }
  .tick-timeline .axis {
    position: relative;
    height: 1.1rem;
    margin-top: .2rem;
    font-family: var(--type);
    font-size: .7rem;
    color: var(--muted);
  }
  .tick-timeline .axis span {
    position: absolute;
    transform: translateX(-50%);
    white-space: nowrap;
  }
  .tick-timeline .axis span:first-child {
    transform: none;
  }
  .tick-timeline .axis-row {
    display: grid;
    grid-template-columns: var(--names, 0) 1fr;
  }
  .tick-timeline .key {
    display: flex;
    flex-wrap: wrap;
    gap: .25rem 1rem;
    margin: .6rem 0 0;
    font-family: var(--type);
    font-size: .8rem;
    color: var(--muted);
  }
  .tick-timeline .key span::before {
    content: "";
    display: inline-block;
    width: .8rem;
    height: .7rem;
    margin-right: .3rem;
    vertical-align: -.05rem;
    background: var(--swatch);
    border-radius: 2px;
  }
  .tick-timeline details {
    margin-top: .6rem;
    font-size: .9rem;
  }
  .tick-timeline summary {
    min-height: 40px;
    display: flex;
    align-items: center;
    font-family: var(--type);
    cursor: pointer;
  }
  .tick-timeline summary::before {
    content: "▸";
    margin-right: .4rem;
  }
  .tick-timeline details[open] summary::before {
    content: "▾";
  }
  .tick-timeline summary::-webkit-details-marker {
    display: none;
  }
  .tick-timeline summary { list-style: none; }
  .tick-timeline summary:focus-visible {
    outline: 2px solid var(--link);
    outline-offset: 2px;
  }
</style>`);

const pct = (at, end) => `${((at / end) * 100).toFixed(2)}%`;

// One block of output as lanes: [{ name?, ticks: [{ at, late }], zones: [[from, to]] }]
export function parseRun(text, beat = 100) {
  const lines = text.split("\n");
  const zones = [];
  let from = null;
  const ticks = [];
  const rows = [];
  for (const line of lines) {
    let m;
    if ((m = line.match(/^\s*(\d+) ms\s+busy loop starts/))) from = +m[1];
    else if ((m = line.match(/^\s*(\d+) ms\s+busy loop ends/)) && from !== null) {
      zones.push([from, +m[1]]);
      from = null;
    } else if ((m = line.match(/^\s*(\d+) ms\s+tick (\d+) \((\d+) due\)/))) {
      ticks.push({ at: +m[1], n: +m[2] });
    } else if ((m = line.match(/^busy loops: (.*)/))) {
      for (const r of m[1].matchAll(/(\d+)–(\d+)/g)) zones.push([+r[1], +r[2]]);
    } else if ((m = line.match(/^([A-Z])\s+([\d ]+)$/))) {
      rows.push({ name: m[1], times: m[2].trim().split(/\s+/).map(Number) });
    }
  }
  if (rows.length) {
    // A tick that came within 2 ms of a busy loop's end was waiting for it
    const late = (at) => zones.some(([, to]) => at >= to && at <= to + 2);
    return rows.map(({ name, times }) => ({ name, zones, ticks: times.map((at) => ({ at, late: late(at) })) }));
  }
  const due = (t) => t.n * beat;
  const late = (t) => zones.some(([f, to]) => due(t) >= f && due(t) < to && t.at >= to);
  return [{ zones, ticks: ticks.map((t) => ({ at: t.at, late: late(t) })) }];
}

// groups: [{ title, lanes }]; marks on a lane: [{ at, n }]
export function renderTimeline(groups, { beat = null, end = null } = {}) {
  const all = groups.flatMap((g) => g.lanes);
  const last = Math.max(...all.flatMap((l) => [...l.ticks.map((t) => t.at), ...l.zones.map(([, to]) => to)]));
  end ??= Math.ceil((last + 50) / 100) * 100;
  const named = all.some((l) => l.name);
  const x = (at) => pct(at, end);

  const strip = (lane) => {
    const parts = [];
    for (const [from, to] of lane.zones) {
      parts.push(`<span class="busy-zone" style="left:${x(from)};width:${pct(to - from, end)}"></span>`);
    }
    const bunches = new Map();
    for (const t of lane.ticks) {
      parts.push(`<span class="tick${t.late ? " late" : ""}" style="left:${x(t.at)}"></span>`);
      if (t.late) {
        // Late ticks within 2 ms of each other are one moment
        const key = [...bunches.keys()].find((k) => Math.abs(k - t.at) <= 2) ?? t.at;
        bunches.set(key, (bunches.get(key) ?? 0) + 1);
      }
    }
    const above = [];
    const below = [];
    // A ×N where a numbered mark is would collide with it, so it goes under the strip
    const marked = (at) => (lane.marks ?? []).some((m) => Math.abs(m.at - at) <= 60);
    for (const [at, n] of bunches) {
      if (n > 1) (marked(at) ? below : above).push(`<span class="above bunch" style="left:${x(at)}">×${n}</span>`);
    }
    for (const m of lane.marks ?? []) {
      above.push(`<span class="above mark" style="left:${x(m.at)}">${m.n}</span>`);
    }
    const beatStyle = beat ? ` beat" style="--beat:${pct(beat, end)}` : "";
    const under = below.length ? `<div class="under">${below.join("")}</div>` : "";
    return `<div class="band">${above.join("")}<div class="strip${beatStyle}">${parts.join("")}</div>${under}</div>`;
  };

  const marks = [];
  for (let at = 0; at <= end; at += AXIS_STEP) {
    if (at > end - AXIS_STEP / 3 && at !== 0) break; // too near the edge to label
    marks.push(at);
  }
  const axis = marks.map((at, i) => `<span style="left:${x(at)}">${at}${i === marks.length - 1 ? " ms" : ""}</span>`);

  const anyLate = all.some((l) => l.ticks.some((t) => t.late));
  const html = groups.map((g) => `
    <div class="group">
      ${g.title ? `<p class="group-title">${g.title}</p>` : ""}
      ${g.lanes.map((l) => `<div class="row"><span class="row-name">${l.name ?? ""}</span>${strip(l)}</div>`).join("")}
    </div>`).join("");
  return `
    <div aria-hidden="true" style="--names:${named ? "1.5rem" : "0"}">
      ${html}
      <div class="axis-row"><span></span><div class="axis">${axis.join("")}</div></div>
      <p class="key">
        <span style="--swatch: var(--ink)">a tick</span>
        ${anyLate ? `<span style="--swatch: var(--code-error)">a late tick</span>` : ""}
        <span style="--swatch: color-mix(in srgb, var(--brass) 30%, transparent)">the busy loop running</span>
        ${beat ? `<span style="--swatch: color-mix(in srgb, var(--muted) 35%, transparent)">when a tick is due</span>` : ""}
      </p>
    </div>`;
}

customElements.define("tick-timeline", class extends HTMLElement {
  connectedCallback() {
    if (this.started) return;
    this.started = true;
    const blocks = [...this.querySelectorAll("pre")];
    if (!blocks.length) return;
    const labels = (this.getAttribute("labels") ?? "").split("|");
    const beat = this.hasAttribute("beat") ? +this.getAttribute("beat") : null;
    const groups = blocks.map((pre, i) => ({ title: labels[i] || "", lanes: parseRun(pre.textContent, beat ?? 100) }));

    // Keep the output itself, under the diagram
    const output = document.createElement("details");
    output.innerHTML = `<summary>The output</summary>`;
    for (const node of [...this.childNodes]) output.append(node);
    this.classList.add("tick-timeline");
    this.innerHTML = renderTimeline(groups, { beat });
    this.append(output);
  }
});
