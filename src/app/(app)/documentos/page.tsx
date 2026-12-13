import { FileCheck2, FileInput, FileText, Truck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "CT-e e MDF-e" };

const PLAN: { icon: LucideIcon; title: string; body: string; points: string[] }[] = [
  {
    icon: FileInput,
    title: "Receber e validar o CT-e das transportadoras",
    body: "A transportadora envia o XML do CT-e; o TMS confere com a carga antes de aprovar o frete.",
    points: [
      "Importação do XML (upload ou caixa de e-mail dedicada).",
      "Assinatura e autorização conferidas pela chave de acesso.",
      "Valor, peso, notas fiscais e remetente/destinatário comparados com a carga e com a tabela de frete.",
      "Divergência vira ocorrência para o analista, com o motivo.",
    ],
  },
  {
    icon: Truck,
    title: "Registrar o MDF-e de cada viagem",
    body: "O número e a chave do MDF-e ficam ligados à carga, com situação de autorizado, encerrado ou cancelado.",
    points: ["Vínculo do MDF-e com veículo, motorista e CT-e da carga.", "Aviso de MDF-e sem encerramento depois da última entrega."],
  },
  {
    icon: FileText,
    title: "Emissão própria por provedor de DF-e",
    body: "Para a frota própria, a emissão de CT-e e MDF-e passa por um provedor de documentos fiscais eletrônicos homologado, não direto na SEFAZ.",
    points: ["O provedor cuida do certificado, da contingência e das mudanças de leiaute.", "O TMS envia os dados da carga e guarda o XML autorizado e o DACTE/DAMDFE."],
  },
];

export default function Documentos() {
  return (
    <>
      <PageHeader
        eyebrow="frete · fase 2"
        title="CT-e e MDF-e"
        description="Esta área chega na fase 2. Abaixo está o que ela vai fazer; nada aqui emite ou valida documentos ainda."
      />
      <div className="grid gap-4">
        <Card>
          <EmptyState
            title="Documentos fiscais chegam na fase 2"
            description="Enquanto isso, os números de CT-e e MDF-e emitidos fora do sistema aparecem no detalhe de cada carga."
          />
        </Card>
        <div className="grid gap-4 lg:grid-cols-3">
          {PLAN.map((p) => (
            <Card key={p.title}>
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    <p.icon className="size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
                    {p.title}
                  </span>
                }
              />
              <CardBody className="grid gap-3 text-sm text-fg-2">
                <p>{p.body}</p>
                <ul className="list-disc space-y-1 pl-5 text-muted">
                  {p.points.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ))}
        </div>
        <p className="flex items-center gap-2 text-xs text-muted">
          <FileCheck2 className="size-3.5" aria-hidden />
          Fora do escopo: transmissão direta à SEFAZ pelo TMS.
        </p>
      </div>
    </>
  );
}
