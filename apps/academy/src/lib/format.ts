import {clsx,type ClassValue} from "clsx";
import {twMerge} from "tailwind-merge";
export const cn=(...a:ClassValue[])=>twMerge(clsx(a));
const MES3=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
export const dayShort=(d:string)=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(d||""));return m?`${Number(m[3])} ${MES3[Number(m[2])-1]}`:String(d||"");};
export const WEEKDAY=["L","M","X","J","V","S","D"];
