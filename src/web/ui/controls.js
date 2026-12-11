const paths = {
  noteMid: "M12 3 21 12 12 21 3 12Z",
  noteHigh: "M6 7v10m6-13v16m6-13v10",
  archive: "M3 4h18v5H3zM5 9v11h14V9M9 13h6",
  signal: "M3 9v6m5-10v14m4-17v20m4-16v12m5-8v4",
  watch: "M9 2h6m-3 0v3m6 2 2-2M12 9v5l3 1M20 13a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  door: "M5 21V3h14v18M12 3v18M8 12h1m6 0h1",
  award: "M12 2l3.1 6.2 6.9 1-5 4.9 1.18 6.9L12 17.75 5.82 21 7 14.1l-5-4.9 6.9-1Z",
  route: "M4 4h16M4 12h16M4 20h16",
  close: "M6 6l12 12M6 18 18 6",
  settings:
    "M10 2h4l.8 2.6 2.3 1.3 2.7-.6 2 3.6-1.9 2v2.2l1.9 2-2 3.6-2.7-.6-2.3 1.3L14 22h-4l-.8-2.6-2.3-1.3-2.7.6-2-3.6 1.9-2v-2.2l-1.9-2 2-3.6 2.7.6 2.3-1.3ZM15.5 12a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0",
  coin: "M12 2 21 7v10l-9 5-9-5V7ZM12 7l4 2.5v5L12 17l-4-2.5v-5Z",
  grid: "M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z",
  gear: "M3 7h18v13H3zM8 7V4h8v3M3 12h7v3h4v-3h7",
  skins: "M8 3q4 6 8 0l6 4-3 5-2-1.4V21H7V10.6L5 12 2 7z",
  ring: "M20 12a8 8 0 1 0-16 0 8 8 0 1 0 16 0",
  triangle: "M12 4 21 20H3Z",
  square: "M5 5h14v14H5Z",
  chevrons: "M4 12l8-6 8 6M4 18l8-6 8 6",
  sun: "M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  peak: "M3 14 12 5l9 9M3 20l9-9 9 9",
  star: "M12 2q0 9 9 10-9 1-9 10 0-9-9-10 9-1 9-10Z",
  diamond: "M12 2.5 20 12l-8 9.5L4 12ZM12 9v6",
  missions: "M9 5H5v16h14V5h-4M9 3h6v4H9ZM8.5 14l2.3 2.3 4.7-5",
  pause: "M8 5v14m8-14v14",
  play: "M6 3.8v16.4L20 12Z",
  check: "m4 12 5 5L20 6",
  next: "m9 5 7 7-7 7",
  full: "M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6",
  exit: "M3 9h6V3m12 6h-6V3M3 15h6v6m12-6h-6v6",
  calendar: "M3 5h18v16H3zM3 10h18M8 3v4m8-4v4m-7 8 2 2 4-4",
  trophy: "M7 3h10v5c0 4-2 7-5 7s-5-3-5-7ZM7 5H2q0 7 6 7m9-7h5q0 7-6 7M12 15v5m-5 1h10",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3",
  home: "M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
  repeat: "M3 12a9 9 0 1 1 2.6 6.4M3 5v7h7",
  eye: "M2 12q10-16 20 0Q12 28 2 12ZM15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0",
  turn: "M5 8q-7 4 0 7t14 0q7-4 0-7M3 11l2-3-4-1M12 5v14",
};
export const $ = (id) => document.getElementById(id);
export const icon = (key) =>
  `<svg aria-hidden="true" class="icon i-${key}" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
export const fmt = (n) => n.toLocaleString("zh-CN");
export const label = (text) => `<span class="label">${text}</span>`;
export const balance = (n) => `<span class="currency">${icon("coin")}${fmt(n)}</span>`;

// Only authored labels, normalized numeric fields and known action ids are templated here.
export function button(
  action,
  content,
  {
    variant = "secondary",
    size = "lg",
    cls = "",
    disabled = false,
    id = "",
    name = "",
    pressed,
    page = "",
    attrs = "",
  } = {},
) {
  return `<button type="button" class="control ${cls}" data-variant="${variant}" data-size="${size}"
      ${id ? `id="${id}"` : ""} ${disabled ? "disabled" : ""}
      ${page ? `data-page="${page}"` : `data-action="${action}"`}
      ${name ? `aria-label="${name}"` : ""}
      ${pressed === undefined ? "" : `aria-pressed="${pressed}"`} ${attrs}>${content}</button>`;
}
export const iconButton = (id, name, glyph = id) =>
  button(id, icon(glyph), { name, id, cls: "icon-button" });
export const primary = (action, title, glyph = "play", opts = {}) =>
  button(action, icon(glyph) + label(title), { variant: "primary", cls: "primary-action", ...opts });
export function row(title, detail, control) {
  return `<div class="row"><div class="row-copy"><b>${title}</b>${detail ? `<small>${detail}</small>` : ""}</div>${control}</div>`;
}
function switchControl(key, title, checked) {
  return button("", "<i></i>", {
    variant: "ghost",
    cls: "switch",
    name: title,
    attrs: `role="switch" aria-checked="${checked}" data-setting="${key}"`,
  });
}
export function toggle(key, title, checked) {
  return row(title, "", switchControl(key, title, checked));
}
export function slider(title, id, value, min, max, step, audio) {
  return row(
    title,
    "",
    `<div class="range"><output id="${id}">${value}%</output>
    <input data-range="${id}" aria-label="${title}" type="range" min="${min}" max="${max}" step="${step}" value="${value}">${audio ? switchControl(audio.key, title, audio.checked) : ""}</div>`,
  );
}
export function divisions(count) {
  const el = $("meter");
  if (!el) return;
  el.querySelector(".ticks")?.remove();
  el.insertAdjacentHTML(
    "beforeend",
    '<span class="ticks">' + "<i></i>".repeat(Math.max(0, count - 1)) + "</span>",
  );
}
export const meter = (ratio) =>
  `<div class="meter" aria-hidden="true"><i style="--progress:${Math.max(0, Math.min(1, ratio))}"></i></div>`;
const images = typeof __EMBEDDED_ART__ === "undefined" ? {} : __EMBEDDED_ART__;
export const art = (path) => images[path] || path + "?v=11";
export const thumb = (level) =>
  `<img class="scene" alt="" src="${art("./play/scenes/" + level.type + ".webp")}" draggable="false" />`;

export class Dialog {
  page = "";
  constructor(dismiss) {
    $("close-slot").innerHTML = iconButton("close", "关闭");
    $("close").onclick = dismiss;
    $("overlay").onclick = (e) => {
      if (e.target === $("overlay") && this.page !== "result") dismiss();
    };
    document.addEventListener("keydown", (event) => {
      if (!this.page || event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (!event.repeat) dismiss();
        return;
      }
      if (event.key !== "Tab") return;
      const targets = [
        ...$("sheet").querySelectorAll("button:enabled,input:enabled,[tabindex='0']"),
      ].filter((el) => el.getClientRects().length);
      if (!targets.length) return;
      const i = targets.indexOf(document.activeElement);
      if (i === -1 || (event.shiftKey ? i === 0 : i === targets.length - 1)) {
        event.preventDefault();
        targets[event.shiftKey ? targets.length - 1 : 0].focus();
      }
    });
  }
  show(key, title, html) {
    const updating = this.page === key;
    const body = $("sheet-body");
    const top = updating ? body.scrollTop : 0;
    const previous = updating ? document.activeElement.dataset.action : null;
    if (!this.page) this.trigger = document.activeElement;
    this.page = key;
    $("overlay").dataset.page = key;
    $("sheet-title").textContent = title;
    $("close").hidden = key === "result";
    body.innerHTML = html;
    $("overlay").hidden = false;
    $("stage").inert = true;
    const focus =
      previous &&
      [...body.querySelectorAll("button:enabled")].find((b) => b.dataset.action === previous);
    (focus || $("sheet")).focus({ preventScroll: true });
    body.scrollTop = top;
  }
  hide(refocus = true) {
    if (this.page && location.hash === "#" + this.page)
      history.replaceState(history.state, "", location.pathname + location.search);
    this.page = "";
    $("overlay").hidden = true;
    $("stage").inert = false;
    if (refocus && this.trigger?.isConnected) this.trigger.focus({ preventScroll: true });
    this.trigger = null;
    $("sheet-body").replaceChildren();
  }
}
export const starSet = (count) =>
  '<span class="medals" aria-label="' +
  count +
  ' 星">' +
  [1, 2, 3]
    .map((n) => '<i class="' + (n <= count ? "earned" : "") + '">' + icon("award") + "</i>")
    .join("") +
  "</span>";
export function objectives(goals, marks = []) {
  return (
    '<ul class="criteria">' +
    goals
      .map(
        (text, i) => '<li class="' + (marks[i] ? "earned" : "") + '">' + icon("award") + text + "</li>",
      )
      .join("") +
    "</ul>"
  );
}
