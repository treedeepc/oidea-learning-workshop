import {tr} from "./i18n.js";

// Only these bundled files can be referenced by the text-only New Project template.
export const sampleFiles=["test.mp3","test1.mp4","test2.mp4"];
export const samplePath=name=>"media/samples/"+name;
function readSample(name){
 return new Promise((resolve,reject)=>{
   const script=document.createElement("script");
   script.src="samples/"+name+".js";
   script.onload=script.onerror=()=>{
     script.remove();
     if(script.mediaData)resolve(script.mediaData);
     else reject(Error(tr("无法加载示例媒体")+" "+name));
   };
   document.head.append(script);
 });
}
export async function fillSamples(pkg,load=readSample){
 const loaded=new Map();
 let remaining=48*1024*1024;
 for(const stage of pkg.stages)for(const lesson of stage.lessons)for(const m of lesson.media){
   const name=sampleFiles.find(file=>samplePath(file)===m.path);
   if(name&&!m.base64){
     if(!loaded.has(name))loaded.set(name,await load(name));
     m.base64=loaded.get(name);
   }
   remaining-=m.base64?.length||0;
   if(remaining<0)throw Error(tr("含媒体的课程超过 48 MiB"));
 }
 return pkg;
}
