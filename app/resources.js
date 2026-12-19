import {ZipReader,ZipWriter,Uint8ArrayReader,Uint8ArrayWriter} from "@zip.js/zip.js/lib/zip-core-native.js";
import {path} from "./atlas-course-format.js";
import {tr} from "./i18n.js";

const limit=12*1024*1024,maximum=2048;
const options={useWebWorkers:false,checkSignature:true};
const invalid=()=>Error(tr("练习资料包格式无效。"));

// Only published, explicitly listed files enter the student view.
export function resourcePaths(paths){
 if(paths===undefined)return [];
 if(!Array.isArray(paths)||paths.length>maximum)throw invalid();
 const seen=new Set();
 for(const file of paths){
   path(file);
   const parts=file.split("/");
   if(parts[0]!=="resources"||parts.slice(1,-1).some(p=>p.startsWith("."))||
      parts.some(p=>/[. ]$|[<>|"*]|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p))||
      !/^(?:\.(?:keep|gitignore)|[^.].*\.(?:md|txt|html|json|csv|py|pdf|png|jpg|jpeg|webp))$/i.test(parts.at(-1)))throw invalid();
   const key=file.normalize("NFC").toLowerCase();
   if(seen.has(key))throw invalid();
   seen.add(key);
 }
 return paths.slice().sort();
}

export async function resourceZip(names,read){
 const writer=new ZipWriter(new Uint8ArrayWriter(),options);
 let size=0;
 for(const name of resourcePaths(names)){
   const data=await read(name,limit-size);
   if(!(data instanceof Uint8Array))throw Error(tr("找不到课程文件")+" "+name);
   if((size+=data.length)>limit)throw Error(tr("练习资料解压后不能超过 12 MiB。"));
   // Stable archive bytes keep lesson identity unchanged on repeated imports.
   await writer.add(name,new Uint8ArrayReader(data),{level:5,extendedTimestamp:false,lastModDate:new Date(2000,0,1)});
 }
 const zip=await writer.close();
 if(zip.length>limit)throw invalid();
 return zip;
}

const cache=new WeakMap();
export function resourceIndex(pkg){
 if(!cache.has(pkg))cache.set(pkg,openResources(pkg.practiceArchive));
 return cache.get(pkg);
}

async function openResources(encoded){
 const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(encoded):Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
 const zip=new ZipReader(new Uint8ArrayReader(bytes),options);
 const files=new Map();
 let total=0;
 for await(const entry of zip.getEntriesGenerator()){
   if(files.size>=maximum||entry.directory||entry.encrypted||entry.symlink||files.has(entry.filename)||
      !Number.isSafeInteger(entry.uncompressedSize)||entry.uncompressedSize<0||(total+=entry.uncompressedSize)>limit)throw invalid();
   files.set(entry.filename,entry);
 }
 const paths=resourcePaths([...files.keys()]).map(name=>name.slice("resources/".length));
 async function read(name){
   const entry=files.get("resources/"+name);
   if(!entry)throw invalid();
   const out=new Uint8Array(entry.uncompressedSize);
   let pos=0;
   await entry.getData(new WritableStream({write(chunk){
     if(pos+chunk.length>out.length)throw invalid();
     out.set(chunk,pos);pos+=chunk.length;
   }}),options);
   if(pos!==out.length)throw invalid();
   return out;
 }
 return {paths,bytes,read};
}
