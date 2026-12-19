import {legacyCourse} from "./legacy.js";
import {parseCourse} from "./atlas-course-format.js";
import {programs} from "./atlas-programs.js";
import {code} from "./program-code.js";
import {situations} from "./atlas-situations.js";
import {readings} from "./atlas-readings.js";
import {scenes} from "./atlas-scenes.js";
import {labNotes} from "./atlas-labNotes.js";
import {macroFiles} from "./macro-lab.js";
import {demoVoice,demoVideo} from "./demo-media.js";
const section=(title,body,type="text")=>({title,body,type});
const task=(type,prompt,answer,explanation)=>({type,prompt,answer,explanation});
const quiz=(prompt,yes,no,explanation,index)=>({type:"choice",prompt,answer:index%2,options:index%2?[no,yes]:[yes,no],explanation});
const book=(track,title,description)=>({format:"atlas.course",schemaVersion:1,id:"treedeep."+track,version:"1.0.0",icon:track==="rust"?"code":"language",subject:track==="rust"?"Rust":"英语",title,description,stages:[]});
function prior(track) {
 return [...legacyCourse(track).notes.values()].map(({lesson:l,summary,source,items:[a,b],stage},i)=>({
  id:track+"-base-"+(i+1),stage,title:a.subject,sample:l.sample,meaning:summary,rule:a.detail,tip:b.detail,
  question:l.question,yes:l.options[l.answer],no:l.options[1-l.answer],why:l.why,exercise:l.exercise,answer:l.example,source
 }));
}
function weave(old,more,slots){
 return Array.from({length:old.length+more.length},(_,i)=>slots.includes(i+1)?old.shift():more.shift());
}
const proposal=`I recommend extending the library trial on Friday evenings for another month. During the first four weeks, average evening visits rose from 100 to 130. That suggests some readers need extra time, especially on Fridays, when people had to queue. However, staffing costs doubled, and the building was almost empty on Tuesdays. Opening every evening may therefore be an expensive way to serve a small group.

A shorter trial would let us test demand without committing to a permanent change. We should record extra staff hours, count unique visitors and compare daytime visits with the same period last month. If the cost per additional visit stays within the agreed budget and daytime access does not suffer, we can keep the Friday opening. Otherwise, we should consider a different schedule.`;
const history=[
 "英语属于日耳曼语族。古英语中不少基础词延续至今，例如父母、身体和日常动作相关的词。现代 father 和德语 Vater 的相似之处可以用共同祖先解释，不能仅凭两个词长得像就判定借词方向。",
 "中古英语时期，英语与法语长期接触。日常词与较正式的近义词有时并存，如 ask 和 request。学习时先把它们放进朋友对话和书面申请，比较语境；词源本身不能决定今天的礼貌程度。",
 "印刷传播让许多拼写逐渐稳定，发音仍在变化。历史长元音的变化能解释部分拼写与读音的距离。对照 name 和 have，观察相似拼写，不要把单个例词推广成没有例外的规则。",
 "实义动词也能逐渐承担语法功能。比较 I have a ticket 和 I have booked a ticket，前者表达拥有，后者的 have 帮助构成完成时。判断时观察它后面跟名词短语还是过去分词。",
 "一个词可以通过派生、复合或词类转换扩展用途。比较 email 作名词和 Please email me 中的动词，结合它在句子里占据的位置判断。把新用法单独记在例句旁比只列中文释义更可靠。",
 "现代英语在不同地区和专业场合形成不同习惯。英式 colour 和美式 color 都有使用环境。提交长文前先决定目标读者，再统一拼写、标点和引用格式，避免让读者误以为两个词指不同事物。"
];
const topics=[
 "先按词划出信息单位，再把相邻的词读成一个短语。第一次用正常音量说出人或物，第二次只重读要纠正的部分。比较听者会从重音中得到什么额外信息。",
 "用问答轮换角色。第一轮按原话回应，第二轮只改变时间、数量或地点，第三轮加一个澄清问题。核对对方是否能仅凭你的回答完成下一步动作。",
 "把叙述画在时间轴上。区分事件真正发生的顺序和讲述者揭示信息的顺序，先尝试按时间重讲，再把最重要的结果提前，观察哪些连接词需要调整。",
 "先圈出每个带时态的谓语，再向左寻找对应的主语。给从句加括号，将主句单独读一遍。把修饰内容放回原位，检查它限制哪个对象或交代什么条件。",
 "给每一句标上事实、转述、推测或建议。试着删除表示程度或态度的词，再检查修改后的说法是否超出了原文证据，特别留意量词和否定的范围。",
 "先用一句话概括中心观点，再分别写出一项证据和一项局限。把句子改写给不同听众：对同事保留推理，对公众先说影响，最后检查数字、范围和确定程度没有改变。"
];
export function english(){
 const pkg=book("english","英语听说读写","从音素和第一句话到证据阅读、写作与提案答辩。");
 const old=prior("english");
 const extra=situations.map(([title,sample,meaning,rule,tip,question,yes,no,exercise,answer],i)=>({
  id:"english-new-"+(i+1),title,sample,meaning,rule,tip,question,yes,no,exercise,answer,why:rule,
  source:{title:"British Council · LearnEnglish",url:"https://learnenglish.britishcouncil.org/free-resources/grammar"}
 }));
 let prev;
 for(let stage=0;stage<6;stage++){
  const rows=weave(old.slice(stage*6,stage*6+6),extra.slice(stage*14,stage*14+14),stage===0?[1,4,5,10,12,20]:[1,4,8,12,16,20]);
  const lessons=rows.map((r,i)=>{
   const n=stage*20+i;
   const group=4*Math.floor(i/4);
   const partner=rows[group+(i+1)%4];
   const [scene,term,ipa,meaning,formation,passage,ask,reply,check,key,why]=scenes[Math.floor(n/4)];
   const [extended,comment,word,phonetic,gloss,usage]=readings[Math.floor(n/4)];
   const close=rows[group+(i+2)%4];
   const words=r.sample.match(/[a-zA-Z]+(?:['’][a-zA-Z]+)?/g);
   const focus=words.filter(w=>w.length>=3).at(-1)||words.at(-1);
   const gap=r.sample.replace(new RegExp("\\b"+focus+"\\b"),"____");
   const answer=n===119?proposal:r.answer;
   const last=prev;prev=r.id;
   return {id:r.id,title:r.title,minutes:20+stage*2,prerequisites:last?[last]:[],objectives:["理解并运用「"+r.title+"」",r.exercise,"在“"+scene+"”中完成一次问答"],
    sections:[
     section("原句 · 先听再读",r.sample,"dialogue"),
     section("句意与语境",r.meaning),
     section("句子拆解",r.rule+"\n"+r.tip),
     section("带着问题精读",topics[stage]+"\n先不看后面的解析，读下面的材料，找出能够回答这个问题的词句。"+check+"？"),
     section("情境阅读 · "+scene,passage,"reading"),
     section("角色对话 · 交换角色再说一次",ask+"\n"+reply,"dialogue"),
     section("词形与语音",term+" /"+ipa+"/ · "+meaning+"。"+formation+" 找到文中与它相关的表达，把整个短语连读两遍，再将词放回句中。"),
     section("对照例句 · "+partner.title,partner.sample,"dialogue"),
     section("从对照中归纳",partner.meaning+"\n"+partner.rule+"\n"+partner.tip+"\n回到本课原句，比较两句中信息的焦点。把两句中承担动作、描述状态或表达态度的部分分别标出来。"),
     section("延伸阅读 · "+scene+"（续）",extended,"reading"),
     section("读懂言外之意",comment+"\n"+word+" /"+phonetic+"/ · "+gloss+"。"+usage),
     section("句型迁移 · "+close.title,close.sample+"\n"+close.meaning+"\n"+close.rule+" "+close.tip),
     section("语言演变 · 本阶段背景",history[stage]),
     section("表达训练",r.exercise+"。先口述，再写成一句完整的话。检查主语与谓语是否对应、时间参照是否明确、读者能否理解指代。第二次录读时停顿放在意义完整的短语之后。")
    ],
    vocabulary:[{term:word,ipa:"/"+phonetic+"/",meaning:gloss,formation:usage},{term,ipa:"/"+ipa+"/",meaning,formation}],
    exercises:[
     quiz(r.question,r.yes,r.no,r.why,n),
     task("listening","听写原句中缺少的词。"+gap,focus,"连读时词界有时不明显。还原后逐词核对拼写和词尾。"+r.sample),
     task("translation","将原句译为中文，保留人物和时间关系。",r.meaning,r.rule),
     task("reading",check+"？",key,why),
     task("speaking","在本组情境中回答，并将问题复述给同伴。"+ask,reply,"先听清问句的核心，再补充一个能让对方继续对话的细节。"+why),
     task("writing","写出核心词 "+term+" 的意思，说明读音或构词特点。",meaning+" · /"+ipa+"/",formation),
     quiz("对照练习 · "+partner.question,partner.yes,partner.no,partner.why,n+1),
     task("translation","对照句迁移 · "+partner.exercise,partner.answer,partner.rule+" "+partner.tip),
     task("speaking","换个语境口头改写 · "+close.exercise,close.answer,close.tip),
     task("writing",r.exercise,answer,n===119?"第一段比较成本和到访，第二段规定试行周期、指标和退出条件。口头答辩可说："+r.answer:r.rule+" "+r.tip)
    ],sources:[r.source],media:r.title==="第三人称与提问"?[demoVoice]:[]};
  });
  pkg.stages.push({id:"e"+stage,title:old[stage*6].stage,lessons});
 }
 return parseCourse(pkg);
}
function walk(source){
 const actions=[
 [/macro_rules!/,"先定位宏名和匹配规则；调用出现后才按分支转写。"],
 [/^fn main/,"程序入口。检查 main 内部执行的第一条语句。"],
 [/^use /,"把路径引入当前名字空间，尚未构造对象。"],
 [/^let mut /,"创建可变绑定；标出第一次修改的位置以及修改前的值。"],
 [/^let /,"先计算等号右侧，再把结果按左侧的模式绑定。留意得到的是引用还是拥有值。"],
 [/assert_eq!/,"比较实际值与预期值，失败会报告两侧结果并停止执行。"],
 [/println!/,"使用格式字符串选择输出格式；调试格式常用来查看内部结构。"],
 [/=>/,"箭头左侧描述匹配条件，右侧是匹配成功后的操作。"],
 [/^fn |^async fn /,"先读参数和返回类型，再看函数体。定义本身不会执行函数。"],
 [/^impl /,"为类型定义行为，注意接收者究竟借用还是消费对象。"],
 [/^(enum|struct|trait) /,"声明数据形状或行为约定，寻找后面实际使用这个名字的位置。"],
 [/(\.iter\(|\.map\(|\.filter)/,"跟踪每一步传入闭包的元素类型，找到最终拉取元素的操作。"],
 [/^for |^while |^loop/,"记录首轮、末轮状态和循环停止的条件。"],
 [/^if |^match /,"按输入判断会走哪一条路径，检查剩余分支如何处理边界值。"]
 ];
 return source.split("\n").map((line,i)=>[i+1,line.trim()]).filter(([,s])=>s&&!/^[})\];,]+$/.test(s)).map(([n,s])=>{
   const rule=actions.find(([re])=>re.test(s));
   return "第 "+n+" 行　"+s+"\n"+(rule?.[1]||(/;$/.test(s)?"这条语句的返回值不会作为块的结果，跟踪其对外部状态的影响。":"沿当前作用域检查此处的类型和返回路径。"));
 }).slice(0,9).join("\n");
}
function program([title,raw,out,rule,tip,from,to,expected,ref],i){
 const sample=code[i*2],answer=code[i*2+1],replace=s=>s.replaceAll("§","|");
 return {id:"rust-new-"+(i+1),title,sample,answer,meaning:rule,rule,tip,
   question:"保持原程序不变，哪一项与 result 的值相等？",yes:out,no:expected===out?"程序必定发生恐慌":expected,
   why:rule,exercise:"将示例中的「"+replace(from)+"」改成「"+replace(to)+"」（忽略格式化空格），更新断言并说明结果。",expected,
   source:{title:"The Rust Programming Language",url:"https://doc.rust-lang.org/book/ch"+ref+".html"}};
}
export function rust(){
 const pkg=book("rust","Rust 程序设计","从第一个 Cargo 项目到所有权、接口、并发、宏和文本检索项目。");
 const old=prior("rust"), more=programs.map(program);
 const groups=Array.from({length:5},(_,s)=>[old[s*6].stage,weave(old.slice(s*6,s*6+6),more.slice(s*10,s*10+10),[
 [1,2,4,7,11,13],[1,2,4,7,9,11],[1,3,4,6,9,11],[1,2,6,9,12,15],[1,4,8,10,12,15]][s])]);
 groups.push(["进阶 · 并发与异步",[old[30],more[50],old[31],more[52],old[32],more[51],old[33],more[53]]],
 ["专题 · 声明宏与过程宏",[old[34],...more.slice(54,63)]],["结课 · 文本检索器",[more[63],old[35]]]);
 let n=0,prev;
 pkg.stages=groups.map(([title,rows],stage)=>({id:"r"+stage,title,lessons:rows.map((r,i)=>{
   const index=n++,other=rows[i%2?i-1:i+1], last=prev;prev=r.id;
   const proc=index>=95&&index<=97;
   const [lab,map,detail,experiment]=labNotes[index>=98?24:proc?23:index>=88?22:Math.floor(index/4)];
   const solution=proc?macroFiles[2].content:r.answer;
   const lines=r.sample.split("\n");
   const point=lines.findIndex(line=>line.includes("assert_eq!")||line.includes("println!"));
   return {id:r.id,title:r.title,minutes:30+Math.min(30,stage*5),prerequisites:last?[last]:[],
    objectives:["掌握"+r.title,"解释示例的关键步骤，亲自验证边界情况"],
    sections:[
      section("可运行示例",r.sample,"code"),
      section("关键机制",(r.meaning!==r.rule?r.meaning+"\n":"")+r.rule),
      section("执行路径 · "+lab,map,"diagram"),
      section("如何读这段程序",detail),
      section("逐行走读",walk(r.sample)),
      section("预判与核对",r.question+"\n"+r.yes+"。"+r.why),
      section("常见误区与修正",r.tip),
      section("对照程序 · "+other.title,other.sample,"code"),
      section("比较两种情形",other.rule+"\n"+other.tip+"\n先把两段程序分别保存在独立目录。写下每段的输入、返回类型和外部可见变化，再圈出决定结果的最小表达式。"),
      section("对照程序走读",walk(other.sample)),
      section("动手实验",experiment),
      section("检查结果与回归验证","先预测对照程序的行为。"+other.question+" 结合程序中的值和类型，判断「"+other.yes+"」和「"+other.no+"」分别代表什么。\n"+other.why+"\n再试一处小改动："+other.exercise+" 先保留原始样例；修改后把新旧用例分别执行一次，若只有一个通过，就从最早偏离预期的位置检查输入、类型和控制流。"),

      section("本地验证",proc?"展开下方的项目文件，按相对路径建立两个 crate。进入含有 [workspace] 的 Cargo.toml 所在目录，执行 cargo run --offline -p example。预期为 demo: 10。示例派生宏只处理不含泛型和可见性修饰的单元结构体。":"单文件可保存为 main.rs，运行 rustc --edition 2024 main.rs。Windows 执行 .\\main.exe，其他系统执行 ./main。使用 Cargo 时把程序放入 src/main.rs，先 cargo check，再 cargo run。测试函数用 cargo test 触发。工作台只展示代码，导入代码请先审阅。")
    ],
    files:proc?macroFiles:[{path:"src/main.rs",content:r.sample}],
    media:index===94?[demoVideo]:[],
    exercises:[
     quiz(r.question,r.yes,r.no,r.why,index),
     task("reading","指出示例中能验证结果的一行代码，并说明它和本课机制的联系。",point<0?r.sample:lines[point].trim(),r.rule),
     task("debug","写下容易犯的错误或适用边界，并说明如何通过对照实验检查。",r.tip,experiment),
     quiz("迁移判断 · "+other.question,other.yes,other.no,other.why,index+1),
     task("code","对照程序改写 · "+other.exercise,other.answer,other.tip),
     task("code",r.exercise,r.answer,(r.expected?"修改后的预期值为 "+r.expected+"。":"")+r.rule+" "+r.tip),
     ...(proc?[task("practice","在完整项目中定位本课过程宏入口，比较输入、输出和调用方式。",solution,"double 接收表达式并构造分组，Marker 追加实现，with_label 保留原项并增加函数。")]:[])
    ],sources:proc||stage===6?[{title:"Rust Reference",url:"https://doc.rust-lang.org/reference/"+(proc?"procedural-macros":"macros-by-example")+".html"}]:[r.source]};
 })}));
 return parseCourse(pkg);
}
