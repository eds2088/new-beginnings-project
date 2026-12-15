import { createFileRoute } from "@tanstack/react-router";
import { Mail, Shield, Receipt } from "lucide-react";
import { BRAND } from "@/config/brand";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/contato")({
  head: () =>
    seo({
      title: "Contato",
      description: `Fale com a equipe do ${BRAND.name}: suporte, privacidade e assinaturas.`,
      path: "/contato",
    }),
  component: ContactPage,
});

function ContactPage() {
  const items = [
    {
      icon: Mail,
      title: "Suporte e sugestões",
      email: BRAND.emails.contact,
      text: "Dúvidas sobre ferramentas, problemas com algum arquivo ou ideias de recursos.",
    },
    {
      icon: Shield,
      title: "Privacidade (LGPD)",
      email: BRAND.emails.privacy,
      text: "Pedidos sobre seus dados pessoais e o encarregado de proteção de dados.",
    },
    {
      icon: Receipt,
      title: "Assinaturas e pagamentos",
      email: BRAND.emails.billing,
      text: "Cobranças, cancelamento, nota fiscal e direito de arrependimento.",
    },
  ];
  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="font-display text-3xl font-extrabold sm:text-4xl">Contato</h1>
      <p className="mt-3 text-muted-foreground">
        Nunca peça ajuda enviando documentos sigilosos por e-mail: descreva o problema e, se
        possível, use um arquivo de exemplo.
      </p>
      <div className="mt-8 grid gap-4">
        {items.map((it) => (
          <a
            key={it.email}
            href={`mailto:${it.email}`}
            className="flex gap-4 rounded-3xl border bg-card p-5 transition hover:border-primary/50"
          >
            <it.icon className="mt-1 h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
            <span>
              <span className="block font-semibold">{it.title}</span>
              <span className="block text-sm text-muted-foreground">{it.text}</span>
              <span className="mt-1 block text-sm font-medium text-primary">{it.email}</span>
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
