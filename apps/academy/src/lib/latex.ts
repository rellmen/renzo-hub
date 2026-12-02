// Pizarra · notación sencilla → LaTeX para la vista previa con KaTeX.
// Se escribe como en la calculadora: x^2, 3/4, sqrt(x), (a+b)/(c-d), pi, <=, >=, !=, *.
// Si la línea ya trae una barra invertida (\frac, \sqrt…) se entiende que es LaTeX y no se toca.

const WORDS:Record<string,string>={
  pi:"\\pi",alpha:"\\alpha",beta:"\\beta",theta:"\\theta",delta:"\\Delta",lambda:"\\lambda",mu:"\\mu",sigma:"\\sigma",
  infinito:"\\infty",inf:"\\infty",
};
const FUNCS=["sin","cos","tan","sen","ln","log","lim"];

/** Índice del paréntesis que cierra el que está en `open`, o -1. */
function closing(s:string,open:number){
  let d=0;
  for(let i=open;i<s.length;i++){if(s[i]==="(")d++;else if(s[i]===")"){d--;if(d===0)return i;}}
  return -1;
}
/** Índice del paréntesis que abre el que está en `close`, o -1. */
function opening(s:string,close:number){
  let d=0;
  for(let i=close;i>=0;i--){if(s[i]===")")d++;else if(s[i]==="("){d--;if(d===0)return i;}}
  return -1;
}

/** sqrt(...) y raiz(...) → \sqrt{...}; abs(...) → \left|...\right|. Recursivo para anidados. */
function functions(s:string):string{
  const re=/\b(sqrt|raiz|abs)\(/;
  let m:RegExpExecArray|null;
  let guard=0;
  while((m=re.exec(s))&&guard++<50){
    const open=m.index+m[1]!.length;const close=closing(s,open);
    if(close<0)break;
    const inner=functions(s.slice(open+1,close));
    const rep=m[1]==="abs"?`\\left|${inner}\\right|`:`\\sqrt{${inner}}`;
    s=s.slice(0,m.index)+rep+s.slice(close+1);
  }
  return s;
}

/** Operando a la izquierda de `/` o `^`: (...) o un token de letras, números, \cmd{...} */
function leftOperand(s:string,end:number):[number,string]{
  let i=end-1;
  while(i>=0&&s[i]===" ")i--;
  if(i<0)return [end,""];
  if(s[i]===")"){const o=opening(s,i);if(o>=0)return [o,s.slice(o+1,i)];}
  if(s[i]==="}"){ // \sqrt{...} o similar: retrocede hasta la llave y el comando
    let d=0,j=i;for(;j>=0;j--){if(s[j]==="}")d++;else if(s[j]==="{"){d--;if(d===0)break;}}
    let k=j-1;while(k>=0&&/[a-zA-Z\\]/.test(s[k]!))k--;
    return [k+1,s.slice(k+1,i+1)];
  }
  let k=i;while(k>=0&&/[\w.,\\]/.test(s[k]!))k--;
  return [k+1,s.slice(k+1,i+1)];
}
function rightOperand(s:string,start:number):[number,string]{
  let i=start;
  while(i<s.length&&s[i]===" ")i++;
  if(s[i]==="("){const c=closing(s,i);if(c>=0)return [c+1,s.slice(i+1,c)];}
  if(s[i]==="\\"){ // \sqrt{...}
    let k=i+1;while(k<s.length&&/[a-zA-Z]/.test(s[k]!))k++;
    if(s[k]==="{"){let d=0,j=k;for(;j<s.length;j++){if(s[j]==="{")d++;else if(s[j]==="}"){d--;if(d===0)break;}}return [j+1,s.slice(i,j+1)];}
    return [k,s.slice(i,k)];
  }
  let k=i;if(s[k]==="-")k++;
  while(k<s.length&&/[\w.,]/.test(s[k]!))k++;
  return [k,s.slice(i,k)];
}

function powers(s:string){
  let i=s.indexOf("^");let guard=0;
  while(i>=0&&guard++<80){
    if(s[i+1]==="{"){i=s.indexOf("^",i+1);continue;}
    const [end,arg]=rightOperand(s,i+1);
    if(!arg){i=s.indexOf("^",i+1);continue;}
    s=s.slice(0,i)+`^{${arg}}`+s.slice(end);
    i=s.indexOf("^",i+1);
  }
  return s;
}
function fractions(s:string){
  let i=s.indexOf("/");let guard=0;
  while(i>=0&&guard++<80){
    let [start,num]=leftOperand(s,i);const [end,den]=rightOperand(s,i+1);
    // (x+1)^2/(2x): el numerador es la potencia completa, no solo el exponente.
    while(num&&start>0&&s[start-1]==="^"){const [b]=leftOperand(s,start-1);if(b>=start-1)break;start=b;num=s.slice(b,i).trim();}
    if(!num||!den){i=s.indexOf("/",i+1);continue;}
    const rep=`\\frac{${num}}{${den}}`;
    s=s.slice(0,start)+rep+s.slice(end);
    i=s.indexOf("/",start+rep.length);
  }
  return s;
}

export function toLatex(input:string):string{
  const raw=String(input||"").slice(0,2000);
  if(!raw.trim())return "";
  if(raw.includes("\\"))return raw;
  let s=raw;
  s=functions(s);
  s=fractions(s);
  s=powers(s);
  s=s.replace(/<=|≤/g,"\\le ").replace(/>=|≥/g,"\\ge ").replace(/!=|≠/g,"\\ne ").replace(/->|→/g,"\\to ").replace(/\*/g,"\\cdot ");
  s=s.replace(/(?<![\\a-zA-Z])([a-z]+)\b/g,(w)=>WORDS[w]??(FUNCS.includes(w)?`\\${w==="sen"?"operatorname{sen}":w} `:w));
  return s;
}
