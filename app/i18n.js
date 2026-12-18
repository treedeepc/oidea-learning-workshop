import en from "./en.json" with {type:"json"};
export let preference="auto";
export let locale="zh-CN";
export function setLocale(choice){
 preference=["zh-CN","en"].includes(choice)?choice:"auto";
 const language=preference==="auto"?(window.openidea?.locale||navigator.language):preference;
 locale=/^zh/i.test(language)?"zh-CN":"en";
 document.documentElement.lang=locale;
 document.title=tr("学习工坊");
}
export function tr(key){
 return locale==="en"&&Object.hasOwn(en,key)?en[key]:key;
}
// SDK errors may have a host-provided prefix. Never translate lesson text or user input.
export function serviceError(message){
 if(locale!=="en"||typeof message!=="string")return message;
 return tr(message.replace(/^.*?[:：] (?=[\u4e00-\u9fff])/,"")).replace("服务返回 HTTP ","Server returned HTTP ");
}
if(typeof document!=="undefined")setLocale("auto");
