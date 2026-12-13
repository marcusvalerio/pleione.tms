"use client";

import { useEffect } from "react";
import { Button, ButtonLink, Card, EmptyState } from "@/components/ui";

/** Erro inesperado numa página do app: mensagem genérica, sem detalhes técnicos na tela. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Card className="mx-auto mt-10 max-w-lg">
      <EmptyState title="Não foi possível carregar esta página" description="Tente de novo em instantes. Se continuar, avise o suporte informando o horário." />
      <div className="flex justify-center gap-2 pb-8">
        <Button variant="primary" size="sm" onClick={reset}>
          Tentar de novo
        </Button>
        <ButtonLink href="/painel" size="sm">
          Ir para o painel
        </ButtonLink>
      </div>
      {error.digest ? <p className="pb-4 text-center font-mono text-[11px] text-muted">código {error.digest}</p> : null}
    </Card>
  );
}
