// Pizarra · calculadora segura (sin eval). Admite coma decimal, + - * × / ÷ ^ %, paréntesis,
// sqrt/raiz, ln, log (base 10), sin/cos/tan (grados), pi, e y la respuesta anterior «ans».
// Pensada para Economía: porcentajes, interés compuesto, ratios.

type Tok={t:"num";v:number}|{t:"op";v:string}|{t:"fn";v:string}|{t:"(" }|{t:")"};
const FN=new Set(["sqrt","raiz","ln","log","sin","sen","cos","tan","abs"]);

function lex(src:string,ans:number|null):Tok[]{
  const s=src.replace(/×/g,"*").replace(/÷/g,"/").replace(/−/g,"-").replace(/\s+/g,"");
  const out:Tok[]=[];let i=0;
  while(i<s.length){
    const c=s[i]!;
    if(/[0-9.,]/.test(c)){
      let j=i;while(j<s.length&&/[0-9.,]/.test(s[j]!))j++;
      let raw=s.slice(i,j);
      // «1.234,5» (miles con punto) o «1,5» (coma decimal) → número JS
      if(raw.includes(",")){raw=raw.replace(/\./g,"").replace(",",".");}
      if(!/^\d*\.?\d+$|^\d+\.$/.test(raw))throw Error(`Número no válido: ${s.slice(i,j)}`);
      out.push({t:"num",v:Number(raw)});i=j;continue;
    }
    if(/[a-zA-Zπ]/.test(c)){
      let j=i;while(j<s.length&&/[a-zA-Zπ]/.test(s[j]!))j++;
      const w=s.slice(i,j).toLowerCase();i=j;
      if(w==="pi"||w==="π"){out.push({t:"num",v:Math.PI});continue;}
      if(w==="e"){out.push({t:"num",v:Math.E});continue;}
      if(w==="ans"){if(ans===null)throw Error("Aún no hay resultado anterior");out.push({t:"num",v:ans});continue;}
      if(FN.has(w)){out.push({t:"fn",v:w});continue;}
      throw Error(`No conozco «${w}»`);
    }
    if(c==="("||c===")"){out.push({t:c});i++;continue;}
    if("+-*/^%".includes(c)){out.push({t:"op",v:c});i++;continue;}
    throw Error(`Carácter no válido: ${c}`);
  }
  return out;
}

/** Descenso recursivo: expr = term (± term)* ; term = factor ((*|/|implícito) factor)* ; factor = unary (^ factor)? ; postfijo % */
export function evaluate(src:string,ans:number|null=null):number{
  const text=String(src||"");
  if(text.length>500)throw Error("Expresión demasiado larga");
  const t=lex(text,ans);let p=0;
  if(!t.length)throw Error("Escribe una operación");
  const peek=()=>t[p];
  const expr=():number=>{
    let v=term();
    for(;;){const k=peek();if(k?.t==="op"&&(k.v==="+"||k.v==="-")){p++;const r=term();v=k.v==="+"?v+r:v-r;}else return v;}
  };
  const term=():number=>{
    let v=unary();
    for(;;){
      const k=peek();
      if(k?.t==="op"&&(k.v==="*"||k.v==="/")){p++;const r=unary();if(k.v==="/"&&r===0)throw Error("División entre cero");v=k.v==="*"?v*r:v/r;}
      else if(k&&(k.t==="num"||k.t==="("||k.t==="fn")){v*=power();} // 2(3+1), 2pi
      else return v;
    }
  };
  // El signo se aplica después de la potencia: -2^2 = -4 (como en el examen).
  const unary=():number=>{
    const k=peek();
    if(k?.t==="op"&&(k.v==="-"||k.v==="+")){p++;const v=unary();return k.v==="-"?-v:v;}
    return power();
  };
  const power=():number=>{
    const b=postfix();
    const k=peek();
    if(k?.t==="op"&&k.v==="^"){p++;const e=unary();const r=Math.pow(b,e);if(!Number.isFinite(r))throw Error("Resultado fuera de rango");return r;}
    return b;
  };
  const postfix=():number=>{
    let v=primary();
    while(peek()?.t==="op"&&(peek() as {v:string}).v==="%"){p++;v=v/100;}
    return v;
  };
  const primary=():number=>{
    const k=t[p++];
    if(!k)throw Error("Falta un número al final");
    if(k.t==="num")return k.v;
    if(k.t==="("){const v=expr();if(t[p++]?.t!==")")throw Error("Falta cerrar un paréntesis");return v;}
    if(k.t==="fn"){
      const a=postfix();
      const rad=a*Math.PI/180;
      switch(k.v){
        case "sqrt":case "raiz":if(a<0)throw Error("Raíz de un número negativo");return Math.sqrt(a);
        case "ln":if(a<=0)throw Error("ln solo de números positivos");return Math.log(a);
        case "log":if(a<=0)throw Error("log solo de números positivos");return Math.log10(a);
        case "sin":case "sen":return Math.sin(rad);
        case "cos":return Math.cos(rad);
        case "tan":return Math.tan(rad);
        case "abs":return Math.abs(a);
      }
    }
    throw Error("Expresión incompleta");
  };
  const v=expr();
  if(p<t.length)throw Error("Sobra algo al final (¿falta un operador o un paréntesis?)");
  if(!Number.isFinite(v))throw Error("Resultado no válido");
  return v;
}

/** Formato español: coma decimal, hasta 10 cifras significativas, sin ceros de relleno. */
export function formatResult(v:number){
  if(Object.is(v,-0))v=0;
  const r=Math.abs(v)>=1e12||(Math.abs(v)>0&&Math.abs(v)<1e-6)?v.toExponential(6):String(Number(v.toPrecision(10)));
  return r.replace(".",",");
}
