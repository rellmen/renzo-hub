import {Navigate,useParams} from "react-router-dom";
import {EditionView} from "~/components/paper";
import {useToday} from "~/hooks/data";

/** Edición de una fecha anterior (solo desde Archivo). La de hoy redirige a la portada. */
export function Edicion(){
  const {date=""}=useParams();
  const today=useToday();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return <Navigate to="/archivo" replace/>;
  if(date===today)return <Navigate to="/" replace/>;
  return <EditionView key={date} date={date} today={today} mode="archive"/>;
}
