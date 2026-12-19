import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,readdirSync,statSync} from "node:fs";
import {resolve,relative,join} from "node:path";
import {ZipReader,ZipWriter,Uint8ArrayReader,Uint8ArrayWriter,TextReader} from "@zip.js/zip.js/lib/zip-core-native.js";
import {importFiles,exportZip,fromProject,projectFiles} from "../app/archives.js";
import {parseCourse,studentCopy} from "../app/atlas-course-format.js";
import {fillSamples,sampleFiles,samplePath} from "../app/samples.js";
import {starter,manifestName} from "../app/template.js";
import {english,rust} from "../app/catalog.js";
assert.equal(manifestName,"course.oicourse");
const asFile=data=>new File([data],"example.zip");
const loadSample=name=>readFileSync("docs/media/"+name,"base64");
const sample=await fillSamples(starter(),loadSample);
const full=parseCourse(sample);
const master=structuredClone(full);
const lesson=master.stages[0].lessons[0];
lesson.sections[0].speakerNotes="private speech";
lesson.teaching={preparation:"private plan",recording:"private script",cover:"private cover"};
const project=projectFiles(master);
assert.deepEqual(await fromProject(name=>project.get(name)),master);
assert.deepEqual(studentCopy(master),studentCopy(full));
assert.deepEqual(await importFiles(asFile(await exportZip(studentCopy(master)))),studentCopy(full));
const files=projectFiles(sample);
assert.deepEqual(await fromProject(p=>files.get(p)),full);
for(const name of sampleFiles)assert.ok(readFileSync("docs/media/"+name).equals(files.get(samplePath(name))));
assert.equal(JSON.parse(new TextDecoder().decode(files.get(manifestName))).workshopSamples,undefined);
await assert.rejects(importFiles([new File([files.get(manifestName)],"course.atlas-course.json")]),/oicourse/);
const native=projectFiles(starter(),{template:true});
assert.deepEqual(await fromProject(p=>native.get(p),loadSample),full);
const repeated=starter();
repeated.stages[0].lessons[0].media=Array(10).fill(repeated.stages[0].lessons[4].media[0]);
await assert.rejects(fillSamples(repeated,loadSample),/48 MiB/);
await assert.rejects(fromProject(p=>p===samplePath("test.mp3")?null:files.get(p)),/找不到/);
assert.deepEqual(await importFiles(new File([JSON.stringify(sample)],"single.oicourse")),full);
for(const name of ["course.atlas-course.json","single.json","old.study.json"])await assert.rejects(importFiles(new File([JSON.stringify(sample)],name)),/oicourse/);
await assert.rejects(importFiles(new File([files.get(manifestName)],manifestName)),/外部正文/);
const make=async list=>{
 const z=new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false});
 for(const [k,v,opts] of list)await z.add(k,new Uint8ArrayReader(v),opts);
 return asFile(await z.close());
};
assert.deepEqual(await importFiles(await make([...files].map(([k,v])=>["课程/"+k,v]))),full);
assert.deepEqual(await importFiles(await make([...files])),full);
assert.deepEqual(await importFiles(await make([...files].map(([k,v])=>["课程\\"+k.replaceAll("/","\\"),v]))),full);
for(const p of ["../danger.txt","media/../../bad","lessons/CON.md","C:/abc.md","/root"]){
 await assert.rejects(importFiles(await make([...files,[p,new Uint8Array(2)]])));
}
await assert.rejects(importFiles(await make([...files,["README.MD",new Uint8Array(5)]])),/重名/);
await assert.rejects(importFiles(await make([...files,["copy.oicourse",files.get(manifestName)]])),/一份/);
await assert.rejects(importFiles(await make([...files,["link",new Uint8Array(4),{unixMode:0o120777}]])),/符号链接/);
await assert.rejects(importFiles(await make([...files].filter(([p])=>p!=="lessons/01/02/01.md"))),/找不到/);
const evil=JSON.parse(new TextDecoder().decode(files.get(manifestName)));
evil.stages[0].lessons[0].lessonPath="lessons/../../.env";
await assert.rejects(fromProject(p=>{assert.equal(p,manifestName);return new TextEncoder().encode(JSON.stringify(evil));}));
await assert.rejects(importFiles(await make([["course.atlas-course.json",files.get(manifestName)]])),/oicourse/);
console.log("PASS .oicourse, JSON rejection, project folder, nested ZIP and invalid package checks");
mkdirSync("dist",{recursive:true});
for(const [name,pkg] of [["sample-course",full],["english",english()],["rust",rust()]]){
 const bytes=await exportZip(pkg);
 const archive=new ZipReader(new Uint8ArrayReader(bytes),{useWebWorkers:false});
 const entries=await archive.getEntries();await archive.close();
 const result=await importFiles(asFile(bytes));
 assert.deepEqual(result,pkg);
 const copy=studentCopy(pkg);
 assert.deepEqual(await importFiles(asFile(await exportZip(copy))),copy);
 writeFileSync("dist/"+name+".zip",bytes);
 console.log("PASS",name,entries.length,"files",bytes.length,"bytes, full and student round trip");
}
if(process.argv.includes("--native")){
 const folder=readFileSync("target/generated-path.txt","utf8").trim();
 for(const name of ["摄影入门","Photo Studio"]){
   const root=resolve(folder,name), items=[];
   for(const file of readdirSync(root,{recursive:true})){
     if(!statSync(join(root,file)).isFile())continue;
     const f=new File([readFileSync(join(root,file))],file.split(/[\\/]/).pop());
     Object.defineProperty(f,"webkitRelativePath",{value:name+"/"+file.replaceAll("\\","/")});
     items.push(f);
   }
   const p=await importFiles(items,loadSample);
   const media=p.stages[0].lessons.flatMap(l=>l.media);
   assert.deepEqual(media.map(m=>m.path),sampleFiles.map(samplePath));
   for(const [i,m] of media.entries())assert.ok(m.base64===loadSample(sampleFiles[i]));
   assert.equal(p.title,name);assert.equal(p.subject,'Art "Photo"');
   assert.equal(p.stages[0].lessons[0].title,starter(name==="Photo Studio").stages[0].lessons[0].title);
   assert.deepEqual(await importFiles(asFile(await exportZip(p))),p);
   console.log("PASS OpenIDEA scaffold → directory → ZIP",name);
 }
}
