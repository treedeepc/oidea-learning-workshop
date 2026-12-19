// Run from the repository root after building the web assets and plugin.wasm.
import {cpSync,mkdirSync,mkdtempSync} from "node:fs";
import {join} from "node:path";
mkdirSync("target",{recursive:true});
const dir=mkdtempSync("target/study-market-");
for(const file of ["dist/plugin.wasm","README.md","CHANGELOG.md","CHANGELOG.zh-CN.md","locales","web","docs","generators","src/mcp"]){
 cpSync(file,join(dir,file),{recursive:true});
}
cpSync("plugin.toml",join(dir,"plugin.toml"));
console.log(dir);
