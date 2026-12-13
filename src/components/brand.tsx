/**
 * Símbolo PLEIONE: a Seta (R2 da linha Steve).
 * Construção: quatro círculos de raio R = 10 numa grade de 100 (ponta, dois pés e a bola do corte,
 * com os três de baixo na mesma linha), ligados só por retas tangentes. Nenhuma outra curva.
 * Geometria fixa: não redesenhe à mão, use <PleioneMark />. Veja docs/DESIGN.md, seção 2.
 */
export const MARK_R = 10;
export const MARK_CIRCLES = [
  { cx: 50, cy: 17, r: MARK_R, side: "ponta" },
  { cx: 81, cy: 83, r: MARK_R, side: "pé" },
  { cx: 50, cy: 83, r: MARK_R, side: "corte" },
  { cx: 19, cy: 83, r: MARK_R, side: "pé" },
] as const;
export const MARK_PATH =
  "M40.95 12.75A10 10 0 0 1 59.05 12.75L90.05 78.75A10 10 0 0 1 74.55 90.64L56.45 75.36A10 10 0 0 0 43.55 75.36L25.45 90.64A10 10 0 0 1 9.95 78.75L40.95 12.75Z";

export type MarkMotion = "reveal" | "loading" | "breathe";

export function PleioneMark({
  size = 32,
  motion,
  className,
  title,
  color = "currentColor",
}: {
  size?: number | string;
  motion?: MarkMotion;
  className?: string;
  title?: string;
  color?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill={color}
      className={[motion ? `mark-${motion}` : "", className].filter(Boolean).join(" ")}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <path className="mark-body" d={MARK_PATH} />
    </svg>
  );
}

/** Ícone do app: grafite com a Seta em menta. O canto é o raio padrão do sistema (rounded-md). */
export function PleioneIcon({ size = 32, motion }: { size?: number; motion?: MarkMotion }) {
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-md bg-graphite text-mint" style={{ width: size, height: size }}>
      <PleioneMark size={Math.round(size * 0.62)} motion={motion} />
    </span>
  );
}

export function PleioneLogo({ size = 30, descriptor = true }: { size?: number; descriptor?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <PleioneIcon size={size + 4} />
      <span className="leading-none">
        <span className="block font-display text-[22px] tracking-tight text-fg lowercase">pleione</span>
        {descriptor ? <span className="mt-0.5 block font-mono text-[10px] text-muted">gestão de transportes</span> : null}
      </span>
    </span>
  );
}
