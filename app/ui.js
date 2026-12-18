import {tr,locale} from "./i18n.js";
const ns="http://www.w3.org/2000/svg";
const paths={
 play:"M6 4L20 12L6 20Z",
 pause:"M8 5V19M16 5V19",
 volume:"M3 9H6L11 5V19L6 15H3ZM15 9Q18 12 15 15M18 6Q24 12 18 18",
 muted:"M3 9H6L11 5V19L6 15H3ZM16 9L22 15M16 15L22 9",
 expand:"M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15",
 shrink:"M4 9H9V4M15 4V9H20M20 15H15V20M9 20V15H4",
 captions:"M3 5H21V19H3ZM10 10H7V14H10M17 10H14V14H17",
 book:"M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20",
 home:"M3 10L12 3L21 10V21H15V14H9V21H3Z",
 school:"M2 8L12 3L22 8L12 13ZM6 10V16Q12 21 18 16V10M22 8V16",
 edit:"M4 16L17 3L21 7L8 20L3 21ZM14 6L18 10",
 up:"M4 15V20H20V15M12 15V3M7 8L12 3L17 8",
 down:"M4 15V20H20V15M12 3V15M7 10L12 15L17 10",
 review:"M4 5V11H10M4 11A8 8 0 1 1 6 18M12 8V13L15 15",
 settings:"M4 6H12M16 6H20M4 12H6M10 12H20M4 18H14M18 18H20M12 4V8H16V4ZM6 10V14H10V10ZM14 16V20H18V16Z",
 arrow:"M4 12H20M14 6L20 12L14 18",
 back:"M20 12H4M10 6L4 12L10 18",
 add:"M4 12H20M12 4V20",
 check:"M4 12L10 18L20 6",
 link:"M10 14L14 10M7 10L4 13A5 5 0 0 0 11 20L14 17M10 7L13 4A5 5 0 0 1 20 11L17 14",
 file:"M5 2H14L20 8V22H5ZM14 2V8H20M9 12H16M9 16H16"
};
export function icon(k){
 const svg=document.createElementNS(ns,"svg"),p=document.createElementNS(ns,"path");
 svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");
 p.setAttribute("d",paths[k]);svg.append(p);return svg;
}
export function el(parent,tag,cls="",text=""){
 const x=document.createElement(tag);if(cls)x.className=cls;x.textContent=text;parent?.append(x);return x;
}
let timer;
export function notice(message){
 const out=document.querySelector("#status");out.hidden=false;out.textContent=message;clearTimeout(timer);timer=setTimeout(()=>out.hidden=true,5500);
 const info=document.querySelector("dialog[open] .result");if(info)info.textContent=message;
}
export function error(e){notice(e.message||String(e));}
export function btn(parent,label,fn,cls="",sym){
 const b=el(parent,"button",cls,label);b.type="button";if(sym)b.prepend(icon(sym));
 b.onclick=async event=>{if(b.disabled)return;b.disabled=true;try{await fn(event);}catch(e){error(e);}finally{b.disabled=false;}};
 return b;
}
export const row=(p,cls="")=>el(p,"div","row "+cls);
export function heading(parent,title,sub){
 const x=el(parent,"div","heading");el(x,"h2","",title);if(sub)el(x,"p","muted",sub);return x;
}
export function input(p,name,placeholder="",value="",type="text"){
 const l=el(p,"label","field",name);
 const x=el(l,type==="textarea"?"textarea":"input");if(type!=="textarea")x.type=type;
 x.value=value;x.placeholder=placeholder;return x;
}
export function details(p,title,cls=""){
 const d=el(p,"details",cls);el(d,"summary","",title);return d;
}
export function dlg(title,cls=""){
 const d=el(document.body,"dialog",cls);const bar=row(d,"split");el(bar,"h2","",title);
 btn(bar,tr("关闭"),()=>d.close(),"plain");const body=el(d,"div","dialog-body");
 el(d,"p","result").setAttribute("role","status");d.addEventListener("close",()=>d.remove());d.showModal();
 return {d,body};
}
export function fileButton(p,label,accept,fn,cls="",sym="up",folder=false){
 const file=el(p,"input");file.type="file";file.hidden=true;file.accept=accept;file.webkitdirectory=folder;
 file.onchange=async()=>{const files=[...file.files];file.value="";if(files.length){try{await fn(folder?files:files[0]);}catch(e){error(e);}}};
 return btn(p,label,()=>file.click(),cls,sym);
}
export function select(parent,label,options,selected){
 const s=el(parent,"select");s.setAttribute("aria-label",label);
 for(const [key,value] of options)s.add(new Option(value,key));
 if(selected!=null)s.value=selected;return s;
}
export const date=t=>new Date(t*1000).toLocaleString(locale,{hour12:false});
export function localTime(d){return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
export function meter(p,count,total){
 const line=el(p,"div","meter");const percent=el(line,"progress");percent.value=count;percent.max=total;
 el(line,"small","",count+" / "+total+tr(" 课"));return line;
}
export const flat=p=>p.stages.flatMap(s=>s.lessons);
export const uid=()=>[...crypto.getRandomValues(new Uint8Array(12))].map(x=>x.toString(16).padStart(2,"0")).join("");
