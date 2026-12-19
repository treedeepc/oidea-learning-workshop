// Convert the existing web lesson source and its Atlas exercise bank to one editable master.
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
import {importFiles,exportZip,fromProject} from "../app/archives.js";
import {studentCopy,parseCourse} from "../app/atlas-course-format.js";
import {flat} from "../app/ui.js";

const [web,project,output]=process.argv.slice(2);
if(!output)throw Error("node tools/courseware.mjs <web-courseware> <AI课程> <output.zip>");
const data=JSON.parse(readFileSync(join(web,"data/lessons.json"),"utf8"));
const master=await fromProject(async name=>readFileSync(join(project,name)));
assert.ok(master.practiceArchive,"Declare the public resource files in the course project before building");
const original=studentCopy(master);
assert.equal(data.length,flat(master).length);
let pages=0;
for(const lesson of flat(master)){
 const row=data.find(r=>r.id===lesson.id);
 assert.ok(row&&lesson.title.includes(row.title),lesson.id);
 const slides=lesson.sections.filter(s=>/^\d+\s*·/.test(s.title));
 assert.equal(slides.length,row.slides.length);
 row.slides.forEach((slide,i)=>{
   assert.ok(slides[i].title.includes(slide.title),lesson.id+" "+slide.title);
   const normalize=text=>text.replace(/\s+/g,"");
   assert.ok(!slide.speaker_notes||!normalize(slides[i].body).includes(normalize(slide.speaker_notes)),
     lesson.id+" · move the speaker script out of the public lesson before exporting");
   slides[i].speakerNotes??=[slide.speaker_notes,slide.question&&"课堂提问　"+slide.question].filter(Boolean).join("\n\n");
   pages++;
 });
 const video=row.video;
 lesson.teaching??={
   preparation:[
     "## 课前准备",
     ...row.prep.map(x=>x.minutes+" 分钟　"+x.task+"\n检查　"+x.check),
     "## 授课流程",
     ...row.agenda.flatMap(x=>["### "+x.topic+" · "+x.minutes+" 分钟",x.teacher_script,"学员操作　"+x.learner_action+"\n检查　"+x.evidence]),
     "## 演示步骤",
     ...row.demo_steps.map((x,i)=>(i+1)+". "+x.action+"\n预期　"+x.expected),
     "## 问题处理",
     ...row.troubleshooting.map(x=>[x.problem||x.symptom,x.cause,x.handling||x.fix,x.check||x.verify].filter(Boolean).join("\n")),
     "## 资料索引",...row.material_paths,row.source_ref
   ].join("\n\n"),
   recording:["## "+video.title,video.estimated_video_minutes+" 分钟 · "+row.recording_status,
     "## 开场口播",video.opening_script,"## 录制分镜",
     ...video.recording_segments.flatMap((x,i)=>["### 镜头 "+(i+1)+" · "+x.minutes+" 分钟",x.shot,x.script,x.pause_prompt])
   ].filter(Boolean).join("\n\n")
 };
 lesson.teaching.cover??=readFileSync(join(web,"covers/lessons",lesson.id+".svg"),"utf8");
}
const checked=parseCourse(master);
assert.deepEqual(studentCopy(checked),original,"Public content must match the learner edition exactly");
const bytes=await exportZip(checked);
assert.deepEqual(await importFiles(new File([bytes],"master.zip")),checked);
writeFileSync(output,bytes);
console.log({lessons:data.length,pages,exercises:flat(master).flatMap(l=>l.exercises).length,bytes:bytes.length});
