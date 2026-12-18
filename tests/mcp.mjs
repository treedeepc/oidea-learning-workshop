// Native host runs can pass the two create_package JSON replies as arguments.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {importFiles,exportZip} from "../app/archives.js";
const fixture=JSON.parse(readFileSync("tests/mcp-course.json","utf8"));
const seen=new Set();
for(const [index,tag] of ["full","student"].entries()){
 const {path,bytes,lessons,published}=JSON.parse(readFileSync(process.argv[index+2]||"target/mcp-tests/"+tag+".json","utf8"));
 assert.equal(published,false);assert.equal(lessons,2);
 assert.ok(!seen.has(path));seen.add(path);
 const data=readFileSync(path);
 assert.equal(data.length,bytes);
 const pkg=await importFiles(new File([data],"learning.zip"));
 assert.equal(pkg.title,fixture.title);
 assert.equal(pkg.edition==="student",index===1);
 for(const [n,stage] of pkg.stages.entries()){
   const original=fixture.stages[n].lessons[0],l=stage.lessons[0];
   assert.equal(l.sections[0].body,original.sections[0].body);
   assert.equal(l.media[0].base64,readFileSync("docs/"+original.media[0].path,"base64"));
   const e=l.exercises[0];
   assert.deepEqual(e.options,original.exercises[0].options);
   if(index){assert.ok(!("answer" in e));assert.ok(!("explanation" in e));}
   else assert.deepEqual(e,original.exercises[0]);
 }
 assert.deepEqual(await importFiles(new File([await exportZip(pkg)],"roundtrip.zip")),pkg);
 console.log("PASS MCP",tag,"ZIP → import → ZIP → reimport, exercises, linked text and media");
}
