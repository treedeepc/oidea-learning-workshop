// Convert an existing .oicourse project without rewriting its lesson text or media.
// Write a separate output tree first. Compare both roles before replacing any source manifest.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {resolve,join,dirname} from "node:path";
import assert from "node:assert/strict";
import {fromProject} from "../app/archives.js";
import {splitProject} from "../app/project-format.js";
import {manifestName,instructions,mediaGuide} from "../app/template.js";
import {studentCopy} from "../app/atlas-course-format.js";

const [source,destination]=process.argv.slice(2);
if(!destination)throw Error("node tools/split-project.mjs <source> <new directory>");
const root=resolve(destination);
assert.ok(!existsSync(root),"Choose an unused output directory");
const files=new Map();
const master=await fromProject(async name=>{
 const bytes=readFileSync(join(source,name));files.set(name,bytes);return bytes;
});
const raw=JSON.parse(files.get(manifestName).toString("utf8").replace(/^\uFEFF/,""));
assert.equal(raw.projectVersion,undefined,"Already split");
if(raw.practiceArchive){
 if(!raw.resourceFiles?.length){
   raw.practicePath="resources/practice.zip";
   files.set(raw.practicePath,Buffer.from(raw.practiceArchive,"base64"));
 }
 delete raw.practiceArchive;
}
const manifest=splitProject(raw,(path,text)=>files.set(path,Buffer.from(text)));
files.set(manifestName,Buffer.from(JSON.stringify(manifest,null,2)));
files.set("README.md",Buffer.from(instructions));
files.set("media/README.md",Buffer.from(mediaGuide));
const check=async read=>{
 const imported=await fromProject(read);
 assert.deepEqual(imported,master);
 assert.deepEqual(studentCopy(imported),studentCopy(master));
};
await check(name=>files.get(name));
mkdirSync(root);
for(const [name,data] of files){
 const p=join(root,name);
 mkdirSync(dirname(p),{recursive:true});
 writeFileSync(p,data,{flag:"wx"});
}
await check(name=>readFileSync(join(root,name)));
console.log("PASS identical master and student content",root,manifest.stages.flatMap(g=>g.lessons).length,"lessons",files.get(manifestName).length,"manifest bytes");
