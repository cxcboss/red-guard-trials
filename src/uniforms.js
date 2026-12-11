// Keep the original three indices intact for players returning with an older save.
export const uniforms = [
  { name: "绯红圆环", short: "绯红", coat: "#c22b52", emblem: "ring" },
  { name: "暮紫三角", short: "暮紫", coat: "#664394", emblem: "triangle" },
  { name: "深海方块", short: "深海", coat: "#2b7784", emblem: "square" },
  {
    name: "霜白巡卫", short: "霜白", coat: "#e1e6dd", trousers: "#596f79",
    hood: "#e1e6dd", trim: "#69bcc4", emblem: "chevrons",
  },
  {
    name: "曜黑鎏金", short: "曜黑", coat: "#34333b", trousers: "#242832",
    hood: "#39363d", trim: "#edb960", emblem: "diamond",
  },
];

// The original five slots stay free on the web and keep their existing save indices.
export const wardrobe = [
  ...uniforms,
  { name: "琥珀极昼", short: "琥珀", coat: "#de6e14", trousers: "#30363d",
    hood: "#ea8225", trim: "#fff1c7", emblem: "sun", cost: 450 },
  { name: "青瓷夜巡", short: "青瓷", coat: "#164542", trousers: "#1d3536",
    hood: "#183f42", trim: "#99e8c4", emblem: "peak", cost: 900 },
  { name: "星海领航", short: "星海", coat: "#283758", trousers: "#252637",
    hood: "#344776", trim: "#ffd484", emblem: "star", cost: 1500 },
];
