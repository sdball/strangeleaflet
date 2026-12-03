// <node-scenes>: small looping animations of page 6's scripts, so the page
// can show what happens between nodes instead of leaning on the code. Three
// sets, picked with the scenes attribute:
//
// - scenes="nodes" (the default), nodes.exs and the prose around it:
//   connecting by name (epmd, then the cookie), the same sends to a counter
//   on a and one on b, sending to a registered name on b, output from a
//   process on b coming out in a's terminal, a third node connecting to both,
//   and a round trip inside a node next to one between nodes (2.1 µs and
//   26.9 µs in nodes.exs's run, played 200,000 times slower).
// - scenes="down", down.exs's three runs: the connection closes, b stops
//   answering (paused with kill -STOP), and b halts. What the script's
//   process gets, as messages, is listed under the nodes; the times are the
//   run's, counted from the moment something happens to b.
// - scenes="node", remote.mjs: the same three, in Node, with a socket
//   between two operating system processes and the socket's events.
//
// Nodes (or, in Node, operating system processes) are frames, with the
// processes in them as boxes. The connection between two nodes is a line
// between their frames: solid when it's up, dashed while connecting. A
// message is a dot travelling from one process to another, labelled with
// the message; replies are green, ticks are small and hollow. A monitor is a
// dashed arrow from the watcher to the watched process.
//
// The scenes follow the runs on the page (their output is the fallback) and
// the rules the page quotes. They're slowed down so they can be followed: a
// message between nodes takes microseconds, not most of a second. The
// waiting is in real time, as the clock shows, except in "There and back".
//
// It holds a static fallback (the script and its output: what feed readers
// and no-JS visitors see) and replaces it once this module runs. The scenes
// loop while the widget is on screen. A reader who prefers reduced motion
// sees each scene's end instead, with a button that plays them once, without
// the dots travelling.

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const HOP = 900; // ms a message takes from one process to another
const HOP_REDUCED = 250;
const STAGGER = 700; // ms between the scenes' starts
const HOLD = 3500; // ms the end of a scene stays up before it starts again

const B = ":b@MacBookAir";
const PID_A = "#PID&lt;0.118.0&gt;";
const PID_B = "#PID&lt;<b>19950</b>.101.0&gt;";
const DOWN = "{:DOWN, ref, :process, counter, :noconnection}";

const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
const micro = (us) => `${us.toFixed(1)} µs`;

// "Quiet checks": how many of a's checks in a row found nothing from b
const pips = (n) => `quiet ${"●".repeat(n)}${"○".repeat(4 - n)}`;

// The two side-by-side frames most scenes use: node a with the script's
// process (and sometimes more), node b with the counter
const pair = ({ a = ["script"], b = ["counter"], label = (n) => `node ${n}` } = {}) => ({
  frames: { a: { label: label("a"), boxes: a }, b: { label: label("b"), boxes: b } },
  place: { a: "1 / 1", b: "1 / 2" },
});

// One round trip from the script's process to a counter and back: the
// request, then the counter's reply, which lands in the script's mailbox
async function ask(s, counter, request, reply, { chip = reply, from = "script" } = {}) {
  await s.travel(from, counter, { label: request });
  await s.travel(counter, from, { kind: "reply", label: reply });
  if (chip) s.message(chip, "reply");
}

// The connection between a and b, made again by a send: dashed while
// connecting, then up
async function reconnect(s, { nodeup = true } = {}) {
  s.conn("a", "b", "connecting");
  await s.wait(700);
  s.conn("a", "b", "up");
  if (nodeup) s.message(`{:nodeup, ${B}}`, "up");
  await s.wait(300);
}

// The connection goes: for a moment a red dashed line, then nothing
async function cut(s, a = "a", b = "b") {
  s.conn(a, b, "cut");
  await s.wait(450);
  s.conn(a, b, null);
}

