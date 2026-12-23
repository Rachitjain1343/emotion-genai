"use strict";
const $ = (id) => document.getElementById(id);
function el(parent, tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  parent.append(n);
  return n;
}
const params = [
  ["temperature", "Temperature", 0.3, 0, 2, 0.05],
  ["top_p", "Top P", 1, 0.01, 1, 0.01],
  ["size", "Chunk tokens", 32, 32, 256, 1],
  ["overlap", "Overlap", 6, 0, 128, 1],
  ["k", "Retrieval K", 3, 1, 8, 1],
  ["threshold", "Minimum score", 0.15, 0, 1, 0.01],
  ["limit", "Max output tokens", 600, 64, 1000, 1],
];
const prices = [
  ["input", "Chat input", 0.4],
  ["output", "Chat output", 1.6],
  ["embed", "Embedding", 0.02],
];
for (const [list, id] of [
  [params, "params"],
  [prices, "prices"],
]) {
  for (const [key, name, value, min = 0, max = 10000, step = 0.001] of list) {
    const input = el(el($(id), "label", name), "input");
    Object.assign(input, {
      type: "number",
      id: key,
      min,
      max,
      step,
      defaultValue: value,
      required: true,
    });
  }
}
async function api(path, data) {
  const res = await fetch(
    "/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Emotion-Lab": "1" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const result = await res.json();
  if (!res.ok)
    throw new Error(
      typeof result.detail === "string"
        ? result.detail
        : "Check the input fields.",
    );
  return result;
}
let last, pinned;
const section = (root, title, cls) => {
  const box = el(root, "section", undefined, cls);
  el(box, "h2", title);
  return box;
};
function bar(parent, value) {
  const p = el(parent, "progress");
  p.value = Math.max(0, value);
  p.setAttribute("aria-label", String(value));
}
function estimate(r) {
  const count = [
    r.input_tokens ?? r.input_estimate,
    r.output_tokens ?? r.options.limit,
    r.embedding_estimate,
  ];
  return (
    "$" +
    prices
      .reduce(
        (sum, [key], i) => sum + (count[i] * Number($(key).value)) / 1000000,
        0,
      )
      .toFixed(7)
  );
}
function describe(r) {
  const o = r.options;
  return (
    r.mode +
    " · T " +
    o.temperature +
    " · P " +
    o.top_p +
    " · " +
    o.size +
    "/" +
    o.overlap +
    " tokens · K " +
    o.k +
    " · min " +
    o.threshold +
    " · RAG " +
    (o.rag ? "on" : "off")
  );
}
function render(r) {
  const root = $("results");
  root.replaceChildren();
  const compare = $("compare");
  compare.replaceChildren();
  if (pinned) {
    const panel = section(compare, "Run comparison");
    for (const [label, item] of [
      ["Pinned", pinned],
      ["Current", r],
    ]) {
      el(panel, "small", label + " · " + item.ms + " ms");
      el(panel, "p", describe(item));
      el(panel, "b", item.options.question);
      el(panel, "p", item.answer);
      el(
        panel,
        "p",
        "Retrieved " +
          item.sources.length +
          " · Word overlap " +
          item.question_match +
          "%",
      );
    }
  }
  const hero = section(root, r.mode, "hero");
  el(hero, "p", describe(r));
  el(hero, "div", r.answer, "answer");
  el(
    hero,
    "p",
    r.ms +
      " ms · " +
      r.sources.length +
      " selected · " +
      (r.cited.length
        ? "Source IDs " + r.cited.join(", ")
        : "No sources cited"),
  );
  const ranks = section(root, "Retrieval · cosine similarity");
  for (const row of r.ranked) {
    const box = el(ranks, "div", undefined, "rank");
    const header = el(box, "div", undefined, "row");
    el(header, "b", "Chunk " + row.id + "  ·  " + row.tokens + " tokens");
    el(
      header,
      "small",
      row.score.toFixed(3) +
        (r.sources.includes(row.id) ? " · selected" : " · excluded"),
    );
    bar(box, row.score);
    el(box, "p", row.text);
  }
  const tokens = section(root, "Question · " + r.tokens.length + " tokens");
  el(
    tokens,
    "p",
    "cl100k_base · Spaces are shown as dots. Some characters span multiple token IDs.",
  );
  const chips = el(tokens, "div", undefined, "chips");
  for (const t of r.tokens)
    el(chips, "span", t.text.replaceAll(" ", "·") + "\n" + t.id, "chip mono");
  el(tokens, "h2", "Query vector · " + r.dimension + " dimensions");
  el(
    tokens,
    "p",
    r.encoder + " · Eight largest coordinates by magnitude, indexed from zero.",
  );
  el(
    tokens,
    "pre",
    r.coordinates.map(([i, x]) => "[" + i + "]  " + x.toFixed(5)).join("   "),
  );
  const sample = section(root, "Temperature and Top P");
  el(
    sample,
    "p",
    "Illustrative probabilities after “Take a …” using fixed example scores. Local excerpt selection ignores these controls.",
  );
  r.sampling.forEach((p, i) => {
    const row = el(sample, "div", undefined, "score");
    el(row, "span", ["walk", "pause", "break", "breath"][i]);
    bar(row, p);
    el(row, "span", (100 * p).toFixed(1) + "%");
  });
  const bill = section(root, "Token budget and evaluation");
  const actual = r.input_tokens != null && r.output_tokens != null;
  el(
    bill,
    "p",
    (actual
      ? "Reported chat tokens"
      : "Projection · message text and output limit") +
      " · " +
      (r.input_tokens ?? r.input_estimate) +
      " in / " +
      (r.output_tokens ?? r.options.limit) +
      " out",
  );
  el(
    bill,
    "p",
    r.embedding_estimate +
      " estimated embedding tokens · " +
      estimate(r) +
      " estimated API cost using example rates",
  );
  if (!r.options.cloud) el(bill, "b", "Local run · $0 API charges");
  el(
    bill,
    "p",
    "Question word overlap · " +
      r.question_match +
      "% of unique question words appear in the answer.",
  );
  el(
    bill,
    "p",
    r.cited.length
      ? "Cited IDs match the selected chunks. Check the excerpts yourself for factual support."
      : "No citation to check. Word overlap does not measure correctness.",
  );
  const prompt = el(root, "details");
  el(prompt, "summary", "Inspect assembled chat prompt");
  for (const msg of r.messages) {
    el(prompt, "small", msg.role);
    el(
      prompt,
      "pre",
      msg.role === "user"
        ? JSON.stringify(JSON.parse(msg.content), null, 2)
        : msg.content,
    );
  }
}
async function run(cloud = false) {
  for (const input of document.querySelectorAll("input[type=number]"))
    if (!input.reportValidity()) return;
  const options = Object.fromEntries(
    params.map(([key]) => [key, Number($(key).value)]),
  );
  Object.assign(options, {
    cloud,
    question: $("question").value,
    passage: $("passage").value,
    rag: $("rag").checked,
  });
  $("run").disabled = $("cloud").disabled = $("reset").disabled = true;
  $("err").textContent = "";
  $("status").textContent = "Running…";
  try {
    const data = await api("run", options);
    last = { ...data, options };
    render(last);
    $("pin").disabled = false;
    $("status").textContent = cloud
      ? "OpenAI request complete."
      : "Local run complete. Change a setting and rerun.";
  } catch (e) {
    $("err").textContent = e.message;
    $("status").textContent = "Run failed. Earlier results are unchanged.";
  } finally {
    $("run").disabled = $("cloud").disabled = $("reset").disabled = false;
  }
}
$("run").onclick = () => run();
$("cloud").onclick = () => run(true);
$("pin").onclick = () => {
  pinned = pinned ? null : last;
  $("pin").textContent = pinned ? "Unpin" : "Pin result";
  render(last);
};
$("reset").onclick = () => {
  for (const input of document.querySelectorAll("input,textarea"))
    input.value = input.defaultValue;
  $("rag").checked = true;
  pinned = null;
  $("pin").textContent = "Pin result";
  $("traceout").replaceChildren();
  run();
};
$("prices").onchange = () => {
  if (last) render(last);
};
$("trace").onclick = async () => {
  const out = $("traceout");
  out.textContent = "Tracing…";
  try {
    const steps = await api("trace", { command: $("command").value });
    out.replaceChildren();
    steps.forEach(({ node, output }, i) => {
      el(out, "small", i + 1 + " · " + node);
      el(out, "pre", JSON.stringify(output, null, 2));
    });
  } catch (e) {
    out.textContent = e.message;
  }
};
api("status")
  .then((x) => {
    $("cloudbox").hidden = !x.cloud;
    $("model").textContent = x.model;
  })
  .catch(() => {
    $("cloudbox").hidden = true;
  });
run();
