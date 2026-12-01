// Copia pdf.js auditado del repositorio (vendor/pdfjs) para leer nóminas y extractos en el navegador.
// Mismo origen y sin CDN: el PDF no sale del dispositivo hasta que confirmas.
import {copyFileSync,existsSync,mkdirSync,statSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {join,dirname,resolve} from "node:path";
const app=dirname(dirname(fileURLToPath(import.meta.url)));
const input=resolve(app,"../../vendor/pdfjs"),output=join(app,"public/vendor/pdfjs");
mkdirSync(output,{recursive:true});
for(const name of ["pdf.min.js","pdf.worker.min.js","LICENSE"]){
  const from=join(input,name);
  if(!existsSync(from)||statSync(from).size===0)throw Error("Falta el recurso auditado de pdf.js: "+name);
  copyFileSync(from,join(output,name));
}
console.log("My Finance: pdf.js preparado (autoalojado).");
