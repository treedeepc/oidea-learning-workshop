import {sampleFiles,samplePath} from "./samples.js";
export const manifestName="course.atlas-course.json";
export const instructions=`# Learning Workshop · 课程项目

1. 编辑 course.atlas-course.json 中的课程名称、学科和简介。课程 id 发布后保持不变，每次修订更新 version。
2. stages 数组按顺序列出阶段，lessons 列出课时。新增课时可复制一条，改用唯一的 id 和新的正文路径。minutes 是建议分钟数，objectives 是目标，prerequisites 只能引用前面的课时。
3. 在 lessons/ 内编写 UTF-8 正文。sections 使用 type、title 和 path。也可用 body 直接填写正文，二选一。可用类型有 text、reading、dialogue、code、diagram。Markdown 文件按文本展示，代码不执行。
4. exercises 是练习。choice 的 answer 从 0 开始计数，practice 等开放题用文本作答。自学版提供 explanation。导出学生版会移除练习的答案和解析，请另行核对正文。
5. 音视频放入 media/。在对应课时的 media 数组中添加条目，例如 {"type":"audio","title":"朗读","path":"media/audio/intro.mp3"} 或 {"type":"video","title":"演示","path":"media/video/demo.mp4"}。可附 transcript 和 captions。单段媒体最多 32 MiB，含媒体编码的完整课程 JSON 最多 48 MiB。
6. 保存文件，在学习工坊的「导入课程」中选择「当前项目」或选择整个目录。课程详情可导出 ZIP。ZIP 必须包含一份 .atlas-course.json 清单，其余文件使用相对路径。导入会创建本地副本，修改项目后需要重新导入。

7. 若清单含 workshopSamples 标记，media/samples/ 中的演示资源由插件离线提供。ZIP 包含实际文件。替换示例请改用 media/ 下的新路径，替换完毕可删除标记。

## Authoring a course

Edit the manifest to set the title, subject, version, stages and lessons. Keep IDs stable. A section has inline body text or a path to a UTF-8 file in lessons/. Put audio and video in media/ and reference their relative paths in each lesson. Choice answers use zero-based indices. Use Import course → Current project or choose the project folder. Export ZIP from the course details page. Reimport after editing the original project.

If the manifest contains workshopSamples, media samples are loaded from the local plugin. The ZIP contains the actual files under media/samples/. To replace a sample, use a different path in media/. Remove workshopSamples once all references have been replaced.
`;
export const mediaGuide="将音频和视频放到此目录，在课时的 media 中引用相对路径。\nPlace media files here and reference their paths in the lesson.\n";

export function starter(english=false){
 const t=(zh,en)=>english?en:zh;
 const demos=[
  [t("音频演示 · 分段听辨","Audio · Listen in sections"),
   t("听出两段声音的差异","Identify differences between two passages"),
   t("先听前 15 秒，再跳转到第 45 秒，听同样长的一段。可以放慢速度重听，留意音量、节奏和停顿。","Listen to the first 15 seconds, then to 15 seconds starting at 0:45. Slow down the recording to check volume, rhythm and pauses."),
   t("写下两处时间点，比较你听到的声音。","Compare what you hear at two timestamps."),
   t("分别记下时间和听到的声音，再指出一处相同点或不同点。","Note each timestamp and sound, then give one similarity or difference.")],
  [t("视频演示一 · 观察画面","Video 1 · Observe a scene"),
   t("用具体细节描述画面","Describe a scene with specific details"),
   t("将视频暂停在第 5 秒和第 20 秒。比较两幅画面中的主体、颜色或位置，区分直接观察与推断。","Pause at 0:05 and 0:20. Compare the subjects, colors or positions. Separate observations from inferences."),
   t("描述两个画面中可以直接看见的细节。","Describe visible details in both frames."),
   t("按时间分别记录画面中的物体或颜色，避免猜测原因。","List visible objects or colors at each time without guessing causes.")],
  [t("视频演示二 · 声画对照","Video 2 · Compare sound and image"),
   t("比较有声与静音观看的体验","Compare viewing with and without sound"),
   t("先静音观看前 20 秒，再打开声音重播。用时间轴定位一个片段，记录声音为画面补充了哪些信息。","Watch the first 20 seconds muted, then replay with sound. Seek to a moment and record what the audio adds."),
   t("选择一个时间点，分别写下看到和听到的内容。","At one timestamp, describe what you see and hear."),
   t("用时间、画面、声音三项记录结果，再说明声音是否改变了你的理解。","Record the time, image and sound, then explain whether the audio changed your interpretation.")]
 ].map(([title,goal,body,prompt,answer],i)=>({
   id:["listen","watch","compare"][i],title,minutes:5,objectives:[goal],
   sections:[{type:"text",title:t("观察任务","Activity"),body}],
   media:[{type:i?"video":"audio",path:samplePath(sampleFiles[i]),title}],
   exercises:[{type:"practice",prompt,answer,explanation:t("对照时间点重播，检查记录是否准确。","Replay at the noted times to check your observations.")}]
 }));
 return {format:"atlas.course",schemaVersion:1,id:"workshop.example",version:"1.0.0",subject:t("通识","General"),
 title:t("我的课程","My course"),description:t("填写课程简介、目标和适合的学习者。","Describe the goals and intended learners."),
 stages:[{id:"basics",title:t("第一阶段 · 入门","Stage 1 · Getting started"),lessons:[{
  id:"observe",title:t("观察与判断","Observation and judgment"),minutes:15,objectives:[t("区分观察与推断","Distinguish observations from inferences")],
  sections:[{type:"reading",title:t("案例","Case study"),body:t("桌上有一杯水，杯壁外有水珠。小明说，刚才有人往杯里加了冰。\n\n杯壁外有水珠可以直接观察。有人加过冰是推断，还需要其他证据。","A glass of water sits on a table. Droplets cover the outside. Alex says somebody just added ice.\n\nThe droplets are observable. The claim about ice is an inference that requires more evidence.")}],
  exercises:[{type:"choice",prompt:t("哪一项可以直接观察？","Which statement is an observation?"),options:[t("有人加过冰","Somebody added ice"),t("杯壁外有水珠","There are droplets on the glass")],answer:1,explanation:t("水珠可见，加冰的过程并未被观察到。","The droplets are visible. Nobody saw the ice being added.")}],media:[]
 },{
  id:"apply",title:t("试一试","Try it"),minutes:10,objectives:[t("用事实支持一个判断","Support a judgment with evidence")],prerequisites:["observe"],
  sections:[{type:"text",title:t("实践","Practice"),body:t("看一看窗外。记录一个你看见的现象，再写下两种可能的解释。","Look outside. Record one thing you can see and suggest two possible explanations.")}],
  exercises:[{type:"practice",prompt:t("怎样验证你的解释？","How could you test your explanation?"),answer:t("地面湿了，可能下过雨，也可能是洒水车经过。可以看看屋檐外的树叶有没有水珠。","A wet street could mean rain or a street cleaner. Check the leaves above the road for drops."),explanation:t("寻找能区分两种解释的证据。","Look for evidence that distinguishes the two explanations.")}],media:[]
 },...demos]}]};
}
