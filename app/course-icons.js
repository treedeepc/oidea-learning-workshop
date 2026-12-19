import {createElement} from "lucide";
import {btn,dlg,el,row} from "./ui.js";
import {tr,locale} from "./i18n.js";
import {iconText} from "./atlas-course-format.js";
import {groups} from "./icon-catalog.js";

const icons=new Map(groups.flatMap(g=>g.items.map(([key,,,svg])=>[key,svg])));
// Keep defaults for existing projects out of serialized data, including encrypted courses.
const legacy=new Map([["ai.personal","bolt"],["ai.enterprise","building"],["ai.trainer","school"],
 ["treedeep.rust","code"],["treedeep.english","language"]]);
const selected=course=>icons.has(course.icon)?course.icon:legacy.get(course.id)||"book";
const symbol=svg=>createElement(svg,{"aria-hidden":"true"});
function paint(mark,course){
 const text=course.icon?.type==="text"?iconText(course.icon.text):"";
 mark.dataset.icon=text?"text":selected(course);
 mark.replaceChildren(text||symbol(icons.get(mark.dataset.icon)));
}
export function courseBadge(parent,course,subject){
 const group=row(parent,"course-identity");
 paint(el(group,"span","course-badge"),course);
 el(group,"span","course-subject",subject);
}
function openLibrary(course,pick){
 const {d,body}=dlg(tr("选择图标"),"icon-dialog");
 const search=el(body,"input");
 search.type="search";search.placeholder=tr("搜索图标名称，如「相机」或 AI");
 search.setAttribute("aria-label",tr("搜索图标"));
 const filters=row(body,"icon-filters");
 const list=el(body,"div","icon-results");
 const active=course.icon?.type==="text"?null:selected(course);
 let category=null;
 function draw(){
   const q=search.value.trim().toLowerCase();
   list.replaceChildren();list.scrollTop=0;
   for(const group of groups){
     if(category&&group!==category)continue;
     const matches=group.items.filter(([id,zh,en])=>[id,zh,en,group.zh,group.en].join(" ").toLowerCase().includes(q));
     if(!matches.length)continue;
     el(list,"h3","",locale==="en"?group.en:group.zh);
     const grid=el(list,"div","icon-grid");
     for(const [key,zh,en,svg] of matches){
       const b=btn(grid,"",()=>{pick(key);d.close();});
       b.title=locale==="en"?en:zh;
       b.setAttribute("aria-label",b.title);
       b.setAttribute("aria-pressed",String(key===active));
       b.dataset.icon=key;b.append(symbol(svg));
     }
   }
   if(!list.childElementCount)el(list,"p","muted",tr("没有匹配的图标。"));
 }
 for(const group of [null,...groups]){
   const button=btn(filters,group?(locale==="en"?group.en:group.zh):tr("全部"),()=>{
     category=group;
     for(const b of filters.children)b.setAttribute("aria-pressed",String(b===button));
     draw();
   },"plain");
   button.setAttribute("aria-pressed",String(!group));
 }
 search.oninput=draw;draw();search.focus();
}
export function iconPicker(parent,course,change){
 const group=el(parent,"div","field icon-picker");
 el(group,"span","",tr("课程图标"));
 const bar=row(group);
 const mark=el(bar,"span","course-badge");
 let fallback=selected(course);
 paint(mark,course);
 btn(bar,tr("选择图标"),()=>openLibrary(course,key=>{
   fallback=key;course.icon=key;text.value="";
   paint(mark,course);change?.();
 }),"","image");
 el(bar,"span","muted",tr("或"));
 const text=el(bar,"input");
 text.setAttribute("aria-label",tr("文字图标"));
 text.placeholder=tr("输入 1–2 个字");
 text.value=course.icon?.type==="text"?course.icon.text:"";
 function update(event){
   event.stopPropagation();
   if(event.isComposing)return;
   const value=iconText(text.value);
   if(text.value!==value)text.value=value;
   if(value===(course.icon?.text||""))return;
   course.icon=value?{type:"text",text:value}:fallback;
   paint(mark,course);change?.();
 }
 text.oninput=update;text.addEventListener("compositionend",update);
}
