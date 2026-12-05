import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {safeUrl} from "~/lib/desk";

/** Informe en Markdown (GFM: tablas, listas, enlaces). Sin HTML crudo ni imágenes externas; enlaces solo http(s). */
export function Markdown({children}:{children:string}){
  return <div className="md">
    <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml disallowedElements={["img"]} unwrapDisallowed
      urlTransform={u=>safeUrl(u)??""}
      components={{
        a:({href,children})=>href?<a href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a>:<span>{children}</span>,
        table:({children})=><div className="md-table"><table>{children}</table></div>,
      }}>{children}</ReactMarkdown>
  </div>;
}