const SETS = {
  nodes: {
    key: ["conn", "setup", "msg", "reply"],
    scenes: [
      {
        title: "Connecting by name",
        frames: {
          a: { label: "node a", note: "connected to: none" },
          b: { label: "node b", note: "connected to: none", unborn: true },
        },
        boxes: { epmd: { name: "epmd", lines: ["knows: a"] } },
        place: { a: "1 / 1", b: "1 / 2", epmd: "2 / 1 / 3 / 3" },
        loose: { epmd: true },
        summary: "Node a is running, and epmd, on the same machine, knows its port. Node b starts and tells epmd its port. Node a asks epmd where b is, gets b's port, and connects to it. They check that their cookies match, and the connection is up: each is now connected to the other.",
        async play(s) {
          await s.wait(900);
          s.born("b");
          s.note("b", "starting");
          await s.wait(400);
          await s.travel("b", "epmd", { kind: "setup", label: "b's port" });
          s.set("epmd", ["knows: a, b"]);
          s.note("b", "connected to: none");
          await s.wait(500);
          await s.travel("a", "epmd", { kind: "setup", label: "where's b?" });
          await s.travel("epmd", "a", { kind: "setup", label: "b's port" });
          s.conn("a", "b", "connecting");
          await s.travel("a", "b", { kind: "setup", label: "cookie?" });
          await s.travel("b", "a", { kind: "setup", label: "cookie ✓" });
          s.conn("a", "b", "up");
          s.note("a", "connected to: b");
          s.note("b", "connected to: a");
          s.say("epmd tells a which port b is listening on, and the two connect if their cookies match.");
        },
      },
      {
        title: "Same sends, either node",
        ...pair({ a: ["script", "here"], b: ["there"] }),
        conn: { "a-b": "up" },
        boxes: {
          script: { name: "script", lines: ["sending"] },
          here: { name: "counter", lines: [PID_A, "count 0"] },
          there: { name: "counter", lines: [PID_B, "count 0"] },
        },
        mailbox: "script's mailbox:",
        summary: "A counter on node a, with the pid #PID<0.118.0>, and one on node b, with the pid #PID<19950.101.0>. The script sends each {:add, 5}, {:add, 2}, and {:get, self()}, and each sends back {:count, 7}. Only the first number of the pid, 0 for a process on this node, says which one is on b.",
        async play(s) {
          for (const [counter, pid] of [["here", PID_A], ["there", PID_B]]) {
            await s.wait(600);
            await s.travel("script", counter, { label: "{:add, 5}" });
            s.set(counter, [pid, "count 5"]);
            await s.travel("script", counter, { label: "{:add, 2}" });
            s.set(counter, [pid, "count 7"]);
            await ask(s, counter, "{:get, self()}", "{:count, 7}");
          }
          s.say("The same sends get the same answers. Only the pid's first number, <b>19950</b> and not 0, says the second counter is on b.");
        },
      },
      {
        title: "Sending to a name",
        ...pair({ a: ["script"], b: ["names", "there"] }),
        conn: { "a-b": "up" },
        boxes: {
          script: { name: "script", lines: ["sends to", "{:counter, b}"] },
          there: { name: "counter", lines: [PID_B, "count 7"] },
          names: { name: "b's names", lines: [":counter →", PID_B] },
        },
        summary: "The counter on node b is registered there as :counter. Node a doesn't know that name, so the script sends {:add, 10} to {:counter, b}: the name and the node. Node b looks the name up and delivers it to the counter, which counts to 17.",
        async play(s) {
          await s.wait(900);
          await s.travel("script", "names", { label: "{:add, 10}" });
          s.flash("names");
          await s.wait(300);
          await s.travel("names", "there", { label: "{:add, 10}" });
          s.set("there", [PID_B, "count 17"]);
          s.say("A name is only known on its own node, so the send names the node too. b looks the name up.");
        },
      },
      {
        title: "Output comes home",
        ...pair({ a: ["script", "gl"], b: ["hello"] }),
        conn: { "a-b": "up" },
        boxes: {
          script: { name: "script", lines: ["group leader: a's"] },
          gl: { name: "group leader", lines: ["a's terminal"] },
          hello: { name: "hello", lines: ["group leader: a's"], unborn: true },
        },
        mailbox: "a's terminal:",
        summary: "The script starts a process on node b that prints a line. It was started from a, so its group leader, where its output goes, is a's. The line travels back to a's group leader and comes out in a's terminal: hello from a process on b@MacBookAir.",
        async play(s) {
          await s.wait(900);
          await s.travel("script", "b", { kind: "setup", label: "spawn" });
          s.born("hello");
          await s.wait(700);
          await s.travel("hello", "gl", { label: "hello from…" });
          s.message("hello from a process on b@MacBookAir");
          s.set("hello", ["finished"]);
          s.dead("hello");
          s.say("It ran on b, but it was started from a, so it has a's group leader, and its output comes out in a's terminal.");
        },
      },
      {
        title: "A third node",
        frames: {
          a: { label: "node a", note: "connected to: b" },
          b: { label: "node b", note: "connected to: a" },
          c: { label: "node c", note: "connected to: none", unborn: true, center: true },
        },
        place: { a: "1 / 1", b: "1 / 2", c: "2 / 1 / 3 / 3" },
        conn: { "a-b": "up" },
        summary: "Nodes a and b are connected. Node c starts and connects to a. Then c connects to b by itself, and every node is connected to every other one.",
        async play(s) {
          await s.wait(900);
          s.born("c");
          await s.wait(500);
          s.conn("a", "c", "connecting");
          await s.wait(800);
          s.conn("a", "c", "up");
          s.note("a", "connected to: b, c");
          s.note("c", "connected to: a");
          await s.wait(1000);
          s.conn("b", "c", "connecting");
          await s.wait(800);
          s.conn("b", "c", "up");
          s.note("b", "connected to: a, c");
          s.note("c", "connected to: a, b");
          s.say("c connected to a, and then to b by itself. Connections are transitive, so every node ends up connected to every other.");
        },
      },
      {
        title: "There and back",
        ...pair({ a: ["script", "here"], b: ["there"] }),
        conn: { "a-b": "up" },
        boxes: {
          script: { name: "script", lines: ["asking both"] },
          here: { name: "counter", lines: ["copied", "round trips 0"] },
          there: { name: "counter", lines: ["encoded, by TCP", "round trips 0"] },
        },
        clock: micro(0),
        summary: "The script asks the counter on a and the counter on b for their counts, over and over, 200,000 times slower than in nodes.exs. In 26.9 µs, the time one message takes to get to b's counter and back, twelve get to a's counter and back, at 2.1 µs each. Inside a node a message is copied; between nodes it's encoded into bytes, sent over TCP, and decoded.",
        async play(s) {
          const SLOW = 200; // real ms per µs
          const local = 2.1;
          const remote = 26.9;
          await s.wait(600);
          let n = 0;
          await Promise.all([
            s.pass(remote, { rate: 1 / SLOW, format: micro }),
            (async () => {
              while ((n + 1) * local <= remote) {
                await s.travel("script", "here", { duration: (local / 2) * SLOW, small: true });
                await s.travel("here", "script", { kind: "reply", duration: (local / 2) * SLOW, small: true });
                n += 1;
                s.set("here", ["copied", `round trips ${n}`]);
              }
            })(),
            (async () => {
              await s.travel("script", "there", { label: "bytes", duration: (remote / 2) * SLOW });
              await s.travel("there", "script", { kind: "reply", label: "bytes", duration: (remote / 2) * SLOW });
              s.set("there", ["encoded, by TCP", "round trips 1"]);
            })(),
          ]);
          s.say("One round trip to b, 26.9 µs, takes as long as twelve inside a, at 2.1 µs each.");
        },
      },
    ],
  },

  down: {
    key: ["conn", "monitor", "msg", "reply", "tick"],
    scenes: [
      {
        title: "The connection closes",
        ...pair(),
        conn: { "a-b": "up" },
        monitors: [["script", "counter"]],
        boxes: {
          script: { name: "script", lines: ["watching counter", ""] },
          counter: { name: "counter", lines: ["count 5", "running"] },
        },
        clock: seconds(0),
        mailbox: "script's mailbox:",
        summary: "The script on node a monitors the counter on node b, which is at 5. The connection between the nodes closes. At once, the script gets a :DOWN message with the reason :noconnection, and :nodedown, and its monitor is gone. But the counter is still running. A second later the script asks it for its count: a connects to b again by itself, the script gets :nodeup, and the counter answers 5.",
        async play(s) {
          await s.wait(1200);
          s.set("script", ["disconnects b", ""]);
          await cut(s);
          s.unmonitor("script", "counter");
          s.message(DOWN, "down");
          s.message(`{:nodedown, ${B}}`, "down");
          s.set("script", ["not monitoring", ""]);
          await s.pass(1000);
          s.set("script", ["asks for count", ""]);
          await reconnect(s);
          await ask(s, "counter", "{:get, self()}", "{:count, 5}");
          s.say("The monitor said <code>:noconnection</code>, but the counter was still running, at 5. The next send connected again by itself. The monitor didn't come back.");
        },
      },
      {
        title: "b stops answering",
        ...pair(),
        conn: { "a-b": "up" },
        monitors: [["script", "counter"]],
        boxes: {
          script: { name: "script", lines: ["watching counter", pips(0)] },
          counter: { name: "counter", lines: ["count 5", "unread 0"] },
        },
        clock: seconds(0),
        mailbox: "script's mailbox:",
        summary: "The nodes send each other a tick each second while there's nothing else to send. Then node b is paused, and the script sends {:add, 1} twice: both reach b and wait there, unread. Nothing comes back from b, and after four checks in a row with nothing, 4.7 s after b was paused, a gives up on it: an error, :DOWN with :noconnection, and :nodedown. Then b carries on. It reads both messages, and when the script asks, a connects again and the counter answers 7.",
        async play(s) {
          await s.wait(500);
          for (let i = 0; i < 2; i++) {
            await Promise.all([s.travel("a", "b", { kind: "tick" }), s.travel("b", "a", { kind: "tick" })]);
            await s.wait(300);
          }
          s.frame("b", "paused", "node b, paused");
          for (let n = 1; n <= 2; n++) {
            await s.travel("script", "counter", { label: "{:add, 1}" });
            s.set("counter", ["count 5", `unread ${n}`]);
          }
          await s.pass(700);
          for (let quiet = 1; quiet <= 4; quiet++) {
            await s.pass(1000);
            s.set("script", ["watching counter", pips(quiet)]);
            if (quiet < 4) s.travel("a", "b", { kind: "tick" }).catch(() => {});
          }
          s.message(`[error] Node ${B} not responding`, "error");
          await cut(s);
          s.unmonitor("script", "counter");
          s.message(DOWN, "down");
          s.message(`{:nodedown, ${B}}`, "down");
          s.set("script", ["gave up on b", pips(4)]);
          await s.pass(1300);
          s.frame("b", "", "node b");
          for (const n of [6, 7]) {
            await s.wait(450);
            s.set("counter", [`count ${n}`, `unread ${7 - n}`]);
          }
          await s.wait(400);
          s.set("script", ["asks for count", ""]);
          await reconnect(s);
          await ask(s, "counter", "{:get, self()}", "{:count, 7}");
          s.say("a gave up on b after 4.7 s of silence. But b was only paused: when it carried on, it read both messages and counted to 7.");
        },
      },
      {
        title: "b halts",
        ...pair(),
        conn: { "a-b": "up" },
        monitors: [["script", "counter"]],
        boxes: {
          script: { name: "script", lines: ["watching counter", ""] },
          counter: { name: "counter", lines: ["count 7", "running"] },
        },
        clock: seconds(0),
        mailbox: "script's mailbox:",
        summary: "The script on node a monitors the counter on node b. Node b halts, and its operating system closes its connections, so a hears at once: :DOWN with :noconnection, and :nodedown. A second later the script asks the counter for its count. The message goes nowhere, without an error, and nothing comes back.",
        async play(s) {
          await s.wait(1200);
          s.frame("b", "halted", "node b, halted");
          s.set("counter", ["gone", ""]);
          s.dead("counter");
          await cut(s);
          s.unmonitor("script", "counter");
          s.message(DOWN, "down");
          s.message(`{:nodedown, ${B}}`, "down");
          s.set("script", ["not monitoring", ""]);
          await s.pass(1000);
          s.set("script", ["asks for count", ""]);
          await s.travel("script", "counter", { label: "{:get, self()}", fizzle: true });
          await s.pass(3000);
          s.say("b's operating system closed the connection, so a heard at once. The send afterwards went nowhere, without an error.");
        },
      },
    ],
  },

  node: {
    key: ["socket", "msg", "reply"],
    scenes: [
      {
        title: "The connection closes",
        ...pair({ a: ["main"], b: ["counter"], label: (n) => `process ${n}` }),
        conn: { "a-b": "up" },
        boxes: {
          main: { name: "main", lines: ["socket open"] },
          counter: { name: "counter", lines: ["count 5"] },
        },
        clock: seconds(0),
        mailbox: "events on a's socket:",
        summary: "Process a has a socket open to the counter in process b, which is at 5. Process a closes the socket, and gets a 'close' event at once. A second later it opens a new socket and sends { get: true }, and the counter answers {\"count\":5}.",
        async play(s) {
          await s.wait(1200);
          s.set("main", ["socket.destroy()"]);
          await cut(s);
          s.message("'close'", "down");
          s.set("main", ["socket closed"]);
          await s.pass(1000);
          s.set("main", ["new socket"]);
          await reconnect(s, { nodeup: false });
          s.set("main", ["socket open"]);
          await ask(s, "counter", "{ get: true }", '{"count":5}', { chip: `'data': {"count":5}`, from: "main" });
          s.say("Node said <code>'close'</code> at once, just as the BEAM did. Over a new socket, the counter answered 5.");
        },
      },
      {
        title: "b stops answering",
        ...pair({ a: ["main"], b: ["counter"], label: (n) => `process ${n}` }),
        conn: { "a-b": "up" },
        boxes: {
          main: { name: "main", lines: ["socket open", ""] },
          counter: { name: "counter", lines: ["count 5", "unread 0"] },
        },
        clock: seconds(0),
        mailbox: "events on a's socket:",
        summary: "Process b is paused, and process a sends { add: 1 } twice: both reach b and wait there, unread. For 6 seconds nothing happens: no event, and the socket stays open. Then b carries on, reads both messages, and when a asks, the counter answers {\"count\":7}.",
        async play(s) {
          await s.wait(900);
          s.frame("b", "paused", "process b, paused");
          for (let n = 1; n <= 2; n++) {
            await s.travel("main", "counter", { label: "{ add: 1 }" });
            s.set("counter", ["count 5", `unread ${n}`]);
          }
          s.set("main", ["socket open", "no events"]);
          await s.pass(6000);
          s.frame("b", "", "process b");
          for (const n of [6, 7]) {
            await s.wait(450);
            s.set("counter", [`count ${n}`, `unread ${7 - n}`]);
          }
          await s.wait(400);
          s.set("main", ["socket open", ""]);
          await ask(s, "counter", "{ get: true }", '{"count":7}', { chip: `'data': {"count":7}`, from: "main" });
          s.say("For 6 seconds, nothing: no event, and the socket stayed open. Without a timeout of its own, a would have waited forever.");
        },
      },
      {
        title: "b exits",
        ...pair({ a: ["main"], b: ["counter"], label: (n) => `process ${n}` }),
        conn: { "a-b": "up" },
        boxes: {
          main: { name: "main", lines: ["socket open"] },
          counter: { name: "counter", lines: ["count 7"] },
        },
        clock: seconds(0),
        mailbox: "events on a's socket:",
        summary: "Process a tells the counter's process to exit. Its operating system closes the socket, and a gets a 'close' event at once. A second later a sends { get: true }. It goes nowhere, and nothing comes back.",
        async play(s) {
          await s.wait(900);
          await s.travel("main", "counter", { label: "{ exit: true }" });
          s.frame("b", "halted", "process b, exited");
          s.set("counter", ["gone"]);
          s.dead("counter");
          await cut(s);
          s.message("'close'", "down");
          s.set("main", ["socket closed"]);
          await s.pass(1000);
          await s.travel("main", "counter", { label: "{ get: true }", fizzle: true });
          await s.pass(3000);
          s.say("The operating system closed the socket, and Node said <code>'close'</code> at once. The send afterwards went nowhere.");
        },
      },
    ],
  },
};

