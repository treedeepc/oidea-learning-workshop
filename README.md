# Learning Workshop · 学习工坊

OpenIDEA 独立插件，标识为 `treedeep.study`。当前版本 0.1.8。Atlas 仅展示介绍页。

## 权限说明 · Capabilities and permissions

学习工坊仅要求本地存储权限。拒绝全部可选权限后，仍可离线学习内置课程、手动选择 ZIP 导入、做练习和记笔记。可在 OpenIDEA 的「设置 → 插件」中管理授权。

Only `storage` is required. You can decline all four optional grants in [`plugin.toml`](plugin.toml) and still study built-in courses, import a ZIP through the file picker, complete exercises and take notes offline.

| Capability | What Learning Workshop uses it for | If declined |
| --- | --- | --- |
| `storage` (required) | Keeps the course library, progress, notes, classroom records and settings in OpenIDEA’s local plugin storage. | OpenIDEA cannot enable the plugin without this grant. |
| `net:ask` (optional) | OpenIDEA asks per host. The configured model endpoint receives the topic you confirm for AI research. The configured classroom relay handles enrollment, course transfers, submissions and feedback. The plugin accepts HTTPS or loopback HTTP. | Declining the capability blocks both services. Denying a specific host blocks requests to that host only. Offline study still works. |
| `secrets` (optional) | OpenIDEA stores the model API key as `study-model-key` in the system keychain and inserts it into the model request’s Authorization header. The plugin cannot read back the stored key. | The plugin cannot save or use the model key, so in-lesson AI research is unavailable. Classroom access does not require this key. |
| `project.read` (optional) | Reads the open project’s course manifest, linked lessons, teaching files, resources and media for editing, import and export. MCP tools also use it to read course content or include project media. | Current-project import, loading linked files, project export and MCP reads are unavailable. You can still choose a self-contained course file or ZIP manually. |
| `project.write` (optional) | Saves lesson edits to `lessons/*.oilesson`, `teaching/*.oiteach` and linked Markdown or text files under `lessons/`. Saving also needs `project.read` to check for conflicting edits. | The editor cannot write these changes back to the project. With read access you can still view the files. You can also edit and save a separate course-library copy. |

## 开始使用

### 管理课程

在首页或「我的课程」右键课程卡片，或点卡片右上角的「…」。详情页也可右键课时列表或点「…」。键盘可用 Shift+F10 打开菜单，用方向键选择，Esc 关闭。

- 归档仅影响当前端。在「我的课程 → 已归档」恢复后，课程会重新出现在当前课程中。
- 移除内置课程或学生端的共用课件后，可从「我的课程 → 已移除」恢复。学生端移除共用课件不影响教师原稿。
- 移除独立导入的课包会删除本机课程副本。教师端移除共用原稿会同时移除本机学生视图。请先保留课包，之后可重新导入。学习记录、笔记、原始文件和已发布的教室课程均保留。

### 一套课件，两种视图

导入含讲师资料的 ZIP 或项目一次，即可在同一课内切换学生端和教师端。两端共用公开课文，单独保存学习进度、作答和笔记。学生端可接续相同课程 ID 的旧学员版记录。普通自学包沿用各自课程库。

左侧按课号、标题或阶段筛选。中间切换逐页课件、连续阅读、练习与作业、资料与工具。右侧可跳到本课任意一页、记笔记。窄窗口会折叠目录，把大纲和笔记放到正文下方。投屏时用左右方向键或 Page Up、Page Down 翻页，Esc 退出。浏览器可打印本课，IDE 可导出 Markdown 打印稿。

课程卡片上的图标和学科分别设置。在「课程信息 → 课程图标」按分类或名称选择 160 个内置图标之一，也可输入一到两个字符。学科在卡片上单独显示为标签。修改学科会保留原来的选择。图标随课程保存和导出。

在「资料与工具」展开项目文件或公开资料中的 .md 文件即可离线预览标题、表格、列表、引用和代码块。点击「源码」查看原文，或「放大阅读」在独立窗口中查看。宽表格可横向滚动。另存文件保留原文。预览不会执行 HTML，也不自动加载远程图片。

教师端可查看逐页讲稿、备课与演示、录制脚本、封面及参考答案。编辑时把讲稿放在对应段落的「本页讲师讲稿」，在课文段落下方的「讲师资料」填写备课和录制脚本。投屏、打印稿和学生导出均不含这些专用字段。发布教室后，原设备上的讲师可自动调取公开内容完全匹配的本地讲稿。

