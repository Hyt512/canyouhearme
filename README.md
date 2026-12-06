# 回声图鉴 · Echo Atlas

在此目录运行 `python -m http.server 3000`，然后用浏览器访问 http://localhost:3000/。所有乐器采样都在 `samples` 内。可以把目录部署到任意静态服务器。

前三个场景共有两套可即时调节的混音。长按提高低音比例，左右拖动改变速度，跟随圆环闪动点按四次后将得分映射到重拍力度。第四个场景随机排列 A / B，同一曲目的两个版本播放后可以记录偏好。右上角的「游玩记录」可以查看历史、导出 JSON 或开始新的一局。

浏览器按站点保存每局记录。数据包括操作时间、曲目、场景、两套参数、完成情况、跟拍误差与得分、盲听偏好。清理站点数据前可导出 JSON。

## 来源

- 交互灵感：[makemepulse 2018 Wishes](https://2018.makemepulse.com/)
- 12 首曲目及变量参考：[声音调配](https://hyt512.github.io/soundmixer/?v=live-mix-1)
- 八种音色的 MP3 采样取自 [nbrosowsky/tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments)，原文件按 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) 提供。采样来源见 [sample-source-info.txt](sample-source-info.txt)。
