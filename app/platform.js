import {tr,serviceError,locale} from "./i18n.js";
import {chunks,digest} from "./peers.js";
export const host=window.openidea?.postMessage&&window.openidea?.onMessage?window.openidea:null;
// Multiple editor frames may receive messages for the same view id.
let counter=crypto.getRandomValues(new Uint32Array(1))[0]*1048576;
const waiting=new Map();
host?.onMessage(raw=>{
  const reply=typeof raw==="string"?JSON.parse(raw):raw;
  if(reply.event==="export-course"){window.dispatchEvent(new Event("study-export"));return;}
  waiting.get(reply.requestId)?.(reply);
});
export function request(op,params={}){
  if(!host)throw Error(tr("请在 OpenIDEA 学习工坊中使用此功能"));
  return new Promise((resolve,reject)=>{
    const requestId=++counter;
    const timer=setTimeout(()=>{waiting.delete(requestId);reject(Error(tr("宿主响应超时")));},75000);
    waiting.set(requestId,r=>{
      clearTimeout(timer);
      waiting.delete(requestId);
      if(r.error)reject(Error(serviceError(r.error)));else resolve(r.data);
    });
    host.postMessage(JSON.stringify({...params,op,requestId,locale}));
  });
}
let database;
async function local(op,key,value){
  if(!database)database=new Promise((resolve,reject)=>{
    const r=indexedDB.open("treedeep-study",1);
    r.onupgradeneeded=()=>r.result.createObjectStore("study");
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error);
  });
  const db=await database;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("study",op==="get"?"readonly":"readwrite"), s=tx.objectStore("study");
    const r=op==="get"?s.get(key):op==="put"?s.put(value,key):s.delete(key);
    tx.oncomplete=()=>resolve(r.result);
    tx.onabort=()=>reject(tx.error||Error(tr("写入失败")));
  });
}
function io(op,key,value){return host?request(op,{key:"study/"+key,value}):local(op,key,value);}
export async function read(k,def){
  const value=await io("get",k);
  return value==null?def:JSON.parse(value);
}
export const save=(k,v)=>io("put",k,JSON.stringify(v));
export async function storePackage(text){
  const h=digest(text), data=chunks(text);
  if(await read("ready/"+h,0)===data.length)return h;
  let i=0;
  try{
    for(const part of data)await io("put","data/"+h+"/"+i++,part);
    await save("ready/"+h,i);
    return h;
  }catch(e){
    while(i)await io("remove","data/"+h+"/"+--i).catch(()=>{});
    throw Error(tr("保存课程失败，请检查可用空间。")+e.message);
  }
}
export async function cached(h){
  const count=await read("ready/"+h,0);
  if(!count)return;
  let text="";
  for(let i=0;i<count;i++)text+=await io("get","data/"+h+"/"+i);
  if(digest(text)!==h){await io("remove","ready/"+h);return;}
  return text;
}
export async function erase(h){
  const count=await read("ready/"+h,0);
  await io("remove","ready/"+h);
  for(let i=0;i<count;i++)await io("remove","data/"+h+"/"+i);
}
export async function fileOut(name,data){
  name=name.replace(/[\\/:*?"<>|]/g,"-");
  if(host?.saveFile)return Boolean(await host.saveFile({name,data}));
  const link=document.createElement("a");
  link.download=name;link.href=URL.createObjectURL(new Blob([data],{type:"application/octet-stream"}));
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),20000);return true;
}
export function origin(value){
  const u=new URL(value);
  if(!["https:","http:"].includes(u.protocol)||u.username||u.password||u.search||u.hash)throw Error(tr("服务地址应为 HTTP(S) 地址"));
  if(u.protocol==="http:"&&!["127.0.0.1","localhost","[::1]"].includes(u.hostname)&&(host||u.origin!==location.origin))throw Error(tr("请用 HTTPS 或通过浏览器在局域网直接打开教室地址"));
  return u.href.replace(/\/$/,"");
}
export async function remote(server,action,body){
  server=origin(server);
  if(host)return request("remote",{server,action,body});
  const res=await fetch(server+"/api/v1/"+action,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(30000)});
  const data=await res.json().catch(()=>({error:tr("中转服务响应异常 ")+res.status}));
  if(!res.ok||data.error)throw Error(serviceError(data.error)||tr("教室请求失败"));
  return data;
}
export const apiFor=room=>(action,data={})=>remote(room.server,action,{...data,code:room.code,token:room.token,invite:room.invite});

export async function projectRead(path,max,op="read-course"){
 const fetchPart=offset=>request(op,{path,offset});
 const first=await fetchPart(0);
 if(!Number.isSafeInteger(first.size)||first.size<0||first.size>max||(!first.size&&!path.startsWith("resources/")))throw Error(tr("课包过大或文件过多"));
 const all=new Uint8Array(first.size);
 for(let offset=0;offset<all.length;){
   const part=offset?await fetchPart(offset):first;
   const data=atob(part.data);
   if(part.size!==all.length||!data.length||offset+data.length>all.length)throw Error(tr("文件长度校验失败"));
   for(let i=0;i<data.length;i++)all[offset++]=data.charCodeAt(i);
 }
 return all;
}