**加密导出课件**　右键课程目录或 `course.oicourse`，或点击编辑器右上角的「加密导出课件」。导出弹窗在课程编辑器中央显示，会包含当前编辑内容和未保存的课文草稿。请另行保存项目。从课程卡片或详情页导出时，会在中央编辑区打开临时标签页，读取课程库中保存的版本。已加密保护的教师资料需要在临时页重新验证。完成或取消后，临时页自动关闭。

**教师端密码可选。** 选择完整课件后，填写教师端密码即可保护讲稿、备课、录制脚本、封面、答案及解析。学生不用输入密码。切回学生端或重新加载后教师资料会重新锁定。留空时课包仍自动加密，任何拿到完整包的人都能进入教师端。每次导出单独设置密码，忘记密码需从原始项目重新导出。

保护只作用于新导出的文件。保留原项目备份，检查学生可读的正文、附件和媒体。教室只发布学生内容。编辑项目、示例 ZIP 和 MCP 建课输出均为可编辑源文件，分发前请在学习工坊中加密导出。

### 安装与使用

课程模板使用 OpenIDEA 插件 API 1.24，安装前请确认宿主支持该版本。通过 OpenIDEA 插件管理从本地安装 `treedeep.study-0.1.8.oiplugin`。双击 .oicourse 文件直接打开课程编辑器。从右侧打开学习工坊。也可直接打开 `web/study.html`，或使用下文中转服务首页。插件存储和浏览器存储互相独立。

- **界面语言**　在「设置 → 界面语言」选择简体中文、English 或跟随系统，保存后即时生效。默认按宿主或浏览器语言选择，非中文环境使用英文。切换时会保留课时与原文。内置课程目录有中英文，讲解主要使用中文。
- **自学**　内置英语 6 个阶段、120 课、1,200 道练习，Rust 8 个阶段、100 课、603 道练习。Rust 第 89 至 98 课讲解声明宏和过程宏。两门课分别有一段离线音频和视频示例。系统语音跟读取决于本机安装的语音包。部分课共用阅读材料或实验项目，课时是建议用时。
- **OpenIDEA AI 对话**　启用 IDE MCP 后，可以直接让 AI 编写课件并打包为 ZIP。下方有可复制的对话示例。
- **课内联网补充**　使用插件设置中的模型地址、名称和密钥。进入课文展开「AI 联网补充」，核对公开主题后点击检索。Responses 使用 web_search，聊天接口能否检索取决于服务商。浏览器独立版没有宿主密钥功能。浏览、记笔记和练习不要求配置模型。
- **教师**　切换教师端，在「设置」保存默认中转地址。制作课程或导入课包，在「创建教室」填写教师建室密钥，进入教室发布学生版并指定开放时间。学生版去掉练习的答案和解析字段。发布前请检查正文、项目文件和媒体是否含有不宜分享的内容。相同学生版内容按摘要复用，只需上传一次。
- **学生**　输入教师提供的服务地址、昵称和一个码。J 开头的教室码从签发起 24 小时有效，进入后选择课程。K 开头的课程码仅进入指定课程，在开放期间可以重复使用。换码后在同一设备输入原昵称和新教室码可继续使用原来的教室记录。答题后点击「提交本课作业」，从「我的教室」查看教师反馈。

## 编辑课程

教师端的「编辑课程」在独立页面打开。左侧选阶段和课时，右侧切换内容块、媒体库和练习。保存并预览会更新本地课程库，内置课程和学生版保存为副本。

在 OpenIDEA 中双击项目根目录的 `course.oicourse`，直接编辑课程信息和内容块。按 Ctrl+S 保存清单。项目使用 .oicourse 清单，独立的 .json 课程文件已停止支持。

新建项目按课时拆分。主清单只保留课程信息、目录和资源引用。公开课时保存在 `lessons/<课号>.oilesson`，讲稿、备课、录制脚本、参考答案和解析保存在 `teaching/<课号>.oiteach`。课时资料自动保存，目录修改使用 IDE 保存。支持直接导入未加密的项目 ZIP，每个 ZIP 包含一份清单。原项目和普通 ZIP 中的讲师资料可直接读取，请勿作为受保护的课件发给学生。

在「课程信息 → 公开资料」中逐行填写 `resources/` 下的相对路径。右键项目导出时会重新读取列出的文件。学生和讲师均可在「资料与工具」搜索、预览和下载。原始作业单请放在 `resources/assignments/<课时 ID>.md` 并列入清单。详见[课程包目录和分发格式](docs/course-format.md)。

