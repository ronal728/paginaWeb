import {MAX_BYTES,MAX_PIXELS,categories,outputs,available,extension,dimensionsOk,validateFile,signature,bmpBytes,imagePdf} from "./converter-core.mjs";
import {convertPdf} from "./pdf-converter.mjs";
export function installConverter(win){
 const doc=win.document,$=id=>doc.getElementById(id);
 const from=$("cv-from"),to=$("cv-to"),input=$("cv-file"),convert=$("cv-convert"),drop=$("cv-drop");
 if(!from||!to||!input||!convert||!drop)return;
 let category="all",file=null,busy=false,history=[];
 const names={JPG:"JPG / JPEG",DOCX:"Word (.docx)",DOC:"Word (.doc)",PPTX:"PowerPoint (.pptx)",PPT:"PowerPoint (.ppt)",XLSX:"Excel (.xlsx)",XLS:"Excel (.xls)",PDF:"PDF (.pdf)"};
 function icon(node,format){node.className="cv-current-icon "+(format==="PDF"?"cv-pdf":/^(DOCX?|ODT|RTF|TXT)$/.test(format)?"cv-word":/^(PPTX?|ODP)$/.test(format)?"cv-ppt":/^(XLSX?|ODS|CSV)$/.test(format)?"cv-sheet":"cv-image");node.textContent=/^DOCX?$/.test(format)?"W":/^PPTX?$/.test(format)?"P":/^XLSX?$/.test(format)?"X":format}
 function setOptions(sel,values,wanted){sel.replaceChildren();for(const v of values){const o=doc.createElement("option");o.value=v;o.textContent=names[v]||v;sel.append(o)}if(values.includes(wanted))sel.value=wanted}
 function status(text,error=false){$("cv-result").textContent=text;$("cv-result").dataset.error=String(error)}
 function refresh(){
  const ready=available(from.value,to.value);
  for(const opt of to.options)opt.textContent=(names[opt.value]||opt.value)+(available(from.value,opt.value)?"":" · pendiente");
  icon($("cv-from-icon"),from.value);icon($("cv-to-icon"),to.value);
  $("cv-mode").dataset.ready=String(ready);$("cv-mode").textContent=ready?(from.value==="PDF"?(to.value==="DOCX"||to.value==="TXT"?"Disponible · extrae texto editable, sin OCR ni diseño original.":"Disponible · todas las páginas; ZIP si hay varias."):"Disponible · procesado en este navegador. Algunos formatos dependen de su compatibilidad."):"No disponible todavía · requiere un motor adicional. Elige una conversión habilitada.";
  input.accept=from.value==="JPG"?".jpg,.jpeg":from.value==="TIFF"?".tif,.tiff":from.value==="HEIC"?".heic,.heif":"."+from.value.toLowerCase();
  $("cv-file-row").hidden=!file;$("cv-file-name").textContent=file?file.name+" · "+(file.size/1e6).toFixed(2)+" MB":"";
  let valid=false;try{validateFile(file,from.value);valid=true}catch{}
  convert.disabled=busy||!ready||!valid;
  $("cv-file-status").textContent=file?(valid?"Archivo seleccionado localmente.":"El archivo no coincide con el formato seleccionado."):"Selecciona o arrastra un archivo.";
  convert.textContent=busy?"Convirtiendo…":!ready?"Conversión aún no disponible":!valid?"Selecciona un archivo para convertir":"⟳ Convertir archivo";
  for(const b of doc.querySelectorAll("[data-cv-pair]"))b.setAttribute("aria-pressed",String(b.dataset.cvPair===from.value+":"+to.value));
 }
 function choose(cat,source,target){if(busy)return;category=cat;for(const b of doc.querySelectorAll("[data-cv-cat]"))b.setAttribute("aria-pressed",String(b.dataset.cvCat===cat));setOptions(from,categories[cat],source);setOptions(to,outputs[from.value]||[],target);status("");refresh()}
 for(const b of doc.querySelectorAll("[data-cv-cat]"))b.addEventListener("click",()=>choose(b.dataset.cvCat));
 for(const b of doc.querySelectorAll("[data-cv-pair]"))b.addEventListener("click",()=>{const [a,b2]=b.dataset.cvPair.split(":");choose("all",a,b2)});
 from.addEventListener("change",()=>{setOptions(to,outputs[from.value]||[]);status("");refresh()});
 to.addEventListener("change",()=>{status("");refresh()});
 $("cv-swap").addEventListener("click",()=>{const a=from.value,b=to.value;if(outputs[b]?.includes(a))choose("all",b,a);else status("Esta conversión inversa no está prevista.",true)});
 function selectFile(f){if(busy||!f)return;if(f.size>MAX_BYTES||f.size===0){status("El archivo debe tener entre 1 byte y 20 MB.",true);return}const fmt=extension(f.name);if(!categories.all.includes(fmt)){status("Formato no reconocido.",true);return}file=f;const prev=to.value;if(fmt!==from.value)choose("all",fmt,prev);status("");refresh()}
 input.addEventListener("change",()=>{selectFile(input.files[0]);input.value=""});
 drop.addEventListener("dragover",e=>{e.preventDefault();drop.classList.add("cv-drag")});
 drop.addEventListener("dragleave",()=>drop.classList.remove("cv-drag"));
 drop.addEventListener("drop",e=>{e.preventDefault();drop.classList.remove("cv-drag");if(e.dataTransfer.files.length!==1){status("Selecciona un archivo a la vez.",true);return}selectFile(e.dataTransfer.files[0])});
 $("cv-remove").addEventListener("click",()=>{if(!busy){file=null;input.value="";status("");refresh()}});
 function download(item){const url=win.URL.createObjectURL(item.blob);const a=doc.createElement("a");a.href=url;a.download=item.name;doc.body.append(a);a.click();a.remove();win.setTimeout(()=>win.URL.revokeObjectURL(url),30000)}
 function renderHistory(){const root=$("cv-history");root.replaceChildren();$("cv-clear-history").hidden=!history.length;if(!history.length){const p=doc.createElement("p");p.textContent="Aún no hay conversiones en esta sesión.";root.append(p)}
 for(const item of history){const row=doc.createElement("div");row.className="cv-history-row";const symbol=doc.createElement("span");icon(symbol,item.to);const info=doc.createElement("div"),title=doc.createElement("b"),sub=doc.createElement("small");title.textContent=item.name;sub.textContent=item.from+" → "+item.to;info.append(title,sub);const button=doc.createElement("button");button.type="button";button.textContent="↓";button.setAttribute("aria-label","Descargar "+item.name);button.addEventListener("click",()=>download(item));row.append(symbol,info,button);root.append(row)}}
 $("cv-clear-history").addEventListener("click",()=>{history=[];renderHistory()});
 function canvasBlob(canvas,mime){return new Promise((resolve,reject)=>canvas.toBlob(blob=>{if(!blob||blob.type!==mime)reject(Error("El navegador no admite la codificación seleccionada."));else resolve(blob)},mime,.92))}
 convert.addEventListener("click",async()=>{
  if(busy)return;const selected=file,source=from.value,target=to.value;
  if(!available(source,target))return;
  busy=true;for(const control of [from,to,input,$("cv-swap"),$("cv-remove")])control.disabled=true;refresh();status("Convirtiendo en tu dispositivo…");let bitmap,canvas;
  try{
   validateFile(selected,source);
   if(!signature(new Uint8Array(await selected.slice(0,64).arrayBuffer()),source))throw Error("La firma del archivo no coincide con el formato.");
   let blob, outputExtension=target.toLowerCase();
   if(source==="PDF"){
    const result=await convertPdf(selected,target,doc,message=>status(message));blob=result.blob;outputExtension=result.extension;
   }else{
   if(typeof win.createImageBitmap!=="function")throw Error("Tu navegador no admite el decodificador local.");
   try{bitmap=await win.createImageBitmap(selected)}catch{throw Error("Tu navegador no puede decodificar esta imagen o está dañada.")}
   const w=bitmap.width,h=bitmap.height;if(!dimensionsOk(w,h))throw Error("La imagen supera el límite de 12 megapíxeles u 8192 píxeles por lado.");
   canvas=doc.createElement("canvas");canvas.width=w;canvas.height=h;const ctx=canvas.getContext("2d");if(!ctx)throw Error("No se pudo preparar el lienzo.");
   if(["JPG","PDF","BMP"].includes(target)){ctx.fillStyle="#ffffff";ctx.fillRect(0,0,w,h)}
   ctx.drawImage(bitmap,0,0);
   if(target==="BMP")blob=new Blob([bmpBytes(ctx.getImageData(0,0,w,h).data,w,h)],{type:"image/bmp"});
   else if(target==="PDF")blob=imagePdf(new Uint8Array(await (await canvasBlob(canvas,"image/jpeg")).arrayBuffer()),w,h);
   else blob=await canvasBlob(canvas,{"JPG":"image/jpeg","PNG":"image/png","WEBP":"image/webp"}[target]);
   }
   if(blob.size>50_000_000)throw Error("El resultado supera el límite de salida de 50 MB.");
   const basename=selected.name.replace(/\.[^.]+$/,"").replace(/[\\/:*?"<>|\u0000-\u001f]/g,"_").slice(0,120)||"archivo";
   const item={name:basename+"."+outputExtension,blob,from:source,to:target};
   history=[item,...history].slice(0,3);while(history.reduce((n,i)=>n+i.blob.size,0)>60_000_000)history.pop();
   renderHistory();status("Conversión finalizada. Descarga disponible en Conversiones recientes.");download(item);
  }catch(error){status(error instanceof Error?error.message:"No se pudo convertir el archivo.",true)}
  finally{bitmap?.close();if(canvas){canvas.width=0;canvas.height=0}busy=false;for(const control of [from,to,input,$("cv-swap"),$("cv-remove")])control.disabled=false;refresh()}
 });
 choose("all","PDF","DOCX");
}