const KEY = {
  conn: `<span><i class="conn-line"></i>connection</span>`,
  socket: `<span><i class="conn-line"></i>socket</span>`,
  monitor: `<span><i class="monitor-line"></i>monitor</span>`,
  setup: `<span><i class="dot-key setup"></i>finding and connecting</span>`,
  msg: `<span><i class="dot-key"></i>message</span>`,
  reply: `<span><i class="dot-key reply"></i>reply</span>`,
  tick: `<span><i class="dot-key tick"></i>tick</span>`,
};

let ids = 0;

document.head.insertAdjacentHTML("beforeend", `<style>
  node-scenes:defined {
    display: grid;
    gap: 1rem;
    margin: 1.75rem 0;
    container: node-scenes / inline-size;
  }
  node-scenes .scenes {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: .75rem;
  }
  @container node-scenes (min-width: 36rem) {
    node-scenes .scenes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  node-scenes .scene {
    margin: 0;
    padding: .8rem clamp(.6rem, 3cqi, .9rem) .7rem;
    overflow: clip;
    border: 1.5px solid var(--line);
    border-radius: var(--radius);
    background: var(--bg);
    container: node-scene / inline-size;
  }
  node-scenes .head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: .5rem;
    margin: 0;
  }
  node-scenes .title {
    font-family: var(--type);
    font-weight: 700;
    font-size: .95rem;
  }
  node-scenes .clock {
    font-family: var(--code);
    font-size: .8rem;
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  node-scenes .stage {
    position: relative;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: clamp(1.8rem, 11cqi, 4rem);
    row-gap: 1.6rem;
    margin: 1.6rem 0 0;
  }
  node-scenes .lines,
  node-scenes .dots {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }
  node-scenes .lines line {
    fill: none;
    stroke: var(--ink);
    stroke-width: 3;
  }
  node-scenes .lines line.connecting {
    stroke-dasharray: 6 5;
    stroke-width: 2;
  }
  node-scenes .lines line.cut {
    stroke: var(--code-error);
    stroke-dasharray: 4 4;
    stroke-width: 2;
  }
  node-scenes .lines line.monitor {
    stroke: var(--muted);
    stroke-width: 2;
    stroke-dasharray: 5 4;
  }
  node-scenes .lines marker path {
    fill: var(--muted);
  }
  /* A node, or in Node an operating system process, around its processes */
  node-scenes .frame {
    position: relative;
    z-index: 1;
    align-self: start;
    display: grid;
    gap: .45rem;
    min-width: 0;
    padding: .3rem .3rem .35rem;
    background: var(--bg);
    border: 1.5px solid var(--muted);
    border-radius: calc(var(--radius) + 3px);
  }
  node-scenes .frame.unborn,
  node-scenes .proc.unborn {
    visibility: hidden;
  }
  node-scenes .frame.paused {
    border-color: var(--brass);
    border-style: dashed;
  }
  node-scenes .frame.halted {
    border-color: var(--code-error);
    border-style: dashed;
  }
  node-scenes .flabel,
  node-scenes .fnote {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    margin: 0;
    font-family: var(--code);
    font-size: clamp(.6rem, 3.6cqi, .78rem);
    line-height: 1.3;
    color: var(--muted);
  }
  node-scenes .flabel { font-weight: 700; }
  node-scenes .paused .flabel { color: var(--brass); }
  node-scenes .halted .flabel { color: var(--code-error); }
  /* A frame that's only a frame, with no processes drawn in it */
  node-scenes .frame.bare {
    padding-block: .55rem;
  }
  node-scenes .proc {
    position: relative;
    z-index: 1;
    align-self: start;
    display: grid;
    gap: .1rem;
    min-width: 0;
    padding: .3rem .35rem;
    color: var(--ink);
    background: var(--bg);
    border: 2px solid var(--ink);
    border-radius: var(--radius);
  }
  /* A frame alone on its row, under two others */
  node-scenes .frame.center {
    justify-self: center;
    width: calc(50% - clamp(1.8rem, 11cqi, 4rem) / 2);
  }
  node-scenes .proc.loose {
    justify-self: center;
    width: min(100%, 11rem);
  }
  node-scenes .proc.dead {
    color: var(--muted);
    border-style: dashed;
    border-color: var(--line);
  }
  node-scenes .halted .proc.dead {
    border-color: var(--code-error);
  }
  node-scenes .proc.hit {
    animation: node-scenes-hit .7s;
  }
  @keyframes node-scenes-hit {
    from { background: var(--selection); }
  }
  node-scenes .proc .name {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-family: var(--code);
    font-weight: 700;
    font-size: clamp(.68rem, 3.8cqi, .86rem);
    line-height: 1.25;
  }
  node-scenes .proc .status {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    min-height: 1.35em;
    font-family: var(--code);
    font-size: clamp(.52rem, 3.3cqi, .74rem);
    line-height: 1.35;
    color: var(--muted);
  }
  node-scenes .proc .status b {
    color: var(--brass);
  }
  node-scenes .dot {
    position: absolute;
    left: 0;
    top: 0;
    z-index: 2;
    width: 14px;
    height: 14px;
    margin: -7px 0 0 -7px;
    border-radius: 50%;
    background: var(--brass);
    box-shadow: 0 0 0 2px var(--bg);
  }
  node-scenes .dot.small {
    width: 10px;
    height: 10px;
    margin: -5px 0 0 -5px;
  }
  node-scenes .dot.reply { background: var(--code-string); }
  node-scenes .dot.setup { background: var(--link); }
  node-scenes .dot.tick {
    width: 10px;
    height: 10px;
    margin: -5px 0 0 -5px;
    background: var(--bg);
    border: 2px solid var(--muted);
  }
  node-scenes .dot span {
    position: absolute;
    bottom: 12px;
    left: 50%;
    transform: translateX(-50%);
    padding: 0 .25rem;
    font-family: var(--code);
    font-size: .7rem;
    line-height: 1.4;
    white-space: nowrap;
    color: var(--ink);
    background: var(--bg);
    border-radius: 3px;
  }
  node-scenes .mailbox {
    margin: 1.1rem 0 0;
    font-size: .85rem;
    line-height: 1.45;
    color: var(--muted);
  }
  node-scenes .mailbox code {
    display: inline-block;
    max-width: 100%;
    margin: .15rem .3rem 0 0;
    overflow-wrap: anywhere;
  }
  node-scenes .mailbox code.down,
  node-scenes .mailbox code.error { color: var(--code-error); }
  node-scenes .mailbox code.new {
    animation: node-scenes-new 1s;
  }
  @keyframes node-scenes-new {
    from { background: var(--code-mark); }
  }
  node-scenes .say {
    margin: 1.1rem 0 0;
    font-size: .92rem;
    line-height: 1.45;
    transition: opacity .3s;
  }
  node-scenes .mailbox + .say {
    margin-top: .5rem;
  }
  node-scenes .say:empty {
    opacity: 0;
  }
  node-scenes .key {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: .3rem 1.1rem;
    margin: 0;
    font-size: .85rem;
    color: var(--muted);
  }
  node-scenes .key span {
    display: inline-flex;
    align-items: center;
    gap: .4rem;
  }
  node-scenes .key i { display: inline-block; }
  node-scenes .key .conn-line { width: 1.6rem; border-top: 3px solid var(--ink); }
  node-scenes .key .monitor-line { width: 1.6rem; border-top: 2px dashed var(--muted); }
  node-scenes .key .dot-key { width: 12px; height: 12px; border-radius: 50%; background: var(--brass); }
  node-scenes .key .dot-key.reply { background: var(--code-string); }
  node-scenes .key .dot-key.setup { background: var(--link); }
  node-scenes .key .dot-key.tick { width: 10px; height: 10px; background: none; border: 2px solid var(--muted); }
  node-scenes .replay {
    justify-self: center;
    min-height: 44px;
    padding: .35rem .9rem;
    font: inherit;
    font-family: var(--type);
    font-size: .9rem;
    color: var(--ink);
    background: var(--bg);
    border: 1.5px solid var(--line);
    border-radius: var(--radius);
    cursor: pointer;
  }
  node-scenes .replay:focus-visible {
    outline: 2px solid var(--link);
    outline-offset: 2px;
  }
  node-scenes .replay:disabled {
    cursor: default;
    opacity: .45;
  }
  node-scenes [hidden] {
    display: none !important;
  }
  node-scenes code {
    font-size: .92em;
  }
  @media (prefers-reduced-motion: reduce) {
    node-scenes .proc.hit,
    node-scenes .mailbox code.new,
    node-scenes .say {
      transition: none;
      animation: none;
    }
  }
</style>`);