- 外部课文直接显示在「内容块」里。允许项目读取后可打开清单同目录下 `lessons/` 中的 Markdown 或 TXT。点击「保存课文」或在正文框按 Ctrl+S 会使用项目写入权限单独写回对应文件。改过多篇可点「保存全部课文」。切换课时保留草稿，关闭页面前请保存。导出清单草稿不含外部课文。
- 每个内容块下方都可插入段落、图片、音频或视频。拖动左上角六点手柄，或点右上角的上下箭头调整顺序。媒体库集中管理本课素材。
- 在课程库中插入素材会打开本机文件选择器。在项目「页面编辑」中，请把素材放在清单旁的 `media/` 目录或子目录中，点击要插入的类型，再点文件名。新文件可用「刷新列表」查找。原来只填写了目录的条目可点「选择项目文件」修正。
- 学生端与教师端共用保存的内容块顺序。连续阅读中穿插展示，逐页课件与投屏中每块显示一页。项目清单保存后需重新导入以更新课程库，已发布的教室课件需另行更新。
- 在「媒体库」中预览内嵌媒体、离线示例和项目 `media/` 下的文件。宿主直接读取单个文件上限为 16 MiB，较大的媒体可手动选择预览（上限 32 MiB）。预览不会把媒体写入清单。

「校验清单」检查结构，导入课程时检查引用的文件。项目修改后请重新导入以更新课程库。

## 创建、导入和导出课程

教师端侧栏的「创建课程包」提供分步指南，可下载示例项目，展开课时和媒体示例，并直接打开导入窗口。

1. 在 OpenIDEA 欢迎页或「文件 → 新建项目」选择「Learning Workshop」。输入项目名称和任意学科，选择中文或英文示例。模板自带两课文字练习、一课音频、两课视频和编写说明。无需另装课程脚手架工具。
   新建项目中的演示媒体由插件离线提供。下载示例项目后，三个原始文件位于 `media/samples/`，可以独立使用。向导说明和字段跟随 OpenIDEA 的界面语言，课文语言由示例语言选项决定。
2. 编辑根目录的 `course.oicourse`，在 `lessons/` 填写正文，在 `media/` 放入需要的图片、音频和视频，保存修改。打开项目不会自动读取或上传内容。
3. 在学习工坊选择「导入课程 → 当前项目」。需要允许项目读取权限。也可以从「选择课程目录」导入整个目录，或直接选择 ZIP 和自包含的 .oicourse 文件。没有 OpenIDEA 时，在导入窗口下载示例 ZIP，解压后可继续编写。
4. 从「我的课程 → 查看课件 → 导出课程」选择完整课件或仅学生版，导出加密 ZIP。学习工坊从 0.1.1 起可直接打开加密课件。项目改动后重新导入可保留相同课时 ID 的学习进度。导出不收集项目中的无关文件、本地作答和笔记。

## 两类局域网互传

| 场景 | 如何操作 | 是否联系教室服务器 |
| --- | --- | --- |
| 学生个人课包 | 在「我的课程」打开自己导入的课包，点击「局域网分享」。接收者从「我的课程 → 局域网接收」粘贴邀请、核对信息、确认接收，把回复交给发送者。发送者粘贴回复再确认发送。 | 全程不需要服务器和教师确认。直连失败不会自动上传。 |
| 教室课包 | 同一课程中的一方打开「共享给局域网同学」，另一方勾选优先局域网。没有合适的节点时由服务器提供课包。 | 需要。下载者用有效的教室码或课程码申请授权，分享者在发送首个分片前由服务器再次核验并消耗一次性许可。过期或下架后不能通过缓存重新进入。 |

个人课包传输时只分享课程文件本身，包含该版本自带的答案和内嵌媒体。笔记、学习记录、作答和密钥不进入课包。配对信息包含网络连接信息，请只在可信设备间私下交换，双方保持窗口打开，在五分钟内完成。直连使用 WebRTC 本地候选地址，不配置 STUN 或 TURN。设备隔离、防火墙、宿主限制等可能阻止直连。

学生和教师导入的课程分库存放。学生身份不能上传课包，也不能调用教师发布或批改接口。教室课包不能从个人分享入口转发。角色切换用于界面分工，共用机器请使用不同的系统用户或浏览器配置文件。设备上的会话、已下载内容和作业需妥善保管。授权检查不能阻止已经拿到内容的人另行复制。首次使用请用测试数据验证部署。

## 启动 Rust 中转服务

Windows 预览包请先解压到可写目录。在该目录的 PowerShell 中运行以下命令，按提示输入至少 16 个字符的教师建室密钥。请将密钥保存在安全位置，勿发给学生。

```powershell
.\start-relay.ps1
```

浏览器访问 http://127.0.0.1:7860/ 。按 Ctrl+C 停止。局域网测试时可用 `-BindAddress "0.0.0.0:7860"`，学生浏览器打开教师电脑的实际局域网地址。HTTP 仅用于本机或隔离测试环境。插件允许回环 HTTP 和 HTTPS，跨设备建议统一使用 HTTPS。

