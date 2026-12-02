// Rise Academy: mismo tutor de idiomas que Rise (consentimiento, JWT y cupo en servidor).
// Solo responde si el proyecto Vercel tiene SELFLEARN_AI_* y OPENROUTER_API_KEY; si no, el tutor se muestra apagado.
export {default} from "../../rise-react/server/selflearn-tutor.mjs";
export const config={maxDuration:60};