class Cancelled extends Error {}

// One scene: its frames and boxes, and a run of its play() that a new run,
// or the widget leaving the screen, cancels
class Scene {
  constructor(el, scene) {
    this.el = el;
    this.scene = scene;
    this.stage = el.querySelector(".stage");
    this.lines = el.querySelector(".lines");
    this.dots = el.querySelector(".dots");
    this.sayEl = el.querySelector(".say");
    this.mailboxEl = el.querySelector(".mailbox");
    this.clockEl = el.querySelector(".clock");
    this.timers = new Map(); // timeout -> its promise's reject
    this.uid = `node-scenes-${++ids}`;
    this.els = {};

    const makeBox = (id) => {
      const spec = scene.boxes[id];
      const box = document.createElement("div");
      box.className = "proc";
      box.innerHTML = `<span class="name">${spec.name}</span>${'<span class="status"></span>'.repeat(spec.rows ?? spec.lines.length)}`;
      this.els[id] = box;
      return box;
    };
    for (const [id, frame] of Object.entries(scene.frames ?? {})) {
      const el = document.createElement("div");
      el.className = "frame";
      el.dataset.base = `frame${frame.boxes?.length ? "" : " bare"}${frame.center ? " center" : ""}`;
      el.innerHTML = `<p class="flabel"></p>${frame.boxes?.length ? "" : `<p class="fnote"></p>`}`;
      for (const box of frame.boxes ?? []) el.append(makeBox(box));
      if (scene.place?.[id]) el.style.gridArea = scene.place[id];
      this.stage.insertBefore(el, this.dots);
      this.els[id] = el;
    }
    for (const id of Object.keys(scene.loose ?? {})) {
      const box = makeBox(id);
      box.classList.add("loose");
      if (scene.place?.[id]) box.style.gridArea = scene.place[id];
      this.stage.insertBefore(box, this.dots);
    }
    this.reset();
  }

