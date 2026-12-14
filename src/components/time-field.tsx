"use client";

import { useId, useRef, type KeyboardEvent } from "react";
import { cn } from "./ui";

type Part = "h" | "m";
const pad = (n: number) => String(n).padStart(2, "0");

/** "HH:MM" → [h, m]; valores fora da faixa viram 0. */
function parse(value: string): [number, number] {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!m) return [0, 0];
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return [h >= 0 && h < 24 ? h : 0, mi >= 0 && mi < 60 ? mi : 0];
}

/**
 * Seletor de horário 24 h (valor "HH:MM"), igual em todo navegador e sem AM/PM.
 * Dois campos giratórios (hora e minuto): setas ↑/↓ somam 1, PageUp/PageDown somam 10 no minuto
 * e 3 na hora, Home/End vão ao mínimo/máximo, dígitos digitam direto e pulam para o minuto,
 * ":" também pula. O leitor de tela ouve "Saída do CD, grupo · Hora, 05, giratório".
 */
export function TimeField({
  id,
  label,
  value,
  onChange,
  className,
  invalid,
}: {
  /** id do campo de hora (use no htmlFor do rótulo). */
  id?: string;
  /** Nome do grupo para o leitor de tela (ex.: "Saída do CD"). */
  label: string;
  value: string;
  onChange: (v: string) => void;
  className?: string;
  invalid?: boolean;
}) {
  const auto = useId();
  const hourId = id ?? `${auto}-h`;
  const [h, m] = parse(value);
  const hourRef = useRef<HTMLInputElement>(null);
  const minRef = useRef<HTMLInputElement>(null);
  /** Dígitos digitados no segmento em foco, antes de completar dois. */
  const typed = useRef<{ part: Part; digits: string } | null>(null);

  const emit = (nh: number, nm: number) => onChange(`${pad(nh)}:${pad(nm)}`);
  const set = (part: Part, n: number) => (part === "h" ? emit(n, m) : emit(h, n));

  function onKey(part: Part, e: KeyboardEvent<HTMLInputElement>) {
    const max = part === "h" ? 23 : 59;
    const cur = part === "h" ? h : m;
    const big = part === "h" ? 3 : 10;
    const wrap = (n: number) => ((n % (max + 1)) + max + 1) % (max + 1);
    const step: Record<string, number> = { ArrowUp: 1, ArrowDown: -1, PageUp: big, PageDown: -big };
    if (e.key in step) {
      e.preventDefault();
      typed.current = null;
      set(part, wrap(cur + step[e.key]));
      return;
    }
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      typed.current = null;
      set(part, e.key === "Home" ? 0 : max);
      return;
    }
    if (e.key === "ArrowRight" && part === "h") {
      e.preventDefault();
      minRef.current?.focus();
      return;
    }
    if (e.key === "ArrowLeft" && part === "m") {
      e.preventDefault();
      hourRef.current?.focus();
      return;
    }
    if ((e.key === ":" || e.key === "h" || e.key === ".") && part === "h") {
      e.preventDefault();
      minRef.current?.focus();
      return;
    }
    if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      typed.current = null;
      set(part, 0);
      return;
    }
    if (/^\d$/.test(e.key)) {
      e.preventDefault();
      const prev = typed.current?.part === part ? typed.current.digits : "";
      const digits = prev + e.key;
      const n = Number(digits);
      // segundo dígito, ou um primeiro que não admite segundo (hora 3–9, minuto 6–9): fecha o segmento
      const done = digits.length === 2 || n * 10 > max;
      set(part, Math.min(n, max));
      if (done) {
        typed.current = null;
        if (part === "h") minRef.current?.focus();
      } else {
        typed.current = { part, digits };
      }
    }
    // Tab e demais teclas seguem o comportamento normal
  }

  const seg = (part: Part) => {
    const n = part === "h" ? h : m;
    const name = part === "h" ? "Hora" : "Minuto";
    return (
      <input
        ref={part === "h" ? hourRef : minRef}
        id={part === "h" ? hourId : `${hourId}-min`}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        role="spinbutton"
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={part === "h" ? 23 : 59}
        aria-valuenow={n}
        aria-valuetext={part === "h" ? `${n} ${n === 1 ? "hora" : "horas"}` : `${n} ${n === 1 ? "minuto" : "minutos"}`}
        aria-invalid={invalid || undefined}
        value={pad(n)}
        onChange={() => {}}
        onKeyDown={(e) => onKey(part, e)}
        onFocus={(e) => {
          typed.current = null;
          e.currentTarget.select();
        }}
        onBlur={() => (typed.current = null)}
        className="h-full w-11 rounded-pill bg-transparent text-center font-mono text-sm tabular-nums caret-transparent outline-none selection:bg-transparent focus:bg-signal-soft focus:text-signal-fg"
      />
    );
  };

  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex h-11 items-center rounded-pill px-2 border border-line-strong bg-surface px-0.5 text-fg focus-within:border-focus focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus",
        invalid && "border-crit",
        className,
      )}
      onClick={(e) => {
        if (e.target === e.currentTarget) hourRef.current?.focus();
      }}
    >
      {seg("h")}
      <span aria-hidden className="px-0.5 font-mono text-sm text-muted">
        :
      </span>
      {seg("m")}
      <span className="sr-only">formato 24 horas</span>
    </div>
  );
}
