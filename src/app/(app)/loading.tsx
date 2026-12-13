import { PleioneMark } from "@/components/brand";

/** Carregando: a Seta avança (sai por cima e volta por baixo); nunca gira. */
export default function Loading() {
  return (
    <div className="grid min-h-[50vh] place-items-center" role="status" aria-live="polite">
      <div className="grid justify-items-center gap-3 text-fg">
        <PleioneMark size={56} motion="loading" />
        <span className="font-mono text-xs text-muted">carregando</span>
      </div>
    </div>
  );
}
