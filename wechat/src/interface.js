import { levels, isLevelAvailable, missions } from "../../src/campaign.js";
import { safeArea, capsule } from "./host.js";

const accent = "#f64c68";
const paper = "#fff9ef";
const muted = "#bdc4c5";
const upgrades = [
  ["capacity", "弹匣容量"],
  ["reload", "换弹速度"],
];
const forms = ["绯红圆环", "暮紫三角", "深海方块"];

function rect(c, x, y, w, h, r, fill) {
  r = Math.min(r, w / 2, h / 2);
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
  c.fill();
}
function text(
  c,
  value,
  x,
  y,
  size,
  color = paper,
  align = "left",
  bold = false,
  width,
) {
  c.fillStyle = color;
  c.font = (bold ? "bold " : "") + size + "px sans-serif";
  c.textAlign = align;
  c.textBaseline = "middle";
  if (width) c.fillText(String(value), x, y, width);
  else c.fillText(String(value), x, y);
}

export class Interface {
  constructor(canvas) {
    this.c = canvas.getContext("2d");
    this.targets = [];
    this.pageIndex = 0;
    this.values = Object.create(null);
  }
  setHud(id, value) {
    this.values[id] = value;
  }
  hit(x, y) {
    return this.targets.find(
      (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h,
    );
  }
  button(action, label, x, y, w, h, primary = false) {
    const c = this.c;
    rect(c, x, y, w, h, Math.min(h / 2, 11), primary ? accent : "#293439");
    text(c, label, x + w / 2, y + h / 2, 15, paper, "center", true, w - 8);
    this.targets.push({ action, x, y, w, h });
  }
  paint({ world, round, page, data, reward, result }) {
    const { w, h } = world,
      c = this.c;
    const top = Math.max(
      12,
      (safeArea?.top || 0) + 4,
      capsule?.bottom + 8 || 0,
    );
    const bottom = Math.max(15, h - (safeArea?.bottom || h) + 9);
    this.targets = [];
    c.save();
    if (page || !round) c.clearRect(0, 0, w, h);
    if (!round && !page) {
      const gradient = c.createLinearGradient(0, 0, w * 0.7, 0);
      gradient.addColorStop(0, "rgba(10,17,21,.51)");
      gradient.addColorStop(1, "rgba(10,17,21,0)");
      c.fillStyle = gradient;
      c.fillRect(0, 0, w, h);
      text(c, "执勤大厅", 20, top + 17, 14, paper, "left", true);
      this.button("settings", "设置", w - 75, top, 57, 34);
      text(c, data.coins + " 币", w - 88, top + 17, 14, paper, "right", true);
      const l = levels[data.selected],
        y = Math.min(h * 0.49, h - bottom - 270);
      c.fillStyle = accent;
      c.fillRect(21, y, 29, 3);
      text(c, "红衣", 18, y + 36, 44, paper, "left", true);
      text(c, "守卫", 18, y + 85, 44, paper, "left", true);
      text(c, l.name, 21, y + 131, 19, paper, "left", true);
      text(c, l.place, 22, y + 156, 13, muted);
      this.button("start", "开始执勤", 20, y + 179, 139, 46, true);
      const bar = h - bottom - 47,
        width = (w - 48) / 3;
      for (const [i, [key, title]] of [
        ["levels", "关卡"],
        ["gear", "装备"],
        ["missions", "任务"],
      ].entries())
        this.button(key, title, 16 + i * (width + 8), bar, width, 44);
    } else if (round && !page) {
      const v = this.values;
      if (!round.cinematic) {
        const left = v["round-label"] || "";
        c.font = "bold 16px sans-serif";
        const tagW = Math.min(
          w * 0.64,
          Math.max(100, c.measureText(left).width + 26),
        );
        rect(c, 14, top, tagW, 33, 10, "rgba(15,23,28,.83)");
        text(c, left, 25, top + 17, 15, paper, "left", true, tagW - 19);
        if (v.ammo) {
          rect(c, 14, top + 39, 98, 28, 8, "rgba(15,23,28,.73)");
          text(c, v.ammo, 24, top + 53, 13);
        }
        if (v.timer)
          text(c, v.timer, w - 74, top + 17, 16, paper, "right", true);
        if (v.callout) {
          c.font = "bold 17px sans-serif";
          const boxW = Math.min(w - 30, c.measureText(v.callout).width + 36);
          rect(c, (w - boxW) / 2, h * 0.55, boxW, 35, 12, "rgba(22,28,32,.84)");
          text(
            c,
            v.callout,
            w / 2,
            h * 0.55 + 18,
            17,
            paper,
            "center",
            true,
            boxW - 15,
          );
        }
        if (v.goal || v.instruction) {
          const both = Boolean(v.goal && v.instruction);
          const boxH = both ? 54 : 36;
          const target = h - bottom - boxH - 5;
          const boxW = Math.min(w - 26, 350);
          rect(c, (w - boxW) / 2, target, boxW, boxH, 12, "rgba(15,23,28,.82)");
          if (v.goal)
            text(
              c,
              v.goal,
              w / 2,
              target + (both ? 16 : 18),
              15,
              paper,
              "center",
              true,
              boxW - 14,
            );
          if (v.instruction)
            text(
              c,
              v.instruction,
              w / 2,
              target + (both ? 37 : 18),
              12,
              "#d9dddd",
              "center",
              false,
              boxW - 12,
            );
        }
      }
      this.button("pause", "暂停", w - 64, top, 50, 34);
    } else {
      this.sheet(page, data, round, result, reward, w, h, top, bottom);
    }
    c.restore();
  }
  sheet(page, data, round, result, reward, w, h, top, bottom) {
    const c = this.c;
    c.fillStyle = "rgba(10,15,20,.55)";
    c.fillRect(0, 0, w, h);
    let title = "",
      rows = [],
      footer = [];
    if (page === "settings" || page === "pause") {
      title = page === "pause" ? "游戏已暂停" : "设置";
      for (const [k, label] of [
        ["sound", "游戏音效"],
        ["music", "背景音乐"],
        ["vibrate", "触感反馈"],
        ["auto", "自动玩"],
      ])
        rows.push({
          key: "set-" + k,
          label,
          value: data.settings[k] ? "开" : "关",
        });
      rows.push({
        key: "sensitivity",
        label: "瞄准灵敏度",
        value: Math.round(data.settings.sensitivity * 100) + "%",
      });
      if (page === "pause")
        footer = [
          ["resume", "继续游戏"],
          ["retry", "重新挑战"],
          ["home", "返回大厅"],
        ];
    } else if (page === "levels") {
      title = "选择关卡";
      rows = levels.map((l) => ({
        key: "level-" + l.id,
        label: l.id + 1 + "  " + l.name,
        disabled: !isLevelAvailable(data, l.id),
        value: !isLevelAvailable(data, l.id)
          ? "未解锁"
          : l.id === data.selected
            ? "已选择"
            : data.completed[l.id]
              ? "已完成"
              : "可选",
      }));
    } else if (page === "gear") {
      title = "装备 · " + data.coins + " 币";
      for (const [key, label] of upgrades) {
        const rank = data[key],
          price = 70 + rank * 65;
        rows.push({
          key: "up-" + key,
          label:
            label +
            "  " +
            (key === "capacity"
              ? 3 + rank + " 发"
              : (2.08 - rank * 0.23).toFixed(2) + " 秒"),
          value: rank >= 3 ? "已满级" : price + " 币",
          disabled: rank >= 3 || data.coins < price,
        });
      }
      forms.forEach((label, id) => {
        const owned = data.owned.includes(id),
          price = id * 150;
        rows.push({
          key: "skin-" + id,
          label,
          value: data.skin === id ? "已装备" : owned ? "穿戴" : price + " 币",
          disabled: data.skin === id || (!owned && data.coins < price),
        });
      });
      rows.push({
        key: "sight",
        label: "切换准星",
        value: data.sight ? "红色十字" : "黑色标尺",
      });
    } else if (page === "missions") {
      title = "执勤任务";
      rows = missions.map((m) => ({
        key: "claim-" + m.id,
        label: m.name,
        detail:
          m.detail + " · " + Math.min(m.goal, m.value(data)) + "/" + m.goal,
        value: data.claimed.includes(m.id)
          ? "已领取"
          : "领取 " + m.reward + " 币",
        disabled: data.claimed.includes(m.id) || m.value(data) < m.goal,
      }));
    } else {
      const won = result?.win;
      title = won ? "挑战成功" : "挑战失败";
      const actionMode = ["run", "trace"].includes(round.level.type);
      const scoreMode = round.level.type === "bonus";
      rows = [
        {
          label: round.level.name,
          value: won ? "+" + reward + " 执勤币" : result?.reason || "挑战结束",
        },
        {
          label: scoreMode
            ? "本场 / 最高分"
            : actionMode
              ? "完成进度"
              : "命中 / 开火",
          value: scoreMode
            ? round.hits +
              " / " +
              (data.completed[round.level.id]?.bestScore ?? round.hits)
            : actionMode
              ? Math.round(round.progress * 100) + "%"
              : round.hits + " / " + round.shots,
        },
        { label: "本局用时", value: Math.round(round.elapsed) + " 秒" },
      ];
      footer = won
        ? [
            ["start", "继续执勤"],
            ["retry", "重玩本关"],
            ["home", "返回大厅"],
          ]
        : [
            ["retry", "重新挑战"],
            ["home", "返回大厅"],
          ];
    }
    const rowH = page === "missions" ? 59 : 46,
      footerH = footer.length * 45;
    const maxHeight = h - top - bottom - 21;
    const needPage = rows.length * rowH + footerH + 83 > maxHeight;
    const pageSize = needPage
      ? Math.max(1, Math.floor((maxHeight - footerH - 126) / rowH))
      : rows.length;
    const pages = Math.max(1, Math.ceil(rows.length / pageSize));
    this.pageIndex = Math.max(0, Math.min(pages - 1, this.pageIndex));
    const visible = rows.slice(
      this.pageIndex * pageSize,
      (this.pageIndex + 1) * pageSize,
    );
    const height =
      70 + visible.length * rowH + footerH + (needPage ? 43 : 0) + 11;
    const x = 12,
      y = Math.min(h - bottom - height, Math.max(top, (h - height) / 2)),
      sw = w - 24;
    rect(c, x, y, sw, height, 21, "#172127");
    text(c, title, x + 18, y + 30, 21, paper, "left", true, sw - 95);
    if (page !== "result") this.button("close", "关闭", w - 79, y + 12, 50, 32);
    let at = y + 60;
    for (const r of visible) {
      c.fillStyle = "#344148";
      c.fillRect(x + 16, at, sw - 32, 0.8);
      const left = x + 16,
        right = x + sw - 17;
      text(
        c,
        r.label,
        left,
        at + (r.detail ? 19 : rowH * 0.5),
        14,
        r.disabled ? "#939b9e" : paper,
        "left",
        true,
        Math.max(90, sw * 0.53),
      );
      if (r.detail)
        text(c, r.detail, left, at + 40, 12, muted, "left", false, sw * 0.63);
      if (r.key === "sensitivity") {
        text(c, r.value, right - 54, at + rowH * 0.5, 13, paper, "center");
        this.button("slower", "−", right - 109, at + 7, 32, 32);
        this.button("faster", "＋", right - 31, at + 7, 31, 32);
      } else {
        text(
          c,
          r.value || "",
          right,
          at + rowH * 0.5,
          13,
          r.disabled ? "#909a9c" : r.key ? "#ff8394" : paper,
          "right",
          false,
          sw * 0.43,
        );
        if (r.key && !r.disabled)
          this.targets.push({
            action: r.key,
            x: left,
            y: at,
            w: sw - 32,
            h: rowH,
          });
      }
      at += rowH;
    }
    if (needPage) {
      if (this.pageIndex > 0)
        this.button("previous", "上一页", x + 15, at + 3, 64, 31);
      text(
        c,
        this.pageIndex + 1 + " / " + pages,
        w / 2,
        at + 18,
        13,
        muted,
        "center",
      );
      if (this.pageIndex + 1 < pages)
        this.button("more", "下一页", x + sw - 79, at + 3, 64, 31);
      at += 43;
    }
    for (const [i, [action, label]] of footer.entries()) {
      this.button(action, label, x + 14, at + 4, sw - 28, 39, i === 0);
      at += 45;
    }
  }
}
