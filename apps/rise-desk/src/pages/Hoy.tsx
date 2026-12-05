import {EditionView} from "~/components/paper";
import {useToday} from "~/hooks/data";

/** «Hoy»: el periódico del día. Solo publicaciones con feed_date de hoy (Amsterdam); cambia solo a medianoche. */
export function Hoy(){
  const today=useToday();
  return <EditionView key={today} date={today} today={today} mode="today"/>;
}
