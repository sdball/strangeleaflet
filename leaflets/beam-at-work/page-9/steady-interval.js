// <steady-interval>: how a steady interval differs from setInterval, drawn
// rather than listed. Two real runs of a 100 ms ticker with fib(40) on the
// main thread, on one time axis with a faint line wherever a tick is due:
// - setInterval: page 1's ticker.mjs, ticker A (busy loop 350–1359 ms):
//   101, 202, 303, then 1359, 1460, 1561, 1663;
// - the steady interval: fixed.mjs main (busy loop 351–1346 ms): 101, 200,
//   300, ticks 4 to 13 at 1346–1347, then 1401, 1500, 1600.
// Numbered marks point at the moments the list under the diagram explains.
//
// It holds a static fallback (the steady interval's code and the run's
// output: what feed readers and no-JS visitors see) and replaces it with the
// diagram once this module runs, keeping the code and output in a <details>.

import { renderTimeline } from "../tick-timeline.js";

const at = (...times) => times.map((t) => ({ at: t, late: false }));
const late = (t, n) => Array.from({ length: n }, () => ({ at: t, late: true }));

const GROUPS = [
  {
    title: "setInterval",
    lanes: [{
      zones: [[350, 1359]],
      ticks: [...at(101, 202, 303), ...late(1359, 1), ...at(1460, 1561, 1663)],
      marks: [{ at: 1359, n: 1 }, { at: 1460, n: 2 }],
    }],
  },
  {
    title: "A steady interval",
    lanes: [{
      zones: [[351, 1346]],
      ticks: [...at(101, 200, 300), ...late(1347, 10), ...at(1401, 1500, 1600)],
      marks: [{ at: 1347, n: 3 }, { at: 1500, n: 4 }],
    }],
  },
];

document.head.insertAdjacentHTML("beforeend", `<style>
  steady-interval .steps {
    margin: .6rem 0 0;
    padding-left: 0;
    list-style: none;
    font-size: .9rem;
  }
  steady-interval .steps li {
    display: grid;
    grid-template-columns: 1.4rem 1fr;
    gap: .4rem;
    margin-top: .35rem;
  }
  steady-interval .steps .n {
    width: 1rem;
    height: 1rem;
    margin-top: .2rem;
    font-family: var(--type);
    font-size: .7rem;
    font-weight: 700;
    line-height: 1rem;
    text-align: center;
    color: var(--bg);
    background: var(--brass);
    border-radius: 50%;
  }
  steady-interval .source {
    margin: .6rem 0 0;
    font-size: .85rem;
    color: var(--muted);
  }
</style>`);

customElements.define("steady-interval", class extends HTMLElement {
  connectedCallback() {
    if (this.started) return;
    this.started = true;

    const kept = document.createElement("details");
    kept.innerHTML = `<summary>The code and its output</summary>`;
    for (const node of [...this.childNodes]) kept.append(node);

    this.classList.add("tick-timeline");
    this.innerHTML = `
      ${renderTimeline(GROUPS, { beat: 100, end: 1700 })}
      <ol class="steps">
        <li><span class="n" aria-hidden="true">1</span><span><b>setInterval</b>: its timer couldn't fire while the busy loop ran. When it could, it ran one late tick for the ten that came due, and skipped the other nine.</span></li>
        <li><span class="n" aria-hidden="true">2</span><span>It counted the next tick from when the late one ran, so it came 100 ms after it, at 1460 ms. Every tick after that is on the new beat, about 60 ms off the old one.</span></li>
        <li><span class="n" aria-hidden="true">3</span><span><b>A steady interval</b> is a <code>setTimeout</code> that's set again after every tick. Tick <i>n</i> is due at the start time plus <i>n</i> × 100 ms. When its timer finally fired, a loop ran every tick that was due by then, ticks 4 to 13, late.</span></li>
        <li><span class="n" aria-hidden="true">4</span><span>Then it set its <code>setTimeout</code> for when tick 14 was due, counted from the start, not from now. Its ticks came back on the old beat: 1401, 1500, and 1600 ms.</span></li>
      </ol>
      <p class="source">From the runs: page 1's <a href="../page-1/ticker.mjs">ticker.mjs</a> (ticker A) and <a href="fixed.mjs">fixed.mjs</a> main.</p>`;
    this.append(kept);
  }
});
