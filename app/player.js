import {tr} from "./i18n.js";
import {btn,el,details,notice,error,select,icon} from "./ui.js";
import {mediaType,readMedia} from "./atlas-course-format.js";

function time(seconds){
 const n=Math.floor(seconds),m=Math.floor(n/60);
 return m+":"+String(n%60).padStart(2,"0");
}
function symbol(button,name,label){
 button.replaceChildren(icon(name));
 button.title=label;button.setAttribute("aria-label",label);
}
function slider(parent,name,cls){
 const field=el(parent,"input",cls);
 field.type="range";field.min=0;field.max=1;field.step=.01;field.value=0;
 field.setAttribute("aria-label",name);
 return field;
}
function paint(range,value){
 range.value=value;
 range.style.setProperty("--played",100*value/Number(range.max)+"%");
}
export function mediaBox(parent,item,showTitle=true){
 const video=item.type==="video",box=el(parent,"section","media");
 if(showTitle)el(box,"strong","",item.title);
 if(item.type==="image"){
   const image=el(box,"img","block-image");
   image.alt=item.title;image.decoding="async";
   image.onerror=()=>{image.hidden=true;el(box,"small","muted",tr("无法显示图片，请检查文件格式。"));};
   if(item.base64)image.src="data:"+mediaType(item)+";base64,"+item.base64;
   else{
     image.hidden=true;
     el(box,"p","muted",tr("课程包未内嵌 ")+item.path+tr("，可手动选择对应文件。"));
     const pick=el(box,"input");pick.type="file";pick.accept=mediaType(item);
     pick.onchange=async()=>{
       if(!pick.files[0])return;
       try{image.src="data:"+mediaType(item)+";base64,"+await readMedia(pick.files[0]);image.hidden=false;}
       catch(e){error(e);}
     };
   }
   return;
 }
 const player=el(box,"div","player "+item.type+"-player");
 const node=el(player,item.type);node.preload="metadata";node.playsInline=true;
 node.setAttribute("aria-label",item.title);
 const controls=el(player,"div","player-controls");
 const toggle=()=>node.paused?node.play():node.pause();
 const play=btn(controls,"",toggle,"play-toggle");
 const clock=el(controls,"span","player-clock");
 const seek=slider(controls,tr("播放进度"),"player-seek");
 const sound=btn(controls,"",()=>{
   if(node.muted||!node.volume){node.muted=false;if(!node.volume)node.volume=1;}
   else node.muted=true;
 },"sound-toggle");
 const volume=slider(controls,tr("音量"),"player-volume");
 volume.oninput=()=>{node.muted=false;node.volume=volume.valueAsNumber;};
 function updateSound(){
   const silent=node.muted||node.volume===0;
   symbol(sound,silent?"muted":"volume",silent?tr("取消静音"):tr("静音"));
   paint(volume,node.muted?0:node.volume);
   volume.setAttribute("aria-valuetext",Math.round(volume.valueAsNumber*100)+"%");
 }
 node.onvolumechange=updateSound;updateSound();
 const rates=select(controls,tr("播放速度"),[0.6,0.8,1,1.25,1.5,2].map(v=>[v,v+tr(" 倍速")]),1);
 rates.onchange=()=>node.playbackRate=Number(rates.value);
 function updatePosition(){
   const duration=Number.isFinite(node.duration)?node.duration:0;
   seek.disabled=!duration;seek.max=duration||1;
   paint(seek,node.currentTime);
   clock.textContent=time(node.currentTime)+" / "+time(duration);
   seek.setAttribute("aria-valuetext",clock.textContent);
 }
 seek.onkeydown=e=>{
   if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;
   e.preventDefault();
   node.currentTime=Math.min(node.duration,Math.max(0,node.currentTime+(e.key==="ArrowLeft"?-5:5)));
   updatePosition();
 };
 seek.oninput=()=>{node.currentTime=seek.valueAsNumber;updatePosition();};
 for(const event of ["loadedmetadata","durationchange","timeupdate","seeked"])node.addEventListener(event,updatePosition);
 updatePosition();
 function updatePlay(){symbol(play,node.paused?"play":"pause",node.paused?tr("播放"):tr("暂停"));}
 node.onplay=()=>{
   for(const other of document.querySelectorAll(".player :is(audio,video)"))if(other!==node)other.pause();
   updatePlay();
 };
 node.onpause=node.onended=updatePlay;updatePlay();
 if(item.captions?.length){
   const track=node.addTextTrack("captions",item.title);track.mode="showing";
   for(const c of item.captions)track.addCue(new VTTCue(c.start,c.end,c.text));
   if(video){
     const cc=btn(controls,"",()=>{
       track.mode=track.mode==="showing"?"hidden":"showing";
       cc.setAttribute("aria-pressed",String(track.mode==="showing"));
     });
     symbol(cc,"captions",tr("字幕"));cc.setAttribute("aria-pressed","true");
   }
 }
 if(video){
   const full=btn(controls,"",toggleFull,"screen-toggle");
   const expanded=()=>document.fullscreenElement===player||player.classList.contains("expanded");
   function updateFull(){
     symbol(full,expanded()?"shrink":"expand",expanded()?tr("退出全屏"):tr("全屏"));
   }
   async function toggleFull(){
     if(document.fullscreenElement===player)return document.exitFullscreen();
     if(!expanded()&&document.fullscreenEnabled&&player.requestFullscreen){
       try{await player.requestFullscreen();return;}catch{/* Embedded views may allow in-page expansion only. */}
     }
     player.classList.toggle("expanded");updateFull();full.focus({preventScroll:true});
   }
   player.onfullscreenchange=updateFull;updateFull();
   node.onclick=()=>play.click();
   node.ondblclick=()=>full.click();
   player.addEventListener("keydown",e=>{
     if(e.key==="Escape"&&player.classList.contains("expanded")){e.preventDefault();full.click();}
   });
 }
 node.onerror=()=>notice(tr("无法播放，请检查编码及宿主的媒体支持"));
 player.hidden=!item.base64;
 if(item.base64)node.src="data:"+mediaType(item)+";base64,"+item.base64;
 else{
   el(box,"p","muted",tr("课程包未内嵌 ")+item.path+tr("，可手动选择对应文件。"));
   const f=el(box,"input");f.type="file";f.accept=mediaType(item);
   f.onchange=async()=>{
     try{
       if(!f.files[0])return;
       node.src="data:"+mediaType(item)+";base64,"+await readMedia(f.files[0]);player.hidden=false;
     }catch(e){error(e);}
   };
 }
 if(item.transcript)el(details(box,tr("文字稿")),"p","prose",item.transcript);
}
