# Learning Workshop · 课程包 v1

## 加密分发格式

0.1.1 起，右键导出和课程详情导出使用 `treedeep.study.encrypted` v1。ZIP 的唯一条目为 `study.encrypted.json`。浏览器需支持 Web Crypto，可使用本机页面或 HTTPS。课包无法解密时会报错，不会自动改为明文导出。

插件离线自动读取的内容用 AES-256-GCM 封装，每次导出使用新的随机盐和 IV。自动解密所需信息内置于阅读器，不能防止持有课包的人复制公开内容。未设置密码的完整包也按此方式处理。

设置密码后，公开部分只含学生内容。讲师字段和练习答案单独用 PBKDF2-HMAC-SHA-256（600,000 次、随机 16 字节盐）派生的 AES-256-GCM 密钥加密，认证数据绑定对应学生内容。包内携带验证所需参数和认证密文，不写明文密码。导入时仅存加密包，切回学生端会清除讲师解锁会话。可选的 `practiceArchive` 为公开练习资料 ZIP 的 Base64 文本，最大 16 MiB，发放前应核对其中所有文件。

## 可编辑项目和项目 ZIP

OpenIDEA 新建项目向导、示例项目和可编辑项目 ZIP 使用下列布局。ZIP 可以直接导入，也可以带一层项目目录。选择「当前项目」时，必须从打开的项目根目录读取指定名称的清单。只选择清单文件时，外部课文无法读取，请改为选择目录或 ZIP。

    course.oicourse             必需的入口，保存课程信息、目录和资源引用
    lessons/TO01.oilesson      目标、正文引用、媒体顺序、题目、素材和来源
    teaching/TO01.oiteach      讲稿、备课、录制脚本、参考答案、解析和封面引用
    README.md                   可选的作者说明
    lessons/01/01/01.md         第一阶段第一课的第一段正文
    lessons/01/02/01.md         第一阶段第二课的第一段正文
    media/README.md             音视频使用说明
    media/audio/example.mp3     可选的音频
    media/video/example.mp4     可选的视频
    resources/assignments/TO01.md    课号为 TO01 的原始作业单
    resources/materials/demo/        练习工程，可保留子目录
    resources/00-user-guide.md       公开指南
    teaching/covers/TO01.svg         可选的教师端视频封面

从 0.1.7 起，可编辑项目使用 `projectVersion: 2`。每课在目录中保留 `id`、`title`、`minutes`、`lessonPath` 和 `teachingPath`。纯学生项目省略 `teachingPath` 和讲师文件。课时文件的 `id` 必须与目录一致。段落与题目用固定的 `key` 对应讲师文件中的 `speakerNotes` 和 `answers`，因此拖动段落不会弄乱讲稿。讲师文件的 `preparation` 和 `recording` 保存备课和录制脚本，`coverPath` 可以指向 `teaching/covers/<课号>.svg`。

在 OpenIDEA 双击清单进行编辑。课时和讲师资料自动写入对应文件，目录改动按 Ctrl+S 保存，外部课文可点「保存课文」。未加密项目 ZIP 可直接导入，一次一门，根目录或项目文件夹内放一份清单与所有引用文件。此 ZIP 包含可直接读取的讲师原稿，只适合备份和交接。分发时请用仅学生版或设置教师端密码的完整课件。仍可导入旧版自包含的 .oicourse，旧版 .json 清单不受支持。

### 课程图标

课程信息中的 `subject` 单独显示为学科标签。可选的 `icon` 保存内置图标标识（如 `book`）或文字图标（如 `{"type":"text","text":"个人"}`），文字限一至两个字符。编辑时可从「课程信息 → 课程图标」搜索或分类选择，无需图片文件。

### 公开资料

从 0.1.6 开始，在编辑器中展开「课程信息 → 公开资料」，每行填一条相对路径，例如 `resources/assignments/TO01.md`。保存到清单的 `resourceFiles` 数组。导入项目或右键项目导出时，只读取列出的公开文件。引用缺失时会中止。修改文件后需要重新导入项目才能更新课程库里的副本。

