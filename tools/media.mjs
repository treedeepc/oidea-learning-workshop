import {readFileSync,writeFileSync} from "node:fs";
let code="// Generated from the offline examples in docs/media.\n";
for(const [subject,name] of [["english","demoVoice"],["rust","demoVideo"]]){
 const pkg=JSON.parse(readFileSync("docs/"+subject+".atlas-course.json","utf8"));
 const item=pkg.stages[0].lessons[0].media[0];
 item.base64=readFileSync("docs/"+item.path).toString("base64");
 code+="export const "+name+"="+JSON.stringify(item)+";\n";
}
writeFileSync("app/demo-media.js",code);
