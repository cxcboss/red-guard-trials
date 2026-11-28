# 红衣守卫 · 微信小游戏

这是原生竖屏小游戏。三维场景、人物、关卡、瞄准、命中与结算逻辑和网页版共用。微信入口在主画布上渲染 WebGL 2 场景，使用离屏 Canvas 绘制中文菜单和准星。声音通过微信的 Web Audio 接口实时合成。

## 本地运行

仓库已附带构建好的 `runtime` 目录。直接使用这个版本时，将 `project.template.json` 复制为 `project.config.json`，在顶层添加本项目或专用测试号的 `appid`，然后在微信开发者工具中导入 `wechat` 目录。

需要修改源码时，在仓库根目录安装依赖并构建。第一次构建可以用环境变量写入本地项目配置。

```sh
npm ci
WECHAT_GAME_APPID=你的小游戏AppID npm run build:wechat
```

在微信开发者工具中导入 `wechat` 目录。后续修改源码后运行 `npm run build:wechat` 即可。开发者工具读取此目录的本地 `project.config.json`，小游戏从 `runtime/game.js` 启动。个人 AppID 保存在本机。

手机竖持，按住画面开镜、拖动微调、松手开火。使用右上角「暂停」可以调节灵敏度或返回大厅。小游戏切到后台时会取消当前手势并暂停，进度写入微信本机存储。

项目需要支持 WebGL 2 的微信小游戏运行环境。接口说明见[微信小游戏画布](https://developers.weixin.qq.com/minigame/dev/api/render/canvas/wx.createCanvas.html)和[微信小游戏 Web Audio](https://developers.weixin.qq.com/minigame/dev/api/media/audio/wx.createWebAudioContext.html)。
