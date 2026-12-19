import {parseCourse,serializeCourse,studentCopy} from "./atlas-course-format.js";
import {tr} from "./i18n.js";

export const format="treedeep.study.encrypted";
export const envelopeLimit=70*1024*1024;
const encoder=new TextEncoder(),decoder=new TextDecoder("utf-8",{fatal:true});
const bytes=text=>encoder.encode(text);
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const corrupt=()=>Error(tr("课包加密格式无效或内容已损坏。"));
const context=bytes(format+"/1");
const envelopes=new WeakMap();
export const protectionOf=pkg=>envelopes.get(pkg);

function webCrypto(){
 if(!globalThis.crypto?.subtle)throw Error(tr("当前窗口不支持加密，请使用学习工坊插件、本机页面或 HTTPS。"));
 return crypto.subtle;
}
function encode(data){
 const arr=new Uint8Array(data);
 if(arr.toBase64)return arr.toBase64();
 let out="";
 for(let i=0;i<arr.length;i+=24576)out+=btoa(String.fromCharCode(...arr.subarray(i,i+24576)));
 return out;
}
function decode(text,size){
 if(typeof text!=="string"||text.length>envelopeLimit||text.length%4||size&&text.length!==4*Math.ceil(size/3))throw corrupt();
 const data=Uint8Array.fromBase64?Uint8Array.fromBase64(text):Uint8Array.from(atob(text),c=>c.charCodeAt(0));
 if(size&&data.length!==size)throw corrupt();
 return data;
}
const keyUsage=["encrypt","decrypt"];
const algorithm={name:"AES-GCM",length:256};
async function automaticKey(salt){
 // Offline public content is readable by every copy of the plugin. This is not a teacher secret.
 const api=webCrypto();
 const source=await api.importKey("raw",bytes("Learning Workshop / public reader / v1"),"HKDF",false,["deriveKey"]);
 return api.deriveKey({name:"HKDF",hash:"SHA-256",salt,info:context},source,algorithm,false,keyUsage);
}
async function teacherKey(password,salt){
 const api=webCrypto();
 const source=await api.importKey("raw",bytes(password),"PBKDF2",false,["deriveKey"]);
 return api.deriveKey({name:"PBKDF2",hash:"SHA-256",salt,iterations:600000},source,algorithm,false,keyUsage);
}
async function encrypt(key,plain,additionalData){
 const iv=random(12);
 const cipher=await webCrypto().encrypt({name:"AES-GCM",iv,additionalData},key,plain);
 return {iv:encode(iv),data:encode(cipher)};
}
async function decrypt(key,box,additionalData){
 return webCrypto().decrypt({name:"AES-GCM",iv:decode(box.iv,12),additionalData},key,decode(box.data));
}
const hash=data=>webCrypto().digest("SHA-256",data);
const header=teacher=>hash(bytes(JSON.stringify([format,1,teacher?.salt,teacher?.iv,teacher?.data])));
const lessons=pkg=>pkg.stages.flatMap(s=>s.lessons);

// Keep just the private fields in the password-protected part, never duplicate public media.
function privateFields(pkg){
 return lessons(pkg).map(l=>({
   teaching:l.teaching,notes:l.sections.map(s=>s.speakerNotes),
   solutions:l.exercises.map(q=>[q.answer,q.explanation])
 }));
}
export async function sealCourse(source,password="",reuse=null){
 webCrypto();
 const pkg=parseCourse(source);
 serializeCourse(pkg);
 if(pkg.edition==="student"&&(password||reuse))throw Error(tr("学生版没有教师资料，不能设置教师端密码。"));
 const salt=random(16);
 let teacher;
 const plain=bytes(JSON.stringify(password||reuse?studentCopy(pkg):pkg));
 if(password||reuse){
   const keySalt=reuse?decode(reuse.salt,16):random(16);
   const key=reuse?.key||await teacherKey(password,keySalt);
   teacher={salt:encode(keySalt),...await encrypt(key,bytes(JSON.stringify(privateFields(pkg))),await hash(plain))};
 }
 const envelope={format,version:1,salt:encode(salt),...await encrypt(await automaticKey(salt),plain,await header(teacher)),teacher};
 if(JSON.stringify(envelope).length>envelopeLimit)throw Error(tr("课包过大或文件过多"));
 return envelope;
}
export async function openCourse(raw){
 if(typeof raw==="string")raw=JSON.parse(raw);
 if(raw?.format!==format)return parseCourse(raw);
 webCrypto();
 try{
   if(raw.version!==1||JSON.stringify(raw).length>envelopeLimit)throw corrupt();
   const key=await automaticKey(decode(raw.salt,16));
   const plain=await decrypt(key,raw,await header(raw.teacher));
   const pkg=parseCourse(decoder.decode(plain));
   if(raw.teacher){
     if(pkg.edition!=="student"||typeof raw.teacher.data!=="string")throw corrupt();
     decode(raw.teacher.iv,12);decode(raw.teacher.salt,16);
   }
   envelopes.set(pkg,raw);
   return pkg;
 }catch{throw corrupt();}
}
export async function unlockCourse(visible,password){
 const envelope=protectionOf(visible),box=envelope?.teacher;
 if(!box||!password)throw Error(tr("请输入教师端密码。"));
 const key=await teacherKey(password,decode(box.salt,16));
 let fields;
 try{
   fields=JSON.parse(decoder.decode(await decrypt(key,box,await hash(bytes(JSON.stringify(visible))))));
 }catch{throw Error(tr("教师端密码错误或课件已损坏。"));}
 const full=structuredClone(visible);
 delete full.edition;
 lessons(full).forEach((l,i)=>{
   const part=fields[i];
   l.teaching=part.teaching;
   l.sections.forEach((s,n)=>{if(part.notes[n])s.speakerNotes=part.notes[n];});
   l.exercises.forEach((q,n)=>{[q.answer,q.explanation]=part.solutions[n];});
 });
 const pkg=parseCourse(full);
 serializeCourse(pkg);
 return {pkg,credential:{key,salt:box.salt}};
}
