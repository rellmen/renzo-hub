import {describe,expect,it} from "vitest";
import katex from "katex";
import {toLatex} from "./latex";
import {evaluate,formatResult} from "./calc";
import {emptyPizarra,modesFor,paperFor,pizarraId,sanitize,simplify} from "./pizarra";

const renders=(s:string)=>{katex.renderToString(toLatex(s),{throwOnError:true,strict:"error"});return true;};

describe("fórmulas: notación sencilla a LaTeX",()=>{
  it("potencias, fracciones y raíces",()=>{
    expect(toLatex("x^2")).toBe("x^{2}");
    expect(toLatex("3/4")).toBe("\\frac{3}{4}");
    expect(toLatex("(a+b)/(c-d)")).toBe("\\frac{a+b}{c-d}");
    expect(toLatex("sqrt(x+1)")).toBe("\\sqrt{x+1}");
    expect(toLatex("sqrt(sqrt(2))")).toBe("\\sqrt{\\sqrt{2}}");
    expect(toLatex("x^(n+1)")).toBe("x^{n+1}");
    expect(toLatex("sqrt(2)/2")).toBe("\\frac{\\sqrt{2}}{2}");
  });
  it("símbolos y funciones",()=>{
    expect(toLatex("2*pi*r")).toBe("2\\cdot \\pi\\cdot r");
    expect(toLatex("x<=3")).toBe("x\\le 3");
    expect(toLatex("sen(x)")).toContain("\\operatorname{sen}");
  });
  it("LaTeX escrito a mano se respeta",()=>{
    expect(toLatex("\\frac{1}{2}")).toBe("\\frac{1}{2}");
    expect(toLatex("")).toBe("");
  });
  it("todo lo que sale compila en KaTeX estricto",()=>{
    for(const s of ["x^2+3x-4=0","(x+1)^2/(2x)","sqrt(b^2-4*a*c)","2^(x-1)<=8","log(100)=2","a/b+c/d","f(x)=3x^2-2x+1","lim x->0"])
      expect(renders(s),s).toBe(true);
  });
});

describe("calculadora",()=>{
  it("operaciones, prioridad y paréntesis",()=>{
    expect(evaluate("2+3*4")).toBe(14);
    expect(evaluate("(2+3)*4")).toBe(20);
    expect(evaluate("2^3^2")).toBe(512);
    expect(evaluate("-2^2")).toBe(-4);
    expect(evaluate("2(3+1)")).toBe(8);
  });
  it("coma decimal, porcentajes y economía",()=>{
    expect(evaluate("1,5*2")).toBe(3);
    expect(evaluate("200*15%")).toBe(30);
    expect(evaluate("1.234,5+0,5")).toBe(1235);
    expect(evaluate("1000*(1+5%)^2")).toBeCloseTo(1102.5,6);
    expect(evaluate("3×4÷2")).toBe(6);
  });
  it("funciones y constantes",()=>{
    expect(evaluate("sqrt(16)")).toBe(4);
    expect(evaluate("log(1000)")).toBeCloseTo(3);
    expect(evaluate("ln(e)")).toBeCloseTo(1);
    expect(evaluate("sin(30)")).toBeCloseTo(0.5);
    expect(evaluate("2pi")).toBeCloseTo(2*Math.PI);
    expect(evaluate("ans*2",21)).toBe(42);
  });
  it("errores claros, nunca ejecuta código",()=>{
    expect(()=>evaluate("1/0")).toThrow(/cero/);
    expect(()=>evaluate("(2+3")).toThrow(/paréntesis/);
    expect(()=>evaluate("alert(1)")).toThrow(/No conozco/);
    expect(()=>evaluate("2+")).toThrow();
    expect(()=>evaluate("ans")).toThrow(/anterior/);
    expect(()=>evaluate("sqrt(-1)")).toThrow(/negativo/);
  });
  it("formato español",()=>{
    expect(formatResult(1102.5)).toBe("1102,5");
    expect(formatResult(0.1+0.2)).toBe("0,3");
    expect(formatResult(-0)).toBe("0");
  });
});

describe("pizarra",()=>{
  it("cada materia tiene su pizarra",()=>{
    expect(modesFor("matematicas")).toEqual(["mano","formulas"]);
    expect(modesFor("economia")).toEqual(["mano","calc"]);
    expect(modesFor("comentario")[0]).toBe("texto");
    expect(paperFor("matematicas")).toBe("grid");
    expect(paperFor("castellano")).toBe("lines");
  });
  it("simplifica trazos sin perder inicio ni final",()=>{
    const p=[0,0,0.2,0.1,0.4,0.2,5,5,5.1,5.05,10,10];
    const s=simplify(p);
    expect(s.slice(0,2)).toEqual([0,0]);
    expect(s.slice(-2)).toEqual([10,10]);
    expect(s.length).toBeLessThan(p.length);
  });
  it("limpia datos guardados corruptos o maliciosos",()=>{
    expect(sanitize(null)).toEqual(emptyPizarra());
    const d=sanitize({pages:[{strokes:[{c:"red;x",w:999,p:[1,2,3]},{c:"#ffffff",w:3,p:[1,2,3,4]},{p:"x"}]}],formulas:[1,"x^2"],text:5,calc:[{expr:"1+1",result:"2"},{}]});
    expect(d.pages[0]!.strokes).toEqual([{c:"#ffffff",w:3,p:[1,2,3,4]}]);
    expect(d.formulas).toEqual(["x^2"]);
    expect(d.text).toBe("");
    expect(d.calc).toEqual([{expr:"1+1",result:"2"}]);
  });
  it("id estable por usuario y lección (sin duplicados entre dispositivos)",async()=>{
    const a=await pizarraId("u1","matematicas-m00-l01");
    expect(a).toBe(await pizarraId("u1","matematicas-m00-l01"));
    expect(a).not.toBe(await pizarraId("u2","matematicas-m00-l01"));
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