公网部署时，运行一个服务进程，绑定回环地址，通过现有 HTTPS 反向代理转发根路径、`/health` 和 `/api/v1/*`。客户端使用同一 HTTPS 域名。浏览器版直接打开目标服务器首页，跨服务器配置使用插件。上线前请配置请求限速、磁盘配额、数据库备份和保留策略，避免把请求体中的密钥、邀请码、令牌和作业写入访问日志。当前版本不包含公网托管、账号恢复或多实例信令同步。

| 环境变量 | 含义 |
| --- | --- |
| STUDY_TEACHER_KEY | 创建教室所需密钥，服务启动时必填 |
| STUDY_BIND | 默认 127.0.0.1:7860 |
| STUDY_DB | 默认 sqlite://study.db?mode=rwc，持久化教室、教材、作业与授权数据 |

## 课程包和开发

[课包结构与示例](docs/course-format.md)。在插件目录使用 Bun 安装锁定依赖。Node 需支持内置 SQLite 和 JSON 模块。先运行页面构建，再编译服务和打包插件。构建会从 docs/media 读取 test.mp3、test1.mp4、test2.mp4，生成按需加载的 web/samples/ 资源。浏览器版请保留整个 web 目录。中转服务的首页和演示媒体可公开访问，部署前请确认样例允许分发。测试用例启动独立临时数据库和随机端口。

```powershell
bun install --frozen-lockfile
node tools/generator.mjs --check
bun tools/build.mjs
node tools/export.mjs
node tests/archives.mjs
node tests/course-ui.mjs
node tests/editor.mjs
node tests/player.mjs
cargo test --locked
cargo build --manifest-path server/Cargo.toml --locked
node tests/relay.mjs
node tests/edge.mjs
node tests/offline.mjs
node tests/personal.mjs
node tests/locale.mjs
cargo build --release --manifest-path server/Cargo.toml --locked
cargo build --locked --release --target wasm32-wasip2
```

标准版打包请先把生成的 `openidea_plugin_treedeep_study.wasm` 复制到 `dist/plugin.wasm`，再运行 `node tools/market.mjs`。脚本会打印一个临时目录，将该目录交给 `openidea-plugin pack` 即可。打包时保留插件清单声明的独立编辑页。

浏览器测试需 Playwright 和 Chromium，也可用 ATLAS_PLAYWRIGHT_MODULE 指向 Playwright 模块，用 ATLAS_CHANNEL 选择 msedge。

## 在 OpenIDEA 的 AI 对话中制作课件

在受信任的项目中启用学习工坊、IDE MCP，并让当前 AI 会话使用 OpenIDEA 的 MCP 服务。直接在对话中输入需求。

> 用学习工坊为零基础学生做一份 3 课时的摄影入门课件，依次讲构图、光线和曝光。每课包含讲解、示例、选择题和实践题，附答案与解析。调用 treedeep_study__create_package 生成完整版 ZIP，返回文件路径。

> 根据当前项目的课程目录，读取第二课，增加一段详细示范和两道练习，单独打成学生版 ZIP，保留原项目。

| MCP 工具 | 用途 |
| --- | --- |
| `treedeep_study__create_package` | AI 提交完整的阶段、课文及练习，插件校验后创建 ZIP。默认完整版，`edition: "student"` 去掉练习答案和解析。 |
| `treedeep_study__course_outline` | 读取当前项目根目录 `course.oicourse` 的课程目录和课时 ID。 |
| `treedeep_study__read_lesson` | 按 `lessonId` 读取课文、目标和练习题干，包括 `lessons/` 下的 Markdown 和 TXT 正文。 |

聊天模型负责编写内容，插件在本地打包，无需再次配置插件模型。单次工具参数最多 1 MiB，大课程可分卷。纯文字制包无需项目读写权限。读取课程或加入音视频须允许项目读取。AI 可引用项目 `media/` 下已有的音视频，去重后合计最多 12 MiB。工具不下载远程文件，也不合成音视频。读取内容会返回当前 AI 会话，请注意课程资料的使用范围。

成功后按返回的完整路径在「导入课程 → 选择课程文件」选择文件。ZIP 位于插件本地数据目录，同一课程重复生成会使用新文件名。卸载前请把要长期保留的课件另存。工具不会上传、自动入库或发布到教室。分享学生版前仍需检查正文和媒体中是否有答案。

示例参数见 `tests/mcp-course.json`，媒体示例来自 `docs/media/`。运行 `cargo test --locked` 和 `node tests/mcp.mjs` 检查生成的两种课包能否导入并重新导出。