  cancel() {
    for (const [t, reject] of this.timers) {
      clearTimeout(t);
      reject(new Cancelled());
    }
    this.timers.clear();
    for (const a of this.dots.getAnimations({ subtree: true })) a.cancel();
    this.dots.replaceChildren();
  }

  reset() {
    this.cancel();
    const scene = this.scene;
    this.state = {};
    for (const [id, f] of Object.entries(scene.frames ?? {})) {
      this.state[id] = { label: f.label, note: f.note ?? "", frame: f.unborn ? "unborn" : "" };
    }
    for (const [id, b] of Object.entries(scene.boxes ?? {})) {
      this.state[id] = { lines: b.lines, unborn: !!b.unborn, dead: false };
    }
    this.conns = new Map(Object.entries(scene.conn ?? {}));
    this.monitors = (scene.monitors ?? []).map(([from, to]) => `${from}-${to}`);
    this.messages = [];
    this.clock = scene.clock ?? "";
    this.elapsed = 0;
    this.sayEl.innerHTML = "";
    this.render();
  }

  // Plays the scene once; with instant, jumps to its end
  async play({ instant = false } = {}) {
    this.instant = instant;
    this.reset();
    await this.scene.play(this);
  }

  // Plays it over and over, after a delay, until cancelled
  async loop(delay) {
    try {
      await this.wait(delay);
      for (;;) {
        await this.play();
        await this.wait(HOLD);
      }
    } catch (e) {
      if (!(e instanceof Cancelled)) throw e;
    }
  }

