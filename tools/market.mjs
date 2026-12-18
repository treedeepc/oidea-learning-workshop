// Run from the repository root after building the web assets and plugin.wasm.
// Stable API 1.24 rejects the optional defaultTab key on a tabs editor.
import {cpSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
const manifest=readFileSync("plugin.toml","utf8");
const compatible=manifest.replace(/^defaultTab = true\r?\n/m,"");
if(compatible===manifest)throw Error("Review the marketplace manifest for this host version.");
mkdirSync("target",{recursive:true});
const dir=mkdtempSync("target/study-market-");
for(const file of ["dist/plugin.wasm","README.md","CHANGELOG.md","CHANGELOG.zh-CN.md","locales","web","docs","generators","src/mcp"]){
 cpSync(file,join(dir,file),{recursive:true});
}
writeFileSync(join(dir,"plugin.toml"),compatible);
console.log(dir);
