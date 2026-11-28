# 角色素材

守卫制服、选手运动服、面罩、鞋、道具、娃娃衣装、头发、眉毛和表面绘制均为本项目制作。上身与衣袖使用连续曲面，布料纹理在骨架的绑定姿势中定位。头部、眼球和手指以 MakeHuman 的 CC0 人体网格为基础重新拟合、着色和减面。

- 人体基础模型和眼球来自 [MakeHuman 核心素材](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data)。[授权说明](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md)
- 男女头型使用 [MPFB 的人体形态数据](https://github.com/makehumancommunity/mpfb2/tree/d9648f3257a0b9712281d466245f30d656250154/src/mpfb/data/targets/macrodetails)。

每份 JSON 有近、中、远三档网格。顶点使用小端有符号 16 位整数，每单位身高为 24,000。三角形索引为小端无符号 16 位整数，颜色为 8 位 sRGB。字段使用 Base64 打包，可离线解码。mesh.js 组装网格、骨骼和材质，motion.js 控制关节、双手道具接触与落脚。