  wait(ms) {
    if (this.instant) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.timers.delete(t);
        resolve();
      }, ms);
      this.timers.set(t, reject);
    });
  }

  // Time passing on the scene's clock: by ms (in the clock's units) over
  // ms / rate real milliseconds, with the clock counting up as it goes
  async pass(ms, { rate = 1, format = seconds } = {}) {
    const from = this.elapsed;
    const to = from + ms;
    const real = ms / rate;
    for (let done = 0; done < real; ) {
      const step = Math.min(100, real - done);
      await this.wait(step);
      done += step;
      this.elapsed = from + (ms * done) / real;
      this.setClock(format(this.elapsed));
    }
    this.elapsed = to;
    this.setClock(format(to));
  }

  setClock(text) {
    this.clock = text;
    if (this.clockEl && this.clockEl.textContent !== text) this.clockEl.textContent = text;
  }

  set(id, lines) {
    this.state[id].lines = lines;
    this.render();
  }

  note(id, text) {
    this.state[id].note = text;
    this.render();
  }

  // A frame's state ("", "paused", "halted"), and its label
  frame(id, state, label) {
    Object.assign(this.state[id], { frame: state, label });
    this.flash(id);
    this.render();
  }

  born(id) {
    const s = this.state[id];
    if ("frame" in s) s.frame = "";
    else s.unborn = false;
    this.flash(id);
    this.render();
  }

  dead(id) {
    this.state[id].dead = true;
    this.render();
  }

  // The connection between two frames: "up", "connecting", "cut", or none
  conn(a, b, state) {
    const key = this.conns.has(`${b}-${a}`) ? `${b}-${a}` : `${a}-${b}`;
    if (state) this.conns.set(key, state);
    else this.conns.delete(key);
    this.draw();
  }

  unmonitor(from, to) {
    this.monitors = this.monitors.filter((m) => m !== `${from}-${to}`);
    this.draw();
  }

  message(text, kind = "") {
    this.messages.push({ text, kind });
    this.render();
    if (!this.instant) this.mailboxEl?.querySelector("code:last-child")?.classList.add("new");
  }

  say(html) {
    this.sayEl.innerHTML = html;
  }

  flash(id) {
    if (this.instant) return;
    const el = this.els[id];
    el.classList.remove("hit");
    void el.offsetWidth;
    el.classList.add("hit");
  }

  // A dot from one frame or box to another. A fizzling one fades out
  // halfway, having gone nowhere.
  async travel(from, to, { kind = "", label = "", duration, small = false, fizzle = false } = {}) {
    if (this.instant) return;
    const hop = duration ?? (reducedMotion.matches ? HOP_REDUCED : HOP);
    if (!reducedMotion.matches) {
      const [p, q] = this.route(from, to);
      const dot = document.createElement("div");
      dot.className = `dot ${kind}${small ? " small" : ""}`;
      if (label) {
        const span = document.createElement("span");
        span.textContent = label;
        dot.append(span);
      }
      this.dots.append(dot);
      const at = (t) => `translate(${p.x + (q.x - p.x) * t}px, ${p.y + (q.y - p.y) * t}px)`;
      const frames = fizzle
        ? [{ transform: at(0), opacity: 1 }, { transform: at(0.35), opacity: 1, offset: 0.6 }, { transform: at(0.5), opacity: 0 }]
        : [{ transform: at(0) }, { transform: at(1) }];
      const anim = dot.animate(frames, { duration: hop, easing: fizzle ? "ease-out" : "ease-in-out", fill: "forwards" });
      anim.finished.then(() => dot.remove(), () => dot.remove());
    }
    await this.wait(hop);
    if (!fizzle && this.els[to]?.classList.contains("proc")) this.flash(to);
  }

  render() {
    for (const [id, s] of Object.entries(this.state)) {
      const el = this.els[id];
      if ("frame" in s) {
        el.className = `${el.dataset.base}${s.frame ? ` ${s.frame}` : ""}`;
        el.querySelector(".flabel").textContent = s.label;
        const note = el.querySelector(".fnote");
        if (note) note.textContent = s.note;
      } else {
        el.classList.toggle("unborn", s.unborn);
        el.classList.toggle("dead", s.dead);
        el.querySelectorAll(".status").forEach((line, i) => (line.innerHTML = s.lines[i] ?? ""));
      }
    }
    if (this.mailboxEl) {
      this.mailboxEl.innerHTML = `${this.scene.mailbox} ${
        this.messages.length ? this.messages.map((m) => `<code class="${m.kind}">${m.text}</code>`).join("") : "nothing yet"
      }`;
    }
    this.setClock(this.clock);
    this.draw();
  }

  // Where a frame or box is, in the stage's coordinates
  box(id) {
    const g = this.stage.getBoundingClientRect();
    const r = this.els[id].getBoundingClientRect();
    return { x: r.left - g.left + r.width / 2, y: r.top - g.top + r.height / 2, hw: r.width / 2, hh: r.height / 2, top: r.top - g.top, bottom: r.bottom - g.top };
  }

  // The point where the line from a's centre towards b's leaves a's box
  edge(a, b, gap = 0) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.min(dx ? (a.hw + gap) / Math.abs(dx) : Infinity, dy ? (a.hh + gap) / Math.abs(dy) : Infinity);
    return { x: a.x + dx * t, y: a.y + dy * t };
  }

  // The height a frame's connections leave it at: level with its first
  // process, so messages between the first processes ride along it
  anchor(id) {
    const first = this.scene.frames?.[id]?.boxes?.[0];
    return this.box(first ?? id).y;
  }

  // The ends of the line between two frames or boxes. Two frames side by
  // side are joined by a level line between their facing sides.
  route(from, to, gap = 0) {
    const a = this.box(from);
    const b = this.box(to);
    const frames = this.scene.frames ?? {};
    if (from in frames && to in frames && a.top < b.bottom && b.top < a.bottom) {
      const y = (this.anchor(from) + this.anchor(to)) / 2;
      const dir = Math.sign(b.x - a.x);
      return [{ x: a.x + dir * a.hw, y }, { x: b.x - dir * (b.hw + gap), y }];
    }
    return [this.edge(a, b), this.edge(b, a, gap)];
  }

  draw() {
    const conns = [...this.conns].map(([key, state]) => {
      const [p, q] = this.route(...key.split("-"));
      return `<line class="${state}" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`;
    });
    const monitors = this.monitors.map((key) => {
      const [p, q] = this.route(...key.split("-"), 3);
      return `<line class="monitor" x1="${p.x}" y1="${p.y - 11}" x2="${q.x}" y2="${q.y - 11}" marker-end="url(#${this.uid}-arrow)"/>`;
    });
    this.lines.innerHTML = `<defs><marker id="${this.uid}-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"/></marker></defs>${conns.join("")}${monitors.join("")}`;
  }
}

