import {tr} from "./i18n.js";
import {path} from "./atlas-course-format.js";

// Project layout only. Imported courses and the encrypted transport remain atlas.course v1.
export const fileLimit=4*1024*1024;
const invalid=id=>Error(tr("课时文件与清单不匹配或内容不完整。")+" "+(id||""));
const object=v=>v&&typeof v==="object"&&!Array.isArray(v);
function paths(id,student){
 if(typeof id!=="string"||id.length>96||!/^[\p{L}\p{N}][\p{L}\p{N}\p{M}._-]*$/u.test(id))throw invalid(id);
 const stem=/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(id)?"_"+id:id;
 return {lessonPath:path("lessons/"+stem+".oilesson"),...(!student&&{teachingPath:path("teaching/"+stem+".oiteach")})};
}
function keys(items,prefix){
 const used=new Set(items.map(item=>item.key).filter(Boolean));
 let n=0;
 for(const item of items)if(!item.key){
   while(used.has(prefix+(++n))){}
   item.key=prefix+n;
 }
}

// Keys travel with their blocks through drag, insertion and deletion.
export function splitLesson(lesson,student){
 const {id,title,minutes,teaching={},...content}=lesson;
 const ref={id,title,minutes,...paths(id,student)};
 const speakerNotes={},answers={};
 keys(content.sections,"s");keys(content.exercises,"q");
 const sections=content.sections.map(({speakerNotes:notes,...section})=>{
   if(notes!==undefined)speakerNotes[section.key]=notes;
   return section;
 });
 const exercises=content.exercises.map(({answer,explanation,...question})=>{
   answers[question.key]={answer,explanation};
   return question;
 });
 const files=[[ref.lessonPath,{id,...content,sections,exercises}]];
 if(!student)files.push([ref.teachingPath,{id,...teaching,speakerNotes,answers}]);
 return {ref,files};
}
export function splitProject(course,write,unchanged=()=>false){
 const {stages,...header}=course;
 const student=course.edition==="student";
 const seen=new Set();
 return {...header,projectVersion:2,stages:stages.map(stage=>({...stage,lessons:stage.lessons.map(lesson=>{
   const {id,title,minutes}=lesson;
   if(unchanged(lesson))return {id,title,minutes,...paths(id,student)};
   const {ref,files}=splitLesson(lesson,student);
   for(const [name,value] of files){
     const key=name.normalize().toLowerCase();
     if(seen.has(key))throw invalid(lesson.id);
     seen.add(key);
     write(name,JSON.stringify(value,null,2));
   }
   return ref;
 })}))};
}

function joinLesson(ref,content,privateData){
 const {id,title,minutes}=ref;
 if(!object(content)||content.id!==id||!Array.isArray(content.sections)||!Array.isArray(content.exercises)||
    "teaching" in content||"speakerNotes" in content||"answers" in content)throw invalid(id);
 const {speakerNotes={},answers={},id:owner,...teaching}=privateData||{};
 if(privateData&&(owner!==id||!object(speakerNotes)||!object(answers)))throw invalid(id);
 const used=new Set();
 function check(item,prefix){
   if(!object(item)||typeof item.key!=="string"||!item.key.startsWith(prefix)||!/^[sq][1-9]\d*$/.test(item.key)||used.has(item.key))throw invalid(id);
   used.add(item.key);
 }
 for(const section of content.sections){
   check(section,"s");
   if("speakerNotes" in section)throw invalid(id);
   if(Object.hasOwn(speakerNotes,section.key))section.speakerNotes=speakerNotes[section.key];
 }
 for(const exercise of content.exercises){
   check(exercise,"q");
   if("answer" in exercise||"explanation" in exercise)throw invalid(id);
   if(privateData){
     const solution=answers[exercise.key];
     if(!object(solution))throw invalid(id);
     exercise.answer=solution.answer;exercise.explanation=solution.explanation;
   }
 }
 if(Object.keys(speakerNotes).some(k=>!k.startsWith("s")||!used.has(k))||
    Object.keys(answers).some(k=>!k.startsWith("q")||!used.has(k)))throw invalid(id);
 return {...content,id,title,minutes,...(Object.keys(teaching).length&&{teaching})};
}

export async function expandProject(raw,read){
 if(raw?.projectVersion===undefined)return raw;
 if(raw.projectVersion!==2||raw.format!=="atlas.course"||raw.schemaVersion!==1||!Array.isArray(raw.stages)||raw.practiceArchive!==undefined)throw invalid();
 const student=raw.edition==="student",seen=new Set();
 for(const stage of raw.stages){
   if(!Array.isArray(stage?.lessons))throw invalid();
   for(const ref of stage.lessons){
     const expected=paths(ref?.id,student),key=expected.lessonPath.normalize().toLowerCase();
     if(seen.has(key)||seen.size>=500||ref.lessonPath!==expected.lessonPath||ref.teachingPath!==expected.teachingPath||
       Object.keys(ref).some(k=>!["id","title","minutes","lessonPath","teachingPath"].includes(k)))throw invalid(ref.id);
     seen.add(key);
   }
 }
 const {projectVersion,stages,...course}=raw;
 course.stages=[];
 for(const stage of stages){
   const lessons=[];
   for(const ref of stage.lessons){
     const content=await read(ref.lessonPath);
     const teaching=student?null:await read(ref.teachingPath);
     if(!student&&!object(teaching))throw invalid(ref.id);
     lessons.push(joinLesson(ref,content,teaching));
   }
   course.stages.push({...stage,lessons});
 }
 return course;
}
