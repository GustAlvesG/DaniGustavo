import type { Metadata } from "next";
import { Cabecalho, Enfase, Polaroid } from "@/components/album";
import { LineIcon } from "@/components/brand";
import { PageTransition } from "@/components/site/PageTransition";
import { SiteNav } from "@/components/site/SiteNav";
import { ButtonLink, SectionHeading } from "@/components/ui";
import { cerimonial } from "@/content/cerimonial";
import { getSite } from "@/lib/api/site";

export const metadata: Metadata = {
  title: cerimonial.meta.titulo,
  description: cerimonial.meta.descricao,
};

/**
 * /cerimonial: a indicação da Lu Solano, nossa cerimonialista. Retrato em
 * polaroid ao lado da apresentação, o nosso depoimento num cartão de fio
 * duplo, os serviços (sem preços), a equipe e o convite para falar com ela
 * pelo Instagram. Todo o texto vem de content/cerimonial.ts.
 */
export default async function CerimonialPage() {
  const site = await getSite();
  const c = cerimonial;
  return (
    <PageTransition>
      <SiteNav site={site} current="/cerimonial" />
      <main id="conteudo" className="below-nav flex-1">
        {/* Apresentação */}
        <section className="section-space" aria-labelledby="cerimonial-titulo">
          <div className="page-wrap page-grid items-center gap-y-16">
            <div className="lg:col-span-7">
              <SectionHeading as="h1" id="cerimonial-titulo" rotulo={c.rotulo} lead={c.lead}>
                <Enfase texto={c.titulo} />
              </SectionHeading>
              <div className="mt-8 flex max-w-[52ch] flex-col gap-4 text-lg text-ink">
                {c.apresentacao.map((p) => (
                  <p key={p} className="m-0">
                    {p}
                  </p>
                ))}
              </div>
              <div className="mt-10">
                <ButtonLink href={c.contato.link} target="_blank" rel="noopener" variant="primary">
                  {c.contato.botao}
                </ButtonLink>
              </div>
            </div>
            <div className="w-[min(78%,22rem)] justify-self-center pt-3 lg:col-span-4 lg:col-start-9 lg:w-full">
              <Polaroid
                foto={c.fotoLu}
                sobre="Lu Solano"
                sizes="(max-width: 1024px) 78vw, 360px"
                className="r2 assenta"
              />
            </div>
          </div>
        </section>

        {/* Depoimento: a foto dela num evento e o que a gente tem a dizer. */}
        <section className="surface-areia section-space" aria-labelledby="cerimonial-depoimento">
          <div className="page-wrap page-grid items-center gap-y-14">
            <div className="w-[min(86%,26rem)] justify-self-center pt-3 lg:col-span-5 lg:w-full">
              <Polaroid
                foto={c.fotoEvento}
                sizes="(max-width: 1024px) 86vw, 440px"
                className="r1 assenta-d"
              />
            </div>
            <figure className="cartao rv m-0 flex flex-col gap-6 px-7! py-10! sm:px-12! sm:py-12! lg:col-span-6 lg:col-start-7">
              <h2
                id="cerimonial-depoimento"
                className="rotulo m-0 flex items-center gap-3 text-accent"
              >
                <LineIcon name="coracao" className="size-6" />
                {c.depoimento.rotulo}
              </h2>
              <blockquote className="m-0 font-display text-[1.4rem] leading-snug text-ink italic sm:text-[1.75rem]">
                “{c.depoimento.texto}”
              </blockquote>
              <figcaption className="font-script text-[2.5rem] leading-none text-ink">
                {c.depoimento.assinatura}
              </figcaption>
            </figure>
          </div>
        </section>

        {/* Serviços (sem preços). */}
        <section className="section-space" aria-labelledby="cerimonial-servicos">
          <div className="page-wrap">
            <Cabecalho
              id="cerimonial-servicos"
              rotulo="O que ela faz"
              titulo={c.servicos.titulo}
              lead={c.servicos.lead}
            />
            <ol className="mt-14 grid gap-x-[var(--grid-gap)] gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {c.servicos.itens.map((s, i) => (
                <li key={s.titulo} className="rv flex gap-5 border-t border-line-soft pt-6">
                  <span
                    aria-hidden="true"
                    className="font-display text-3xl leading-none text-accent tabular-nums"
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="flex flex-col gap-1.5">
                    <h3 className="text-xl font-medium text-ink">{s.titulo}</h3>
                    <p className="m-0 text-base text-ink-soft">{s.texto}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Equipe */}
        <section className="pb-[var(--section-space)]" aria-labelledby="cerimonial-equipe">
          <div className="page-wrap page-grid items-center gap-y-14">
            <div className="w-[min(90%,30rem)] justify-self-center pt-3 lg:order-2 lg:col-span-6 lg:col-start-7 lg:w-full">
              <Polaroid
                foto={c.equipe.foto}
                formato="natural"
                sizes="(max-width: 1024px) 90vw, 560px"
                className="r4 assenta"
              />
            </div>
            <div className="lg:order-1 lg:col-span-5">
              <Cabecalho
                id="cerimonial-equipe"
                rotulo="A equipe"
                titulo={c.equipe.titulo}
                alinhamento="esquerda"
                fios="um"
              />
              <p className="m-0 max-w-[46ch] text-lg text-ink">{c.equipe.texto}</p>
            </div>
          </div>
        </section>

        {/* Contato: só o Instagram dela. */}
        <section className="pb-[var(--section-space)]" aria-labelledby="cerimonial-contato">
          <div className="page-wrap page-grid">
            <div className="surface-marinho arco-escuro rv flex flex-col items-center px-7 pt-[clamp(5rem,20vw,8rem)] pb-14 text-center sm:px-12 lg:col-span-8 lg:col-start-3">
              <h2 id="cerimonial-contato" className="titulo text-display-sm! m-0!">
                <Enfase texto={c.contato.titulo} />
              </h2>
              <p className="mt-5 mb-0 max-w-[36ch] text-lg text-ink">{c.contato.texto}</p>
              <p className="mt-3 mb-0 font-display text-2xl text-ink italic">{c.contato.usuario}</p>
              <div className="mt-8">
                <ButtonLink href={c.contato.link} target="_blank" rel="noopener" variant="primary">
                  {c.contato.botao}
                </ButtonLink>
              </div>
            </div>
          </div>
        </section>
      </main>
    </PageTransition>
  );
}
