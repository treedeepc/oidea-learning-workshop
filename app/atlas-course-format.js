import {locale,tr} from "./i18n.js";
// Versioned portable content. Reader state and model responses never enter this object.
const maxBytes = 48 * 1024 * 1024;
const types = {audio:{wav:"wav",mp3:"mpeg",m4a:"mp4",ogg:"ogg",webm:"webm"},video:{mp4:"mp4",webm:"webm",ogv:"ogg"}};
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
  const m={type:one(x.type,["audio","video"]),title:str(x.title,120),path:path(x.path)};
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
  l.sections=list(x.sections,1,60).map(s=>({
    type:one(s.type,["text","code","dialogue","diagram","reading"]),title:str(s.title,80),body:str(s.body,3900)
  }));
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
  if(l.sections.reduce((n,s)=>n+s.body.length,0)>26000) throw Error(tr("单课正文超过 26000 字"));
  return l;
}
export function parseCourse(raw) {
  if (typeof raw==="string") {
    if (new Blob([raw]).size>maxBytes) throw Error(tr("文件超过 48 MiB，请将媒体拆分为外部文件"));
    try {raw=JSON.parse(raw.replace(/^\uFEFF/,""));} catch {throw Error(tr("课程 JSON 格式错误"));}
  }
  if(raw?.format!=="atlas.course" || raw.schemaVersion!==1) throw Error(tr("需要 atlas.course 格式的 v1 课程包"));
  const pkg={format:raw.format,schemaVersion:1,id:id(raw.id),version:str(raw.version,32),
    subject:str(raw.subject||raw.track,80),title:str(raw.title,100),description:str(raw.description,600)};
  if(raw.edition==="student") pkg.edition="student";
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
