# 针路寻踪 · 《更路簿》里的古法海洋观测仪

[在线游玩《针路寻踪》](https://67-liu.github.io/zhenlu-xunzong/)

双击根目录的 `index.html` 即可离线游玩。古法更路簿与现代遥感海图共用船位、岛礁、针路和一份程序化水深场。海图里的水色、等深线、流场、光谱和声呐曲线用于游戏演示。

## 航行与观测

| 操作 | 键盘或鼠标 |
| --- | --- |
| 操舵、推进与倒车 | WASD 或方向键 |
| 加速、切换三档工况 | Shift、1 / 2 / 3 |
| 切换古今视界 | Tab 或 T |
| 缩放海图 | 滚轮 |
| 选择岛礁、向海面航点航行 | 点选海图 |
| 扫描、在金带内锁定 | 空格 |
| 投放浮标 | P |
| 全域海图 | M |
| 合卷 | Esc |

悬停岛礁可查看水色、方位、预计更数和海里。全图选站或右栏的航行按钮可定向巡航，手动操舵可接管。回到潭门附近时，点母港补给和修船。触屏设备默认显示摇杆和四个圆钮，桌面也可在顶栏开启触控。

母港起始已勘。七处其余站点全部勘定、最后一张档案卡结卷后显示本航次纪功。手动锁定加 100 分，取得站点档案加 150 分。投铅采样消耗 5 补给并加 120 分，抄录针路加 80 分。纪功弹窗可查看结卷积分、收起或重整针路。

## 源码与打包

- `game/index.html` 和 `game/styles.css` 管理双主题、甲板布局、控件与档案弹窗。
- `game/game.js` 保留固定步长循环并连接键鼠、触屏、补给和航次结算。
- `game/src/sea-chart.js` 从站点水深生成水色场、等深线、海岸和礁盘图块。
- `game/src/renderer.js` 管理投影、缩放、海图转场、流场、拾取和航线。
- `game/src/vessels.js` 绘制双船型、连续尾迹、声呐扇面与航向罗经。
- `game/src/hud.js`、`scanner.js` 与 `mobile-bridge.js` 分别管理仪表和档案、扫描校准、触屏与竖屏旋转。
- `game/src/world-map.js`、`compass-tide.js`、`physics.js`、`resources.js`、`buoys.js`、`lore-data.js` 和 `audio.js` 提供站点、潮候、动力、资源、浮标、图鉴与程序化音效。

```powershell
python tools/build_h5.py --zip zhenlu-xunzong-h5.zip
```

构建脚本将样式和 JavaScript 内联到根目录 HTML。发布包包含同一份 `ZhenluXunzong/index.html`。

已安装 Playwright Core 及对应 Chromium、WebKit 浏览器时，可从项目目录复跑离线航次和微信横竖屏模拟测试。

```powershell
node tools/test_voyage.cjs
node tools/test_wechat.cjs
```
