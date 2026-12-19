import {locale,tr} from "./i18n.js";
// Versioned portable content. Reader state and model responses never enter this object.
const maxBytes = 48 * 1024 * 1024;
const types = {audio:{wav:"wav",mp3:"mpeg",m4a:"mp4",ogg:"ogg",webm:"webm"},video:{mp4:"mp4",webm:"webm",ogv:"ogg"},image:{jpg:"jpeg",jpeg:"jpeg",png:"png",gif:"gif",webp:"webp",avif:"avif"}};
export const mediaAccept=type=>Object.keys(types[type]).map(ext=>"."+ext).join(",");
export const isMedia=block=>Object.hasOwn(types,block.type);

// Two ordered streams keep old manifests readable and store each media payload once.
export function lessonBlocks(lesson){
  const {sections,blockOrder}=lesson,media=lesson.media??[];
  if(blockOrder===undefined)return [...media,...sections];
  if(Array.isArray(blockOrder)&&blockOrder.length===sections.length+media.length){
    let s=0,m=0;
    const blocks=blockOrder.map(kind=>kind==="section"?sections[s++]:kind==="media"?media[m++]:null);
    if(blocks.every(Boolean))return blocks;
  }
  throw Error(tr("内容块顺序与段落或媒体数量不符。"));
}
export function setLessonBlocks(lesson,blocks){
  lesson.sections=blocks.filter(b=>!isMedia(b));
  lesson.media=blocks.filter(isMedia);
  lesson.blockOrder=blocks.map(b=>isMedia(b)?"media":"section");
}
const list = (v,min=0,max=100) => {
  if (!Array.isArray(v) || v.length<min || v.length>max) throw Error(tr("列表长度须为 ")+min+tr(" 至 ")+max);
  return v;
};
function str(v,max=6000) {
  if (typeof v!=="string" || !v.trim() || v.length>max || v.includes("\0")) throw Error(tr("文本为空或过长"));
  return v.trim();
}
function one(v,options) {
  if (!options.includes(v)) throw Error(tr("不支持的类型"));
  return v;
}
function id(v) {
  if (str(v,96)!==v || Object.hasOwn(Object.prototype,v) || !/^[\p{L}\p{N}][\p{L}\p{N}\p{M}._-]*$/u.test(str(v,96))) throw Error(tr("ID 必须使用字母、数字、点、横线或下划线"));
  return v;
}
export function path(v) {
  if (str(v,300)!==v || /[\\:\x00-\x1f?#]/.test(v) || v.split("/").some(p=>!p || p==="." || p==="..")) throw Error(tr("文件路径必须是包内的相对路径"));
  return v;
}
function exercise(x, student) {
  const type=one(x.type,["choice","writing","speaking","code","translation","listening","reading","debug","practice"]);
  const e={type,prompt:str(x.prompt,1800)};
  if(type==="choice"){
    e.options=list(x.options,2,6).map(t=>str(t,900));
    if (student) return e;
    if(new Set(e.options).size!==e.options.length || !Number.isInteger(x.answer) || !e.options[x.answer]) throw Error(tr("选项重复或答案下标越界"));
    e.answer=x.answer;
  }else if(student) return e;
  else e.answer=str(x.answer);
  e.explanation=str(x.explanation,2000);
  return e;
}
export function mediaType(m) {
  const ext=m.path.split(".").pop().toLowerCase();
  if(!Object.hasOwn(types[m.type],ext)) throw Error(tr("不支持的媒体文件扩展名"));
  return m.type+"/"+types[m.type][ext];
}
function media(x) {
  const file=str(x.path,300).replaceAll("\\","/");
  if(file.endsWith("/"))throw Error(tr("请选择 media/ 下的具体文件，例如 media/test.mp3。"));
  const m={type:one(x.type,["audio","video","image"]),title:str(x.title,120),path:path(file)};
  if(!m.path.startsWith("media/")) throw Error(tr("媒体请放到 media/ 下"));
  mediaType(m);
  if(x.transcript!=null) m.transcript=str(x.transcript,30000);
  if(x.captions!=null) m.captions=list(x.captions,0,3000).map(c=>{
    if(!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.end<=c.start) throw Error(tr("字幕时间应为递增的秒数"));
    return {start:c.start,end:c.end,text:str(c.text,500)};
  });
  if(x.base64!=null) {
    if(typeof x.base64!=="string" || !x.base64 || x.base64.length/4*3-(x.base64.endsWith("==")?2:x.base64.endsWith("=")?1:0)>32*1024*1024 || x.base64.length%4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(x.base64)) throw Error(tr("媒体编码无效"));
    m.base64=x.base64;
  }
  return m;
}
function lesson(x,student) {
  const l={id:id(x.id),title:str(x.title,90),minutes:x.minutes};
  if(!Number.isInteger(l.minutes)||l.minutes<1||l.minutes>600) throw Error(tr("课时分钟数无效"));
  l.prerequisites=list(x.prerequisites??[]).map(id);
  l.objectives=list(x.objectives,1,10).map(s=>str(s,350));
  l.sections=list(x.sections,1,60).map((s,i)=>{
    const title=str(s.title,80);
    if(typeof s.body==="string"&&!s.body.trim())throw Error(l.id+" · "+(i+1)+" · "+title+" · "+tr("正文为空，请填写内容或移除该段落。"));
    return {
      type:one(s.type,["text","code","dialogue","diagram","reading"]),title,body:str(s.body,3900),
      ...(!student&&s.speakerNotes?{speakerNotes:str(s.speakerNotes,6000)}:{})
    };
  });
  if(!student&&x.teaching){
    const fields={};
    for(const key of ["preparation","recording","cover"]){
      if(x.teaching[key])fields[key]=str(x.teaching[key],key==="cover"?400000:40000);
    }
    if(Object.keys(fields).length)l.teaching=fields;
  }
  l.vocabulary=list(x.vocabulary??[],0,60).map(v=>({term:str(v.term,80),ipa:str(v.ipa,120),meaning:str(v.meaning,300),formation:str(v.formation,500)}));
  l.files=list(x.files??[],0,24).map(f=>({path:path(f.path),content:str(f.content,30000)}));
  if(new Set(l.files.map(f=>f.path)).size!==l.files.length) throw Error(tr("项目文件路径重复"));
  l.exercises=list(x.exercises??[],0,40).map(e=>exercise(e,student));
  l.sources=list(x.sources??[],0,12).map(s=>{
    const url=str(s.url,1500), u=new URL(url);
    if(u.protocol!=="https:"||u.username||u.password) throw Error(tr("来源必须是 HTTPS 公开网址"));
    return {title:str(s.title,128),url};
  });
  l.media=list(x.media??[],0,12).map(media);
  if(x.blockOrder!==undefined){
    l.blockOrder=list(x.blockOrder,1,72).slice();
    lessonBlocks(l);
  }
  if(l.sections.reduce((n,s)=>n+s.body.length,0)>26000) throw Error(tr("单课正文超过 26000 字"));
  return l;
}
const segments=new Intl.Segmenter(undefined,{granularity:"grapheme"});
export function iconText(value){
  if(typeof value!=="string")return "";
  const text=value.trim().replace(/[\x00-\x1f\x7f]/g,"");
  let out="",n=0;
  for(const {segment} of segments.segment(text)){
    if(++n>2||out.length+segment.length>48)break;
    out+=segment;
  }
  return out;
}
export function parseCourse(raw) {
  if (typeof raw==="string") {
    if (new Blob([raw]).size>maxBytes) throw Error(tr("文件超过 48 MiB，请将媒体拆分为外部文件"));
    try {raw=JSON.parse(raw.replace(/^\uFEFF/,""));} catch {throw Error(tr("课程文件格式错误"));}
  }
  if(raw?.format!=="atlas.course" || raw.schemaVersion!==1) throw Error(tr("需要 atlas.course 格式的 v1 课程包"));
  const pkg={format:raw.format,schemaVersion:1,id:id(raw.id),version:str(raw.version,32),
    subject:str(raw.subject||raw.track,80),title:str(raw.title,100),description:str(raw.description,600)};
  if(raw.edition==="student") pkg.edition="student";
  if(typeof raw.icon==="string"&&/^[a-z][a-z0-9-]{0,31}$/.test(raw.icon))pkg.icon=raw.icon;
  if(raw.icon?.type==="text"){
    const text=str(raw.icon.text,48);
    if(text!==iconText(text))throw Error(tr("文字图标最多两个字符。"));
    pkg.icon={type:"text",text};
  }
  if(raw.practiceArchive!=null){
    const data=raw.practiceArchive;
    if(typeof data!=="string"||data.length>16*1024*1024||data.length%4||!/^UEsDB[A-Za-z0-9+/]+={0,2}$/.test(data))throw Error(tr("练习资料包格式无效。"));
    pkg.practiceArchive=data;
  }
  const ids=new Set(), stages=new Set(), titles=new Set();
  pkg.stages=list(raw.stages,1,40).map((s,i)=>{
    const key=id(s.id), title=str(s.title,80);
    if(stages.has(key)||titles.has(title)) throw Error(tr("阶段 ID 或名称重复"));
    stages.add(key);titles.add(title);
    return {id:key,title,lessons:list(s.lessons,1,100).map((row,j)=>{
      try {
        const item=lesson(row,pkg.edition==="student");
        if(ids.size>=500 || ids.has(item.id)) throw Error(tr("课时 ID 重复或超过 500 课"));
        if(item.prerequisites.some(k=>!ids.has(k))) throw Error(tr("先修课必须指向前面已有的课时"));
        ids.add(item.id);
        return item;
      }catch(error){throw Error((locale==="en"?"Stage "+(i+1)+", lesson "+(j+1)+" · ":"第 "+(i+1)+" 阶段第 "+(j+1)+" 课 · ")+error.message);}
    })};
  });
  return pkg;
}

export function studentCopy(pkg) {
  return parseCourse({...pkg,edition:"student"});
}

export function hasTeaching(pkg){
  return pkg.stages.some(g=>g.lessons.some(l=>l.teaching||l.sections.some(s=>s.speakerNotes)));
}

export function serializeCourse(pkg, includeMedia=true) {
  const data=JSON.stringify(parseCourse(pkg),(k,v)=>k==="base64"&&!includeMedia?undefined:v,2);
  if(new Blob([data]).size>maxBytes) throw Error(tr("超过 48 MiB，请取消打包媒体"));
  return data;
}

export function readMedia(file) {
  if(file.size>32*1024*1024) throw Error(tr("单段媒体上限 32 MiB，请分段"));
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(",")[1]);
    reader.onerror=()=>reject(Error(tr("读取媒体失败")));
    reader.readAsDataURL(file);
  });
}
