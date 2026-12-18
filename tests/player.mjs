import assert from "node:assert/strict";
const {chromium}=await import(process.env.ATLAS_PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({headless:true,channel:process.env.ATLAS_CHANNEL});
const errors=[];
try{
 const p=await browser.newPage({locale:"zh-CN",viewport:{width:1310,height:920}});
 p.setDefaultTimeout(8000);
 p.on("pageerror",e=>errors.push(e.message));
 const click=name=>p.getByRole("button",{name,exact:true}).first().click();
 await p.goto(new URL("../web/study.html",import.meta.url).href);
 await click("导入课程");await p.locator('dialog input[type=file]').first().setInputFiles('dist/sample-course.zip');
 await p.locator(".course-list button").nth(2).click();
 const player=p.locator(".player");
 for(const type of ["audio","video"]){
   const media=player.locator(type);
   await p.waitForFunction(type=>document.querySelector(".player "+type)?.duration>0,type);
   await click("静音");assert.equal(await media.evaluate(n=>n.muted),true);
   await click("播放");await p.waitForFunction(type=>document.querySelector(".player "+type).currentTime>.1,type);
   await click("暂停");await click("取消静音");
   await player.getByLabel("播放速度").selectOption("1.5");assert.equal(await media.evaluate(n=>n.playbackRate),1.5);
   const seek=player.getByLabel("播放进度");await seek.scrollIntoViewIfNeeded();
   const area=await seek.boundingBox();
   await seek.click({position:{x:area.width*.56,y:15}});
   await p.waitForFunction(type=>!document.querySelector(".player "+type).seeking,type);
   const fraction=await media.evaluate(n=>n.currentTime/n.duration);
   assert.ok(Math.abs(fraction-.56)<.025);
   assert.ok((await seek.evaluate(s=>parseFloat(s.style.getPropertyValue("--played"))))>50);
   await seek.press("ArrowRight");assert.ok(await media.evaluate(n=>n.currentTime/n.duration)>fraction);
   if(type==="video"){
     await click("全屏");
     await p.waitForFunction(()=>document.fullscreenElement||document.querySelector(".expanded"));
     await click("退出全屏");await p.waitForFunction(()=>!document.fullscreenElement&&!document.querySelector(".expanded"));
   }
   await seek.blur();
   await player.screenshot({path:"target/player-"+type+".png"});
   await p.emulateMedia({colorScheme:"dark"});
   for(const width of [910,660,410,360,320]){
      await p.setViewportSize({width,height:850});
      const fits=await player.evaluate(box=>[box,box.querySelector(".player-controls"),document.documentElement].every(x=>x.scrollWidth<=x.clientWidth+1));
      assert.ok(fits,type+width);
      if(width===360)await player.screenshot({path:"target/player-small-"+type+".png"});
   }
   await p.emulateMedia({colorScheme:"light"});
   await p.setViewportSize({width:1310,height:920});
   if(type==="audio")await click("下一课");
 }
 assert.deepEqual(errors,[]);
 console.log("PASS themed audio/video controls, seek, volume, rate, fullscreen and light/dark narrow layouts");
}finally{await browser.close();}
