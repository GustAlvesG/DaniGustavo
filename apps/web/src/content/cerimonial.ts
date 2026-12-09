/**
 * Textos e fotos da página /cerimonial: a indicação da Lu Solano, a
 * cerimonialista que está cuidando do nosso casamento. Mesmo esquema de
 * content/home.ts: as fotos ficam em `apps/web/public/fotos/` e aqui vai só
 * o nome; *palavras* entre asteriscos nos títulos saem em itálico azul.
 *
 * Sem preços nem formas de pagamento aqui: o orçamento dela é só nosso.
 */
import type { Foto } from "./home";

export const cerimonial = {
  /** Título e descrição da aba do navegador (e do link compartilhado). */
  meta: {
    titulo: "Nossa cerimonialista",
    descricao:
      "Lu Solano, a cerimonialista que está cuidando do casamento de Dani e Gustavo, indicada por nós dois.",
  },

  /** Topo da página. */
  rotulo: "Indicação",
  titulo: "Quem cuida do *nosso dia*",
  lead: "A Lu Solano é a cerimonialista que está cuidando do nosso casamento, e não poderíamos deixar de indicá-la!",
  /** Apresentação curta da Lu (um parágrafo por item). */
  apresentacao: [
    "A Lu é especialista em planejamento e execução de eventos. Ela cuida de cada detalhe para que os noivos possam aproveitar o grande dia sem preocupações, contando com uma equipe comprometida do início ao fim.",
    "Para ela, um casamento é muito mais do que um evento: é uma oportunidade de criar conexões reais, com carinho e afeto.",
  ],
  fotoLu: {
    arquivo: "cerimonial-lu.jpg",
    alt: "Lu Solano sorrindo, de braços cruzados, com camisa branca amarrada na cintura e colar dourado, diante de uma parede com cestos e leques de palha",
    posicao: "center center",
  } satisfies Foto,

  /** Por que indicamos. */
  depoimento: {
    rotulo: "Por que indicamos",
    texto:
      "Desde a primeira conversa, a Lu entendeu o casamento dos nossos sonhos e trouxe tranquilidade para cada decisão. É possível sentir o carinho e a dedicação com que ela trabalha, e é muito bom saber que o nosso grande dia está em boas mãos. Se você também está planejando o seu casamento, recomendamos de coração que fale com ela!",
    assinatura: "Dani e Gustavo",
  },
  fotoEvento: {
    arquivo: "cerimonial-evento.jpg",
    alt: "Lu Solano de óculos escuros, sorrindo e orientando convidados num evento ao ar livre",
    posicao: "56% center",
  } satisfies Foto,

  /** O que ela faz. */
  servicos: {
    titulo: "Como ela *ajuda*",
    lead: "Do planejamento ao grande dia, a Lu acompanha tudo de perto.",
    itens: [
      {
        titulo: "Gestão do evento",
        texto:
          "Ela coordena o evento de perto e também atende no formato online, para quem prefere.",
      },
      {
        titulo: "Suporte em cada etapa",
        texto: "Apoio para organizar, desenvolver e colocar em prática cada etapa do evento.",
      },
      {
        titulo: "Confirmação de presença",
        texto:
          "A equipe confirma a presença dos convidados, para a lista chegar certinha ao grande dia.",
      },
      {
        titulo: "Liturgia religiosa",
        texto: "A ordem e os detalhes da cerimônia religiosa, organizados com cuidado.",
      },
      {
        titulo: "Ensaio e cortejo",
        texto:
          "Um ensaio antes do dia e o cortejo organizado, para cada um entrar no momento certo.",
      },
      {
        titulo: "Recepção",
        texto: "Acompanhamento e gestão da festa, para tudo acontecer no tempo certo.",
      },
    ],
  },

  /** A equipe. */
  equipe: {
    titulo: "Uma equipe *inteira*",
    texto:
      "No grande dia, a Lu não trabalha sozinha: vai com ela uma equipe de cerimonialista e assistentes, cada uma cuidando de uma parte, para que os noivos e as famílias só precisem viver o momento.",
    foto: {
      arquivo: "cerimonial-equipe.jpg",
      alt: "Lu Solano e duas assistentes, de macacão bege, sorrindo diante de um painel de folhagens",
    } satisfies Foto,
  },

  /** Contato: só o Instagram dela. */
  contato: {
    titulo: "Quer conversar *com a Lu*?",
    texto: "Ela atende pelo Instagram. Diga que foi indicação nossa!",
    usuario: "@solano_lu",
    link: "https://www.instagram.com/solano_lu/",
    botao: "Falar com a Lu no Instagram",
  },
};
