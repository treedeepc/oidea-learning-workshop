import {ZipReader,ZipWriter,BlobReader,Uint8ArrayWriter,Uint8ArrayReader} from "@zip.js/zip.js/lib/zip-core-native.js";
import {resourcePaths,resourceZip} from "./resources.js";
import {expandProject,splitProject,fileLimit} from "./project-format.js";
import {parseCourse,serializeCourse,path,readMedia} from "./atlas-course-format.js";
import {manifestName,instructions,mediaGuide} from "./template.js";
import {tr} from "./i18n.js";
import {format,openCourse,sealCourse,envelopeLimit} from "./protection.js";
import {sampleFiles,samplePath,fillSamples} from "./samples.js";

const MiB=1024*1024, limit=48*MiB, maxEntries=4096;
const encoder=new TextEncoder(),decoder=new TextDecoder("utf-8",{fatal:true});
const pad=n=>String(n+1).padStart(2,"0");
const opts={useWebWorkers:false,checkSignature:true};
function checkPath(p){
 path(p);
 if(p.split("/").some(s=>/[. ]$/.test(s)||/[<>|"*]/.test(s)||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s)))throw Error(tr("课包路径无效"));
 return p;
}
export function bytes64(text){
 const binary=atob(text);
 const out=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)out[i]=binary.charCodeAt(i);
 return out;
}

// Same layout for the project wizard, exported ZIP and editable template.
export function projectFiles(source,{template=false}={}){
 const pkg=parseCourse(source);
 serializeCourse(pkg);
 const files=new Map([["README.md",encoder.encode(instructions)],["media/README.md",encoder.encode(mediaGuide)]]);
 for(const [i,stage] of pkg.stages.entries())for(const [j,lesson] of stage.lessons.entries()){
   for(const [k,section] of lesson.sections.entries()){
     section.path="lessons/"+pad(i)+"/"+pad(j)+"/"+pad(k)+(section.type==="code"?".txt":".md");
     files.set(section.path,encoder.encode(section.body));
     delete section.body;
   }
   for(const m of lesson.media){
     checkPath(m.path);
     if(template&&sampleFiles.some(name=>samplePath(name)===m.path)){
       pkg.workshopSamples=true;
       delete m.base64;
       continue;
     }
     if(!m.base64)throw Error(tr("ZIP 需要完整的媒体文件，请导入课程目录后重试。")+" "+m.path);
     const data=bytes64(m.base64);
     const existing=files.get(m.path);
     if(existing&&(existing.length!==data.length||existing.some((b,n)=>b!==data[n])))throw Error(tr("同一路径指向不同文件")+" "+m.path);
     files.set(m.path,data);
     delete m.base64;
   }
 }
 if(pkg.practiceArchive){
   pkg.practicePath="resources/practice.zip";
   files.set(pkg.practicePath,bytes64(pkg.practiceArchive));
   delete pkg.practiceArchive;
 }
 const manifest=splitProject(pkg,(name,text)=>files.set(name,encoder.encode(text)));
 files.set(manifestName,encoder.encode(JSON.stringify(manifest,null,2)));
 return files;
}
const sealedFile="study.encrypted.json";
export async function exportZip(source,password="",credential=null){
 if(source.stages.some(g=>g.lessons.some(l=>l.media?.some(m=>!m.base64))))throw Error(tr("ZIP 需要完整的媒体文件，请导入课程目录后重试。"));
 const envelope=await sealCourse(source,password,credential);
 return zipFiles([[sealedFile,encoder.encode(JSON.stringify(envelope))]],envelopeLimit);
}
export async function sampleProjectZip(source){
 return zipFiles(projectFiles(source));
}
export function projectDraft(course){
 const files=new Map();
 const manifest=splitProject(course,(name,text)=>files.set(name,encoder.encode(text)));
 files.set(manifestName,encoder.encode(JSON.stringify(manifest,null,2)));
 return zipFiles(files);
}
export function lessonFilesZip(files){
 return zipFiles(files.map(f=>[checkPath(f.path),encoder.encode(f.content)]));
}
async function zipFiles(files,maximum=limit){
 const zip=new ZipWriter(new Uint8ArrayWriter(),opts);
 const seen=new Set();let size=0;
 for(const [name,content] of files){
   const id=name.toLowerCase();
   if(seen.has(id))throw Error(tr("课包有重名文件")+" "+name);
   seen.add(id);
   if(seen.size>maxEntries||(size+=content.length)>maximum)throw Error(tr("课包过大或文件过多"));
   await zip.add(name,new Uint8ArrayReader(content),{level:name.startsWith("media/")?0:5});
 }
 return zip.close();
}

function parseJson(text){
 try{return JSON.parse(text.replace(/^\uFEFF/,""));}catch{throw Error(tr("课程文件格式错误"));}
}
export function checkManifest(raw){
 if(raw?.format!=="atlas.course"||raw.schemaVersion!==1||!Array.isArray(raw.stages))throw Error(tr("需要 atlas.course 格式的 v1 课程包"));
 // Check structure and resource types before performing any referenced reads.
 const refs=[],covers=[];
 for(const stage of raw.stages){
   if(!Array.isArray(stage?.lessons))throw Error(tr("课程文件格式错误"));
   for(const lesson of stage.lessons){
     if(!Array.isArray(lesson?.sections))throw Error(tr("课程文件格式错误"));
     const teaching=lesson.teaching;
     if(teaching?.coverPath!==undefined){
       const file=checkPath(teaching.coverPath);
       if(raw.edition==="student"||teaching.cover!==undefined||!/^teaching\/covers\/[^/.][^/]*\.svg$/.test(file))throw Error(tr("课包路径无效"));
       covers.push([teaching,file]);
     }
     for(const section of lesson.sections){
       if(section?.path===undefined)continue;
       const file=checkPath(section.path);
       if(section.body!==undefined||!/^lessons\/.+\.(md|txt)$/i.test(file))throw Error(tr("正文必须使用 lessons 下的 md 或 txt 文件，并且不能同时填写 body"));
       section.body="…";refs.push([section,file]);
     }
   }
 }
 const checked=parseCourse(raw);
 return {checked,refs,covers,resources:resourcePaths(raw.resourceFiles)};
}
export async function fromProject(read,loadSample){
 let budget=limit, n=0;
 async function get(name,maximum){
   checkPath(name);
   if(++n>maxEntries||budget<=0)throw Error(tr("课包过大或文件过多"));
   const bytes=await read(name,Math.min(budget,maximum));
   if(!bytes)throw Error(tr("找不到课程文件")+" "+name);
   if(bytes.length>maximum||(budget-=bytes.length)<0)throw Error(tr("课包过大或文件过多"));
   return bytes;
 }
 const manifest=parseJson(decoder.decode(await get(manifestName,limit)));
 const raw=await expandProject(manifest,async name=>parseJson(decoder.decode(await get(name,fileLimit))));
 if(raw?.practicePath!==undefined){
   if(raw.practicePath!=="resources/practice.zip"||raw.resourceFiles!==undefined)throw Error(tr("练习资料包格式无效。"));
   const archive=await get(raw.practicePath,12*MiB);
   raw.practiceArchive=archive.toBase64?archive.toBase64():await readMedia(new Blob([archive]));
 }
 const {checked,refs,covers,resources}=checkManifest(raw);
 for(const [section,file] of refs)section.body=decoder.decode(await get(file,16384));
 for(const [teaching,file] of covers)teaching.cover=decoder.decode(await get(file,1200000));
 const pkg=refs.length||covers.length?parseCourse(raw):checked;
 if(resources.length){
   const archive=await resourceZip(resources,get);
   pkg.practiceArchive=archive.toBase64?archive.toBase64():await readMedia(new Blob([archive]));
 }
 if(raw.workshopSamples===true)await fillSamples(pkg,loadSample);
 let encoded=new Blob([JSON.stringify(pkg)]).size;
 if(encoded>limit)throw Error(tr("含媒体的课程超过 48 MiB"));
 for(const stage of pkg.stages)for(const lesson of stage.lessons)for(const m of lesson.media){
   if(m.base64)continue;
   const data=await get(m.path,32*MiB);
   if((encoded+=4*Math.ceil(data.length/3))>limit)throw Error(tr("含媒体的课程超过 48 MiB"));
   m.base64=data.toBase64?data.toBase64():await readMedia(new Blob([data]));
 }
 serializeCourse(pkg);
 return pkg;
}
function sourceIndex(zip=false){
 const files=new Map(), manifests=[], seen=new Set();
 return {
  add(name,read){
    checkPath(name);
    const key=name.toLowerCase();
    if(seen.has(key))throw Error(tr("课包有重名文件")+" "+name);
    seen.add(key);
    files.set(name,read);
    if(/\.oicourse$/i.test(name))manifests.push(name);
  },
  async load(loadSample){
    if(zip&&files.has(sealedFile)){
      if(files.size!==1)throw Error(tr("课包加密格式无效或内容已损坏。"));
      const box=parseJson(decoder.decode(await files.get(sealedFile)(envelopeLimit)));
      if(box.format!==format)throw Error(tr("课包加密格式无效或内容已损坏。"));
      return openCourse(box);
    }
    if(manifests.length!==1)throw Error(tr("请提供一份且仅一份 .oicourse 课程清单。"));
    const root=manifests[0], prefix=root.slice(0,root.lastIndexOf("/")+1);
    return fromProject((name,max)=>files.get(name===manifestName?root:prefix+name)?.(max),loadSample);
  }
 };
}
async function zipCourse(file){
 if(file.size>envelopeLimit+MiB)throw Error(tr("课包过大或文件过多"));
 const index=sourceIndex(true), zip=new ZipReader(new BlobReader(file),opts);
 try{
   let size=0,count=0;
   for await(const entry of zip.getEntriesGenerator()){
     const maximum=entry.filename===sealedFile?envelopeLimit:limit;
     if(++count>maxEntries||!Number.isSafeInteger(entry.uncompressedSize)||(size+=entry.uncompressedSize)>maximum)throw Error(tr("课包过大或文件过多"));
     if(entry.encrypted||entry.symlink)throw Error(tr("不支持加密文件或符号链接"));
     // Some Windows ZIP creators store folder separators as backslashes.
     const name=entry.filename.replaceAll("\\","/");
     if(entry.directory||name.endsWith("/")){checkPath(name.slice(0,-1));continue;}
     checkPath(name);
     if(name.split("/").some(p=>[".git",".openidea","__MACOSX"].includes(p)))continue;
     index.add(name,async max=>{
       if(entry.uncompressedSize>max)throw Error(tr("课包过大或文件过多"));
       const out=new Uint8Array(entry.uncompressedSize);let offset=0;
       await entry.getData(new WritableStream({write(chunk){
         if(offset+chunk.length>out.length)throw Error(tr("文件长度校验失败"));
         out.set(chunk,offset);offset+=chunk.length;
       }}),opts);
       if(offset!==out.length)throw Error(tr("文件长度校验失败"));
       return out;
     });
   }
   return await index.load();
 }finally{await zip.close();}
}
export async function importFiles(files,loadSample){
 if(!Array.isArray(files)){
   if(/\.zip$/i.test(files.name))return zipCourse(files);
   if(!/\.oicourse$/i.test(files.name))throw Error(tr("请选择 .oicourse 文件或 ZIP 课包。"));
   if(files.size>limit)throw Error(tr("课包过大或文件过多"));
   const raw=parseJson(await files.text());
   if(raw?.projectVersion!==undefined||raw?.practicePath||raw?.stages?.some?.(g=>g?.lessons?.some?.(l=>l?.sections?.some?.(s=>s.path))))throw Error(tr("这份清单引用了外部正文，请导入整个课程目录或 ZIP。"));
   if(resourcePaths(raw?.resourceFiles).length||raw?.stages?.some?.(g=>g?.lessons?.some?.(l=>l.teaching?.coverPath!==undefined)))throw Error(tr("清单引用了外部资料，请导入整个课程目录或 ZIP。"));
   return parseCourse(raw);
 }
 const index=sourceIndex();
 for(const f of files){
   const name=f.webkitRelativePath||f.name;
   if(name.split("/").some(p=>[".git",".openidea","__MACOSX"].includes(p)))continue;
   index.add(name,async max=>{
     if(f.size>max)throw Error(tr("课包过大或文件过多"));
     return new Uint8Array(await f.arrayBuffer());
   });
 }
 return index.load(loadSample);
}
