import {textDocx} from "./document-zip.mjs";
const base=new URL("./vendor/office/",import.meta.url);
export const officePair=(from,to)=>from==="DOCX"&&to==="PDF";
export const officeCompatible=win=>win.isSecureContext&&win.crossOriginIsolated&&typeof win.SharedArrayBuffer==="function"&&typeof win.WebAssembly==="object"&&typeof win.Worker==="function";
export function validPdf(data){
 const bytes=data instanceof Uint8Array?data:new Uint8Array(data);
 if(bytes.length<100||bytes.length>50_000_000)return false;
 const decoder=new TextDecoder();
 return decoder.decode(bytes.subarray(0,5))==="%PDF-"&&decoder.decode(bytes.subarray(-2048)).includes("%%EOF");
}
function deadline(promise,ms){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("El motor agotó el tiempo de espera.")),ms)})]).finally(()=>clearTimeout(timer))}
export function createOfficeEngine(win,progress=()=>{}){
 let converter=null,ready=false,loading=false;
 async function stop(){ready=false;const current=converter;converter=null;if(current)try{await deadline(Promise.resolve(current.destroy()),5000)}catch{}}
 async function convertBytes(data){
  const result=await deadline(converter.convert(data,{outputFormat:"pdf"},"document.docx"),120000);
  if(!validPdf(result.data))throw Error("El motor no produjo un PDF válido.");
  return new Blob([result.data],{type:"application/pdf"});
 }
 return {
  get ready(){return ready},
  async activate(){
   if(ready)return;if(loading)throw Error("El motor ya se está iniciando.");
   if(!officeCompatible(win))throw Error("Este navegador no admite el motor aislado de Office.");
   loading=true;
   try{
    const {WorkerBrowserConverter,createWasmPaths}=await import("./vendor/office/browser.js");
    converter=new WorkerBrowserConverter({...createWasmPaths(new URL("wasm/",base).href),browserWorkerJs:new URL("browser.worker.js",base).href,onProgress:info=>progress("Preparando motor Office: "+Math.round(Number(info.percent)||0)+" %")});
    await deadline(converter.initialize(),300000);
    progress("Comprobando Word a PDF con un documento ficticio…");
    await convertBytes(new Uint8Array(await textDocx(["CyberDefense: prueba de conversión local."]).arrayBuffer()));
    ready=true;
   }catch(error){await stop();throw error}finally{loading=false}
  },
  async convert(file){
   if(!ready||!converter)throw Error("Activa primero el motor de Office.");
   const data=new Uint8Array(await file.arrayBuffer());
   if(data.length<4||data[0]!==80||data[1]!==75||data[2]!==3||data[3]!==4)throw Error("El archivo no parece un DOCX válido.");
   try{return await convertBytes(data)}catch(error){await stop();throw error}
  },
  stop
 }
}
