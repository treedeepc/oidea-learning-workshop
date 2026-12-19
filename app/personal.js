import {tr} from "./i18n.js";
// No relay, room identifiers, cloud storage or automatic peer discovery.
// Two users exchange the offer and reply themselves.
import {digest,local,localSdp,sendCourse,receiveCourse} from "./peers.js";
import {el,input,btn,dlg,uid,notice} from "./ui.js";
import {addCourse,courses} from "./library.js";
import {parseCourse,serializeCourse,hasTeaching} from "./atlas-course-format.js";

const MAX=48*1024*1024;
function decode(text,type){
 if(text.length>48000)throw Error(tr("配对信息过长"));
 let value;
 try{value=JSON.parse(text);}catch{throw Error(tr("请粘贴完整的配对信息"));}
 if(value?.format!=="study.lan/1"||value.type!==type||!/^[a-f0-9]{24}$/.test(value.session))throw Error(tr("配对信息不匹配"));
 if(type==="offer"&&(!Number.isInteger(value.bytes)||value.bytes<1||value.bytes>MAX||
   typeof value.title!=="string"||!value.title.trim()||value.title.length>100||!(/^[a-f0-9]{64}$/).test(value.hash)))throw Error(tr("课程信息无效"));
 value.sdp=localSdp(value.sdp);
 return value;
}
function pairing(title){
 if(typeof RTCPeerConnection!=="function")throw Error(tr("当前窗口不支持 WebRTC，可在浏览器中使用离线版"));
 const pc=new RTCPeerConnection({iceServers:[]});
 const {d,body}=dlg(title);
 const status=d.querySelector(".result");
 const end=msg=>{
  if(pc.signalingState==="closed")return;
  pc.close();clearTimeout(timeout);
  if(d.open&&msg){body.replaceChildren();status.textContent=msg;}
 };
 const timeout=setTimeout(()=>end(tr("配对已超时，请关闭后重新发起。")),300000);
 pc.onconnectionstatechange=()=>{if(pc.connectionState==="failed")end(tr("直连失败，请检查是否在同一局域网并允许设备互访。"));};
 const cancel=()=>end();
 window.addEventListener("pagehide",cancel,{once:true});
 d.addEventListener("close",()=>{window.removeEventListener("pagehide",cancel);end();});
 el(body,"p","muted",tr("双方须在同一局域网。请私下交换配对信息，其中包含连接地址。5 分钟内完成传输，关闭窗口即停止。无需教师审批，课包和配对信息不经过教室服务器。"));
 return {pc,d,body,status,end};
}
function outgoing(body,label,value){
 const box=input(body,label,"",JSON.stringify(value),"textarea");
 box.readOnly=true;box.rows=3;box.onclick=()=>box.select();
 btn(body,tr("复制")+label,async()=>{
   try{await navigator.clipboard.writeText(box.value);notice(tr("已复制")+label);}
   catch{box.focus();box.select();notice(tr("已全选，请按 Ctrl+C 复制"));}
 },"plain");
}
export async function sendPersonal(key){
 const pkg=courses.get(key);
 if(!pkg||!/^(local|preview)\./.test(key)||hasTeaching(pkg))throw Error(tr("仅支持学生自行导入的个人课包"));
 const text=serializeCourse(pkg),bytes=new TextEncoder().encode(text);
 const {pc,d,body,status,end}=pairing(tr("分享个人课程"));
 el(body,"h3","",pkg.title);
 el(body,"p","",tr("分享完整课包，含包内的参考答案、示例文件和内嵌媒体。不会发送个人笔记、作答或学习进度。"));
 const session=uid(),ch=pc.createDataChannel("personal");
 let sent=false;
 ch.onopen=async()=>{
   status.textContent=tr("正在发送课程…");
   try{await sendCourse(ch,bytes);sent=true;}catch{end(tr("传输中断，请重新分享。"));}
 };
 ch.onmessage=e=>{if(sent&&e.data==="saved")end(tr("对方已接收并保存课程。"));};
 ch.onclose=ch.onerror=()=>end(tr("连接已关闭，未收到保存确认。"));
 try{
   const sdp=await local(pc,await pc.createOffer());
   if(!d.open)return;
   outgoing(body,tr("邀请信息"),{format:"study.lan/1",type:"offer",session,title:pkg.title,bytes:bytes.length,hash:digest(text),sdp});
   el(body,"p","muted",tr("把邀请发给对方，请对方打开「我的课程 → 局域网接收」，再将对方生成的回复粘贴到下方。"));
   const reply=input(body,tr("对方的回复"),tr("粘贴回复信息"),"","textarea");
   const start=btn(body,tr("确认发送"),async()=>{
     const answer=decode(reply.value,"answer");
     if(answer.session!==session)throw Error(tr("回复与本次邀请不匹配"));
     await pc.setRemoteDescription({type:"answer",sdp:answer.sdp});
     start.hidden=true;status.textContent=tr("正在连接对方…");
   },"primary");
 }catch(e){end(e.message);}
}
export function receivePersonal(show){
 const {pc,d,body,status,end}=pairing(tr("局域网接收"));
 const field=input(body,tr("收到的邀请"),tr("粘贴分享者提供的邀请信息"),"","textarea");
 const preview=btn(body,tr("查看课程信息"),()=>{
   const item=decode(field.value,"offer");
   field.readOnly=true;preview.hidden=true;
   el(body,"h3","",item.title);
   el(body,"p","muted",(item.bytes/1048576).toFixed(2)+tr(" MiB · 只接收来自可信联系人的个人课包，校验通过后保存到本机。"));
   const accept=btn(body,tr("同意接收"),async()=>{
     accept.hidden=true;
     pc.ondatachannel=({channel})=>{
       pc.ondatachannel=({channel:extra})=>extra.close();
       if(channel.label!=="personal")return end(tr("连接类型无效"));
       status.textContent=tr("正在接收课程…");
       receiveCourse(channel,item,async text=>{
         try{
           if(!d.open)return;
           const pkg=parseCourse(text);
           if(hasTeaching(pkg))throw Error(tr("个人互传不接收讲师资料。"));
           if(pkg.title!==item.title)throw Error(tr("课程名称不一致"));
           const key=await addCourse(pkg,false);
           if(!key)return end(tr("已取消保存"));
           if(channel.readyState==="open")channel.send("saved");
           notice(tr("已通过局域网接收 ")+pkg.title);
           show(key);
           setTimeout(()=>d.close(),400);
         }catch(e){end(e.message);}
       },()=>end(tr("接收中断或课包校验失败，未导入。")));
     };
     try{
       await pc.setRemoteDescription({type:"offer",sdp:item.sdp});
       const sdp=await local(pc,await pc.createAnswer());
       outgoing(body,tr("回复信息"),{format:"study.lan/1",session:item.session,type:"answer",sdp});
       status.textContent=tr("把回复交给分享者并保持窗口打开，等待对方确认发送。");
     }catch(e){end(e.message);}
   },"primary");
 },"primary");
}