两端均可在「资料与工具」查看、搜索和下载。原始作业单按 `resources/assignments/<课时 ID>.md` 匹配，找不到时保留原有的作业单生成方式。完整下载保留 `resources/` 目录。学生可以获取所有列出的资料，请勿放入答案、讲稿或密钥。

最多 2,048 个文件，压缩前后各不超过 12 MiB。支持 md、txt、html、json、csv、py、pdf、png、jpg、jpeg、webp 和工程占位文件 .keep、.gitignore。仅在资料中允许 JSON 数据文件。网页和程序只供下载或以纯文本查看。

向导生成的项目在清单根节点设置 `workshopSamples: true`，允许插件离线解析 `media/samples/test.mp3`、`media/samples/test1.mp4` 和 `media/samples/test2.mp4`。下载或导出的 ZIP 不含此标记，三个样例直接保存在包内。要换成自己的媒体，使用 media/ 下其他相对路径。

每个 sections 条目在 body 和 path 中选一个。外部路径以清单所在目录为基准，例如 `{"type":"reading","title":"案例","path":"lessons/01/01/01.md"}`。课文支持 UTF-8 的 .md 或 .txt，按文本显示。可编辑项目 ZIP 会把正文分段保存，代码用 .txt。示例程序的 files 字段保存在公开课时文件里，不作为可执行文件写出。

ZIP 包含一份 .oicourse 清单。压缩文件上限 52 MiB，解压合计上限 48 MiB，最多 4,096 项。重复路径、上级目录、绝对路径、软链接和加密条目会被拒绝。ZIP 中声明的正文与媒体都必须存在。导入后按课程 ID 及版本类型区分自学版和学生版。重新导出会按课时顺序整理路径，仅保留课程引用的内容。

## 学生和讲师共用一份课件

每个段落可填 `speakerNotes`（最多 6,000 字符），每课可填 `teaching` 对象，其中 `preparation` 和 `recording` 为备课、录制脚本文本（各最多 40,000 字符），`cover` 为 SVG 封面文本（最多 400,000 字符）。含上述字段的课件导入后，教师端编辑原稿，学生端自动展示公开内容。学生版在解析、导出和发布时均移除这些字段及练习答案、解析。普通课包保留原有自学行为。

标题以 `01 ·`、`02 ·` 等数字和间隔号开头的段落作为投屏页，准备与评分等未编号段落保留在连续阅读中。没有编号的课按段落投屏。所有正文均为公开内容，请勿在这里填写讲师备注。

## 旧版自包含课件与导入后的数据格式

扩展名为 `.oicourse`。使用 UTF-8。允许任意学科，学科名称不会限制可用的章节、题型或媒体。课程内容与学习进度分开存储。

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
- `media` 每课最多 12 项，每项含 type（image、audio 或 video）、title、相对路径 path。可以附加 transcript、captions 和 base64。字幕条目为 `{"start":0,"end":1.5,"text":"示例"}`，时间按秒计算。
- 可选的 `blockOrder` 记录展示顺序。每个 `section` 从 sections 取下一段，每个 `media` 从 media 取下一项，两组必须恰好取完。例如 `["section","media","section"]` 在两段正文之间展示一项媒体。旧课程不含该字段时保留原来的课时媒体区。
- 支持图片 JPG、JPEG、PNG、GIF、WebP、AVIF，音频 WAV、MP3、M4A、OGG、WebM 和视频 MP4、WebM、OGV。实际解码能力取决于浏览器或宿主。单个媒体不超过 32 MiB，包含编码后的媒体在内，整个 JSON 最多 48 MiB。
- 外部资源放在清单同级的 media 目录中。导入目录时请仅放一份清单，示例可任选 [英语](english.oicourse) 搭配 [音频](media/walk.wav)，或 [Rust](rust.oicourse) 搭配 [视频](media/twice.webm)。仅导入清单时可以手动选取媒体播放。需要发布或分享完整课包时，请用目录导入并保留内嵌媒体。

「导出课程」生成加密 ZIP。编辑器的「导出草稿」生成可编辑的 .oicourse 文件，外部文件需单独保留。受密码保护的课件草稿沿用已有凭据，保存为加密 ZIP。
