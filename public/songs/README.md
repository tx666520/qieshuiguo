# Authorized Song Pack

这个目录放可以随项目一起分发的音频和歌词文件。当前内置了一组公开许可样例，并在 `song-pack.json` 里接入了 50+ 在线 CC 节奏关卡：

- 可唱歌词关卡：有真实音频和 `.lrc` 时间轴歌词。
- 纯音乐节奏关卡：只有音频，游戏会在浏览器本地分析节拍和能量峰值来生成水果、炸弹。
- 中文/国风关卡：优先使用本地音频文件，适合离线演示。
- 在线曲库关卡：使用 Incompetech 的 CC BY 4.0 音频 URL，适合扩充可玩数量；正式离线交付时可把这些 URL 下载成本地文件再改 `audio` 路径。

推荐结构：

```text
public/songs/
  song-pack.json
  song-a.mp3
  song-a.lrc
  song-b.m4a
  song-b.lrc
```

规则：

- `audio` 填 `/songs/xxx.mp3`、`/songs/xxx.m4a`、`/songs/xxx.wav` 或 `/songs/xxx.ogg`。
- `lrc` 填同名 LRC 歌词文件；没有歌词也可以不填，关卡会作为纯音乐节奏关卡运行。
- `karaoke: true` 表示页面按 KTV 歌词关卡展示；`karaoke: false` 表示纯音乐节奏关卡。
- `duration` 建议 30 到 90 秒，适合单局游戏节奏。
- 音频只在浏览器本地播放和分析，不上传。

上线前请确认 `ATTRIBUTION.md` 里保留对应授权信息。替换成你自己的授权中文热歌时，只需要把音频、LRC 和 `song-pack.json` 改掉。
