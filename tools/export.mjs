import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {english,rust} from "../app/catalog.js";
import {parseCourse,serializeCourse,studentCopy} from "../app/atlas-course-format.js";
import en from "../app/en.json" with {type:"json"};
mkdirSync("dist",{recursive:true});
for(const [name,pkg,total] of [["english",english(),120],["rust",rust(),100]]){
 const raw=serializeCourse(pkg);
 assert.deepEqual(parseCourse(raw),pkg);
 const lessons=pkg.stages.flatMap(s=>s.lessons);
 assert.equal(lessons.length,total);
 for(const part of [...pkg.stages,...lessons])assert.ok(en[part.title],part.title);
 for(const lesson of lessons)assert.ok(lesson.exercises.length>=(name==="english"?8:5));
 const student=studentCopy(pkg);
 for(const l of student.stages.flatMap(s=>s.lessons))for(const e of l.exercises){
   assert.ok(!("answer" in e)&&!("explanation" in e));
 }
 assert.deepEqual(parseCourse(serializeCourse(student)),student);
 writeFileSync("dist/"+name+".atlas-course.json",raw);
 console.log(name,lessons.length,"lessons",lessons.reduce((n,l)=>n+l.exercises.length,0),"exercises",Buffer.byteLength(raw),"bytes");
}
