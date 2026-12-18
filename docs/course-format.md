# Learning Workshop · 课程包 v1

## 目录和 ZIP

OpenIDEA 新建项目向导和插件导出 ZIP 均使用下列布局。ZIP 可以直接导入，也可以带一层项目目录。选择「当前项目」时，必须从打开的项目根目录读取指定名称的清单。只选择清单文件时，外部课文无法读取，请改为选择目录或 ZIP。

    course.atlas-course.json    课程、阶段、课时顺序、练习和资源引用
    README.md                   作者说明
    lessons/01/01/01.md         第一阶段第一课的第一段正文
    lessons/01/02/01.md         第一阶段第二课的第一段正文
    media/README.md             音视频使用说明
    media/audio/example.mp3     可选的音频
    media/video/example.mp4     可选的视频

向导生成的项目在清单根节点设置 `workshopSamples: true`，允许插件离线解析 `media/samples/test.mp3`、`media/samples/test1.mp4` 和 `media/samples/test2.mp4`。下载或导出的 ZIP 不含此标记，三个样例直接保存在包内。要换成自己的媒体，使用 media/ 下其他相对路径。

每个 sections 条目在 body 和 path 中选一个。外部路径以清单所在目录为基准，例如 `{"type":"reading","title":"案例","path":"lessons/01/01/01.md"}`。课文支持 UTF-8 的 .md 或 .txt，按文本显示。导出 ZIP 会把正文分段保存，代码用 .txt。示例程序的 files 字段保存在清单里，不作为可执行文件写出。

ZIP 包含一份 .atlas-course.json 清单。压缩文件上限 52 MiB，解压合计上限 48 MiB，最多 4,096 项。重复路径、上级目录、绝对路径、软链接和加密条目会被拒绝。ZIP 中声明的正文与媒体都必须存在。导入后按课程 ID 及版本类型区分自学版和学生版。重新导出会按课时顺序整理路径，仅保留课程引用的内容。

## 单文件 JSON

扩展名建议为 `.atlas-course.json`。使用 UTF-8。允许任意学科，学科名称不会限制可用的章节、题型或媒体。课程内容与学习进度分开存储。

```json
{
  "format": "atlas.course",
  "schemaVersion": 1,
  "id": "photo.light",
  "version": "1.0.0",
  "subject": "摄影",
  "title": "认识光线",
  "description": "用手边的物品观察光的方向。",
  "stages": [{
    "id": "light",
    "title": "自然光",
    "lessons": [{
      "id": "side-light",
      "title": "窗边的侧光",
      "minutes": 15,
      "objectives": ["从阴影方向判断光源位置"],
      "sections": [{
        "type": "text",
        "title": "观察",
        "body": "把一只不透明杯子放在桌上，让窗户位于左手边。关掉室内灯，观察把手在桌面上的投影。"
      }],
      "exercises": [{
        "type": "choice",
        "prompt": "窗户在左边，杯子的投影主要落在哪边？",
        "options": ["左边", "右边"],
        "answer": 1,
        "explanation": "杯子挡住了来自左侧的光，右侧桌面收到的直射光减少。"
      }]
    }]
  }]
}
```

- 保持课程和课时 ID 稳定。ID 以字母或数字开头，还可使用点、横线和下划线，最长 96 个字符。课程最多 40 个阶段、500 课，每阶段最多 100 课，每课 1 至 600 分钟。
- `prerequisites` 引用前置课时 ID。每课必填 `objectives` 和 `sections`。正文段落支持 text、reading、dialogue、diagram、code。每段正文最多 3,900 字符，单课正文累计最多 26,000 字符。
- `vocabulary` 含 term、ipa、meaning、formation。项目 `files` 含 path、content。参考 `sources` 含 title 和 HTTPS url。
- `exercises` 每课最多 40 道。choice 使用 2 至 6 个选项，答案从下标 0 开始。writing、speaking、code、translation、listening、reading、debug、practice 的答案为文本。学生版顶层标记 `"edition": "student"`，不包含题目 answer 和 explanation。
- `media` 每课最多 12 项，每项含 type（audio 或 video）、title、相对路径 path。可以附加 transcript、captions 和 base64。字幕条目为 `{"start":0,"end":1.5,"text":"示例"}`，时间按秒计算。
- 支持音频 WAV、MP3、M4A、OGG、WebM 和视频 MP4、WebM、OGV。实际解码能力取决于浏览器或宿主。单个媒体不超过 32 MiB，包含编码后的媒体在内，整个 JSON 最多 48 MiB。
- 外部资源放在清单同级的 media 目录中。导入目录时请仅放一份清单，示例可任选 [英语](english.atlas-course.json) 搭配 [音频](media/walk.wav)，或 [Rust](rust.atlas-course.json) 搭配 [视频](media/twice.webm)。仅导入清单时可以手动选取媒体播放。需要发布或分享完整课包时，请用目录导入并保留内嵌媒体。

「导出课程」可生成含内嵌媒体的单文件，或只保留相对路径。外部媒体需要单独复制，原始文件不会由导出操作自动写入目录。
