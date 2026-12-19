import {setLocale,tr} from "./i18n.js";
import {host,read} from "./platform.js";
import {btn,el} from "./ui.js";
import {exportFromCatalog} from "./library.js";

const tab=host.tab;
const loading=el(document.querySelector("#app"),"section","box manifest-message",tr("正在读取课时资料…"));
try{
 const {key,params}=await tab.get();
 setLocale(await read("locale","auto"));
 const dialog=await exportFromCatalog(key,params);
 loading.remove();
 if(dialog)dialog.addEventListener("close",()=>tab.close(),{once:true});
 else await tab.close();
}catch(e){
 loading.textContent=e.message;
 btn(loading,tr("关闭"),()=>tab.close());
}
