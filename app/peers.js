import {tr} from "./i18n.js";
import {sha256} from "@noble/hashes/sha256";
import {bytesToHex} from "@noble/hashes/utils";
export const digest=text=>bytesToHex(sha256(new TextEncoder().encode(text)));
export function chunks(text) {
  // Stay below the plugin message limit and avoid splitting a surrogate pair.
  const parts=[];
  for(let start=0;start<text.length;){
    let end=Math.min(start+120000,text.length);
    if(/[\ud800-\udbff]/.test(text[end-1]))end--;
    if(start===end)throw Error(tr("无效的文本编码"));
    parts.push(text.slice(start,end));start=end;
  }
  return parts;
}
const id=()=>bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
function privateHost(s) {
  return /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.|127\.|f[cd][\da-f]{2}:|fe[89ab][\da-f]:|::1$)/i.test(s) || /^[a-z0-9-]+\.local\.?$/i.test(s);
}
// Both transports use only host candidates, without STUN or TURN.
export function localSdp(sdp){
  if(typeof sdp!=="string"||sdp.length>32000||/[\r\n]/.test(sdp.replaceAll("\r\n",""))||!sdp.includes("m=application ")||/^m=(?!application )/m.test(sdp))throw Error(tr("无效的直连信息"));
  const keep=sdp.split("\r\n").filter(line=>{
    if(!line.startsWith("a=candidate:"))return true;
    const parts=line.split(" ");
    return parts[7]==="host" && parts[2].toLowerCase()==="udp" && privateHost(parts[4]);
  });
  if(!keep.some(l=>l.startsWith("a=candidate:")))throw Error(tr("没有局域网候选地址"));
  return keep.map(l=>l.startsWith("c=IN ")?"c=IN IP4 0.0.0.0":l).join("\r\n");
}
export async function local(pc,desc){
  await pc.setLocalDescription(desc);
  if(pc.iceGatheringState!=="complete")await new Promise(resolve=>{
    const t=setTimeout(resolve,1600);
    pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==="complete"){clearTimeout(t);resolve();}};
  });
  return localSdp(pc.localDescription.sdp);
}
const sleep=n=>new Promise(r=>setTimeout(r,n));
export async function sendCourse(ch,bytes){
  for(let i=0;i<bytes.length;i+=16384){
    while(ch.bufferedAmount>256*1024&&ch.readyState==="open")await sleep(12);
    ch.send(bytes.slice(i,i+16384));
  }
  ch.send("done");
}
export function receiveCourse(channel,item,onResult,onFailure){
  let size=0,finished=false;
  const bytes=new Uint8Array(item.bytes);
  function fail(){if(!finished){finished=true;onFailure();}}
  channel.binaryType="arraybuffer";
  channel.onerror=channel.onclose=fail;
  channel.onmessage=({data})=>{
    if(finished)return;
    if(data==="done"){
      if(size!==bytes.length)return fail();
      const text=new TextDecoder().decode(bytes);
      if(digest(text)!==item.hash)return fail();
      finished=true;onResult(text);
    }else if(data instanceof ArrayBuffer&&data.byteLength>0&&data.byteLength<=16384&&size+data.byteLength<=bytes.length){
      bytes.set(new Uint8Array(data),size);size+=data.byteLength;
    }else fail();
  };
}
export class Peers {
  constructor(api,available,status){
    if(typeof RTCPeerConnection!=="function")throw Error(tr("当前窗口不支持 WebRTC，将从服务器下载"));
    this.peer=id();this.api=api;this.available=available;this.status=status;
    this.near=[];this.calls=new Map();this.closed=false;this.poll();
  }
  stop(){this.closed=true;clearTimeout(this.timer);for(const call of this.calls.values())call.end();}
  send(to,signal){return this.api("signal",{op:"send",peer:this.peer,to,signal});}
  async poll(){
    try {
      const res=await this.api("signal",{op:"poll",peer:this.peer,has:[...this.available.keys()]});
      if(this.closed)return;
      this.near=res.peers;
      for(const m of res.messages)this.receive(m).catch(()=>this.calls.get(m.signal.call)?.end());
    }catch{this.near=[];}
    if(!this.closed)this.timer=setTimeout(()=>this.poll(),this.calls.size?450:1850);
  }
  connection(key,other,h,onFailure){
    if(this.closed||this.calls.size>=4||this.calls.has(key))throw Error(tr("连接忙"));
    const pc=new RTCPeerConnection({iceServers:[]});
    const call={pc,other,h,end:()=>{
      if(this.calls.get(key)!==call)return;
      this.calls.delete(key);clearTimeout(call.timer);pc.close();onFailure?.();
    }};
    call.timer=setTimeout(call.end,15000);
    pc.onconnectionstatechange=()=>{if(["failed","closed"].includes(pc.connectionState))call.end();};
    this.calls.set(key,call);return call;
  }
  async receive({from,signal:s}){
    const {type,call:key,hash:h}=s;
    if(typeof key!=="string"||typeof h!=="string")return;
    if(type==="request"){
      if(!s.ticket)return;
      const data=this.available.get(h);
      if(!data)return;
      const call=this.connection(key,from,h);
      const ch=call.pc.createDataChannel("course");
      ch.onclose=call.end;
      ch.onopen=async()=>{
        try {
          const authorization=await this.api("redeem",{hash:h,ticket:s.ticket,session:key,caller:from,callee:this.peer});
          if(authorization?.allowed!==true||this.closed||ch.readyState!=="open")return call.end();
          await sendCourse(ch,new TextEncoder().encode(data));
        }catch{call.end();}
      };
      const sdp=await local(call.pc,await call.pc.createOffer());
      await this.send(from,{type:"offer",call:key,hash:h,sdp});
      return;
    }
    const c=this.calls.get(key);
    if(!c || c.other!==from || c.h!==h)return;
    const pc=c.pc;
    await pc.setRemoteDescription({type,sdp:localSdp(s.sdp)});
    if(type==="offer")await this.send(from,{type:"answer",call:key,hash:h,sdp:await local(pc,await pc.createAnswer())});
  }
  async fetch(item){
    const other=this.near.find(p=>p.has.includes(item.hash))?.id;
    if(!other)return;
    this.status(tr("正在尝试局域网直连…"));
    const key=id();
    const {ticket}=await this.api("authorize",{hash:item.hash,session:key,caller:this.peer,callee:other});
    if(!ticket)throw Error(tr("未获得服务器的传输授权"));
    return new Promise(resolve=>{
      const c=this.connection(key,other,item.hash,()=>resolve());
      c.pc.ondatachannel=({channel})=>receiveCourse(channel,item,text=>{resolve(text);c.end();},c.end);
      this.send(other,{type:"request",hash:item.hash,call:key,ticket}).catch(c.end);
    });
  }
}
export async function download(item,api,peers,report){
  if(!Number.isInteger(item.bytes)||item.bytes<1||item.bytes>50331648||!Number.isInteger(item.parts)||item.parts<1||item.parts>512)throw Error(tr("课程超出大小限制"));
  if(peers){
    const local=await peers.fetch(item);
    if(local && digest(local)===item.hash)return {text:local,via:tr("局域网 P2P")};
  }
  if((await api("access",{hash:item.hash}))?.allowed!==true)throw Error(tr("课程授权无效"));
  const parts=[];let n=0;
  for(let part=0;part<item.parts;part++){
    report(tr("服务器下载 ")+(part+1)+" / "+item.parts);
    const {data}=await api("get",{hash:item.hash,part});
    if(typeof data!=="string"||(n+=data.length)>item.bytes)throw Error(tr("无效课程分片"));
    parts.push(data);
  }
  const text=parts.join("");
  if(digest(text)!==item.hash)throw Error(tr("课程校验失败，请刷新重试"));
  return {text,via:tr("服务器")};
}
