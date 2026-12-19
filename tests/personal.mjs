import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const {chromium}=await import(process.env.ATLAS_PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({headless:true,channel:process.env.ATLAS_CHANNEL});
const network=[],errors=[];
const click=(p,name)=>p.getByRole("button",{name,exact:true}).first().click();
async function offline(){
 const p=await browser.newPage({locale:'zh-CN'});
 p.setDefaultTimeout(6500);
 p.on("pageerror",e=>errors.push(e.message));
 await p.route(/^https?:/,r=>{network.push(r.request().url());return r.abort();});
 await p.goto(new URL("../web/study.html",import.meta.url).href);
 await p.waitForSelector(".hero");
 return p;
}
try{
 const a=await offline(),b=await offline();
 await click(a,"导入课程");
 const sample=JSON.parse(readFileSync("docs/english.oicourse","utf8"));
 sample.title="我的摄影笔记";sample.subject="摄影";
 await a.locator("dialog input[type=file]").first().setInputFiles({name:"test.oicourse",mimeType:"application/octet-stream",buffer:Buffer.from(JSON.stringify(sample))});
 await click(a,"局域网分享");
 const offer=await a.getByLabel("邀请信息",{exact:true}).inputValue();
 await click(b,"我的课程");await click(b,"局域网接收");
 await b.getByLabel("收到的邀请").fill(offer);await click(b,"查看课程信息");
 await b.getByText("我的摄影笔记",{exact:true}).waitFor();
 await click(b,"同意接收");
 const reply=await b.getByLabel("回复信息",{exact:true}).inputValue();
 await a.getByLabel("对方的回复").fill(reply);
 await click(a,"确认发送");
 await a.getByText("对方已接收并保存课程。").waitFor({timeout:15000});
 await b.waitForSelector(".course-list");
 await b.reload();await b.waitForSelector(".hero");
 assert.equal(await b.getByText("我的摄影笔记",{exact:true}).count(),1);
 await click(b,"切换教师端");assert.equal(await b.getByText("我的摄影笔记",{exact:true}).count(),0);
 await click(b,"切换学生端");assert.equal(await b.getByText("我的摄影笔记",{exact:true}).count(),1);
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log("PASS two offline browsers, personal WebRTC, persisted import, teacher separation, zero HTTP(S)");
}finally{await browser.close();}