customElements.define("node-scenes", class extends HTMLElement {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    const set = SETS[this.getAttribute("scenes")] ?? SETS.nodes;

    this.innerHTML = `
      <div class="scenes">
        ${set.scenes.map((scene) => `
          <figure class="scene" role="img" aria-label="${scene.title}. ${scene.summary.replaceAll('"', "&quot;")}">
            <p class="head" aria-hidden="true"><span class="title">${scene.title}</span>${scene.clock !== undefined ? `<span class="clock"></span>` : ""}</p>
            <div class="stage" aria-hidden="true">
              <svg class="lines"></svg>
              <div class="dots"></div>
            </div>
            ${scene.mailbox ? `<p class="mailbox" aria-hidden="true"></p>` : ""}
            <p class="say" aria-hidden="true"></p>
          </figure>`).join("")}
      </div>
      <p class="key" aria-hidden="true">${set.key.map((k) => KEY[k]).join("")}</p>
      <button type="button" class="replay" hidden>Play the ${["", "", "two", "three", "four", "five", "six"][set.scenes.length]} scenes</button>`;

    const figures = [...this.querySelectorAll(".scene")];
    this.scenes = set.scenes.map((scene, i) => new Scene(figures[i], scene));

    this.replay = this.querySelector(".replay");
    this.replay.addEventListener("click", () => this.playOnce());

    // A new width can rewrap the mailbox and summary lines, so their heights
    // are measured again; other size changes only move the lines
    this.resizer = new ResizeObserver(() => {
      this.scenes.forEach((s) => s.draw());
      if (this.offsetWidth !== this.measuredWidth) this.remeasure();
    });
    this.resizer.observe(this);

    this.visible = false;
    this.observer = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.start();
    }, { threshold: 0.15 });
    this.observer.observe(this);

    this.onMotion = () => this.start();
    reducedMotion.addEventListener("change", this.onMotion);

    document.fonts?.ready.then(() => this.remeasure());
  }

  disconnectedCallback() {
    this.resizer?.disconnect();
    this.observer?.disconnect();
    reducedMotion.removeEventListener("change", this.onMotion);
    this.scenes?.forEach((s) => s.cancel());
  }

  // A card is at its tallest at the end of its scene, with every message in
  // its mailbox and its summary showing. Those heights are kept for the
  // mailbox and summary lines, so no card grows or shrinks as a scene plays.
  async measure() {
    this.measuredWidth = this.offsetWidth;
    for (const s of this.scenes) {
      s.cancel();
      for (const el of [s.mailboxEl, s.sayEl]) if (el) el.style.minHeight = "";
    }
    await Promise.all(this.scenes.map((s) => s.play({ instant: true })));
    for (const s of this.scenes) {
      for (const el of [s.mailboxEl, s.sayEl]) if (el) el.style.minHeight = `${el.getBoundingClientRect().height}px`;
    }
  }

  async remeasure() {
    const run = (this.measuring = (this.measuring ?? 0) + 1);
    await this.measure();
    if (run === this.measuring) this.start();
  }

  showEnds() {
    for (const s of this.scenes) s.play({ instant: true });
  }

  // Loops while on screen. Off screen, and under reduced motion, each scene
  // shows its end; reduced motion also gets a button to play them once.
  start() {
    this.replay.hidden = !reducedMotion.matches;
    for (const s of this.scenes) s.cancel();
    if (reducedMotion.matches || !this.visible) {
      this.replay.disabled = false;
      this.showEnds();
      return;
    }
    this.scenes.forEach((s, i) => {
      s.reset();
      s.loop(i * STAGGER);
    });
  }

  async playOnce() {
    this.replay.disabled = true;
    try {
      await Promise.all(this.scenes.map((s) => s.play()));
    } catch (e) {
      if (!(e instanceof Cancelled)) throw e;
    }
    this.replay.disabled = false;
  }
});
