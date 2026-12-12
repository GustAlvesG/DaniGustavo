/**
 * ============================================================================
 *  CONTEÚDO DA PÁGINA INICIAL (textos, fotos e ordem das seções)
 * ============================================================================
 *
 * Este arquivo é para editar à vontade. Tudo o que é "apresentação" da home
 * mora aqui; os DADOS DO EVENTO (data, local, programação, traje, perguntas,
 * contato e prazo da confirmação) vêm do banco, pela API, e se
 * editam no seed ou no painel (veja docs/PERSONALIZAR.md).
 *
 * Regrinhas:
 *  - Fotos: coloque o arquivo em `apps/web/public/fotos/` e escreva só o nome
 *    (ex.: "dsc06378.jpg"). Largura e altura são lidas do próprio arquivo.
 *  - `alt`: descreva a foto para quem usa leitor de tela (curto, sem "foto de").
 *  - `posicao`: qual parte da foto fica visível quando ela é cortada
 *    (CSS object-position). "center 30%" = centro na horizontal, 30% do topo.
 *    Use quando um rosto estiver sendo cortado.
 *  - Palavras entre *asteriscos* nos títulos saem em itálico azul.
 *  - {prazo} é trocado pela data limite da confirmação (vinda do banco).
 *  - Salvou, o `pnpm dev` atualiza a página sozinho.
 */

/** Uma foto de `public/fotos`. */
export type Foto = {
  /** Nome do arquivo em apps/web/public/fotos (ex.: "dsc06378.jpg"). */
  arquivo: string;
  /** Descrição para leitor de tela. */
  alt: string;
  /** Parte da foto que aparece no corte (CSS object-position). Padrão: "center". */
  posicao?: string;
};

/** Seções da home. Mude a ordem ou apague uma linha para esconder a seção. */
export type SecaoHome =
  | "historia"
  | "album"
  | "casamento"
  | "versiculo"
  | "programacao"
  | "traje"
  | "presentes"
  | "recados"
  | "rsvp"
  | "duvidas";

/** Cabeçalho comum das seções. */
type Cabecalho = {
  /** Texto do item no menu do topo. Sem ele, a seção não aparece no menu. */
  menu?: string;
  /** Destino do item do menu (padrão: a âncora da seção na home). */
  menuLink?: string;
  /** Rótulo pequeno acima do título (sai como "Página 1 · Nossa história"). */
  rotulo: string;
  /** Título grande. *Palavra* sai em itálico azul. */
  titulo: string;
  /** Frase abaixo do título (opcional). */
  lead?: string;
};

/** Cabeçalho mais os campos próprios de cada seção. */
type Secao = Cabecalho & { [campo: string]: unknown };

export const home = {
  /** Ordem das seções. Apague uma linha para esconder a seção. */
  secoes: [
    "historia",
    "album",
    "casamento",
    "versiculo",
    "programacao",
    "traje",
    "presentes",
    "recados",
    "rsvp",
    "duvidas",
  ] satisfies SecaoHome[] as SecaoHome[],

  /** Numerar os rótulos como páginas de álbum ("Página 1 · ..."). */
  numerarPaginas: true,

  // --------------------------------------------------------------------------
  // Topo (hero): foto de fundo, nomes, data e contagem regressiva.
  // Nomes, data e local vêm do banco.
  // --------------------------------------------------------------------------
  hero: {
    /** Linha pequena acima dos nomes. */
    chamada: "Vamos nos casar",
    /** Foto de fundo em telas largas (computador, tablet deitado). Prefira foto deitada. */
    fotoDesktop: {
      arquivo: "dsc06387.jpg",
      alt: "Dani e Gustavo correndo de mãos dadas no campo dourado ao pôr do sol, com morros ao fundo",
      posicao: "center 60%",
    } satisfies Foto,
    /** Foto de fundo no celular (até 700px de largura). Prefira foto em pé. */
    fotoCelular: {
      arquivo: "dsc06264.jpg",
      alt: "Dani e Gustavo de costas, de mãos dadas, olhando o pôr do sol nas montanhas",
      posicao: "center 45%",
    } satisfies Foto,
    contador: {
      titulo: "Faltam para o nosso sim",
      /** Mensagem no dia do casamento, depois do horário. */
      hoje: "É hoje! Nos vemos no altar.",
      /** Mensagem depois do casamento ({data} = data do casamento). */
      depois: "Casamos em {data}. Obrigado por fazer parte.",
    },
  },

  // --------------------------------------------------------------------------
  // Nossa história: uma polaroid por ano, só com o ano embaixo.
  // --------------------------------------------------------------------------
  historia: {
    menu: "História",
    rotulo: "Nossa história",
    titulo: "Quatro anos *colados* no mesmo álbum",
    lead: "Alguns momentos que nos trouxeram até aqui.",
    momentos: [
      {
        ano: "2022",
        foto: {
          arquivo: "2022.jpg",
          alt: "Dani e Gustavo diante do espelho, de camisas de time de e-sports, ele de branco e ela de preto",
        },
      },
      {
        ano: "2023",
        foto: {
          arquivo: "2023.jpg",
          alt: "Selfie de perto dos dois sorrindo, sob um teto de treliça metálica",
        },
      },
      {
        ano: "2024",
        foto: {
          arquivo: "2024.jpg",
          alt: "Dani e Gustavo sentados numa poltrona sob uma árvore enfeitada de luzinhas",
        },
      },
      {
        ano: "2025",
        foto: {
          arquivo: "2025.jpg",
          alt: "Beijo sob as luzes de Natal, ela de vestido vermelho e ele de camisa preta",
        },
      },
      {
        ano: "2026",
        foto: { arquivo: "dsc05969.jpg", alt: "Casal de branco se beijando no campo dourado" },
      },
    ],
  },

  // --------------------------------------------------------------------------
  // Do nosso álbum: fotos soltas (a altura segue cada foto).
  // --------------------------------------------------------------------------
  album: {
    rotulo: "Pelo caminho",
    titulo: "Do nosso *álbum*",
    fotos: [
      {
        arquivo: "dsc06230.jpg",
        alt: "Abraço testa com testa na luz dourada, montanhas ao fundo",
      },
      {
        arquivo: "dsc04828copiar.jpg",
        alt: "Close do casal em preto e branco",
      },
      {
        arquivo: "dsc06264.jpg",
        alt: "Casal de costas, de mãos dadas, olhando o pôr do sol nas montanhas",
      },
      {
        arquivo: "img_8091.jpg",
        alt: "Casal abraçado à noite, em preto e branco",
      },
      {
        arquivo: "dsc04745.jpg",
        alt: "Casal de mãos dadas, ela olhando para a câmera",
      },
      {
        arquivo: "dsc06378.jpg",
        alt: "Casal caminhando no campo dourado ao pôr do sol",
      },
    ] satisfies Foto[],
    /** Link no fim da seção para a página com todas as fotos (vazio = sem link). */
    linkGaleria: "Ver todas as fotos",
  },

  // --------------------------------------------------------------------------
  // O casamento: data e local vêm do banco. O título é montado
  // com a data ("Sábado, *10 de abril* de 2027").
  // --------------------------------------------------------------------------
  casamento: {
    menu: "O casamento",
    rotulo: "O casamento",
    lead: "Cerimônia e recepção no mesmo lugar, em Volta Redonda.",
    foto: {
      arquivo: "img_8083.jpg",
      alt: "Casal de branco caminhando de mãos dadas no crepúsculo azul",
      posicao: "center 40%",
    } satisfies Foto,
  },

  // --------------------------------------------------------------------------
  // Versículo sobre foto. Cada item de `linhas` aparece em sequência.
  // --------------------------------------------------------------------------
  versiculo: {
    foto: {
      arquivo: "img_8038.jpg",
      alt: "Silhuetas do casal frente a frente no céu do entardecer",
      posicao: "center 40%",
    } satisfies Foto,
    linhas: [
      "“Para que todos vejam, e saibam,",
      "e considerem, e juntamente entendam",
      "que a mão do Senhor fez isto.”",
    ],
    referencia: "Isaías 41:20",
  },

  // --------------------------------------------------------------------------
  // Programação: os horários vêm do banco.
  // --------------------------------------------------------------------------
  programacao: {
    rotulo: "Programação",
    titulo: "O dia, *hora a hora*",
  },

  // --------------------------------------------------------------------------
  // Traje: cores e o que evitar vêm do banco.
  // --------------------------------------------------------------------------
  traje: {
    rotulo: "Dress code",
    titulo: "Traje *passeio*",
    lead: "O traje é passeio. Nas cores, fique à vontade, mas, se puder, dê preferência a tons claros ou azuis. Só pedimos que deixe o branco e o off-white para a noiva.",
    /** Rótulo da lista do que não usar (itens vêm do banco). */
    rotuloEvitar: "Reservado à noiva:",
    foto: {
      arquivo: "dsc065521.jpg",
      alt: "Casal em pé no topo do morro sob céu azul intenso",
      posicao: "center 30%",
    } satisfies Foto,
  },

  // --------------------------------------------------------------------------
  // Presentes: a chamada para a lista em /presentes. Com `botoes` vazio, aparece o aviso.
  // --------------------------------------------------------------------------
  presentes: {
    menu: "Presentes",
    /** O item do menu leva direto à lista, não à seção da home. */
    menuLink: "/presentes",
    rotulo: "Presentes",
    titulo: "Nossa lista de *presentes*",
    texto:
      "Preparamos com carinho uma lista de presentes aqui no site. Se quiser nos presentear, é só escolher um item para a casa nova ou para a lua de mel, ou contribuir com o valor que quiser, no Pix ou no cartão.",
    foto: {
      arquivo: "dsc06230.jpg",
      alt: "Abraço testa com testa na luz dourada",
    } satisfies Foto,
    botoes: [{ texto: "Ver a lista de presentes", link: "/presentes" }] as {
      texto: string;
      link: string;
    }[],
    aviso: "A lista de presentes abre em breve, aqui mesmo.",
  },

  // --------------------------------------------------------------------------
  // Recados: os últimos recados aprovados no painel (o mural todo fica em /recados;
  // os textos dessa página e do formulário estão em content/paginas.ts).
  // --------------------------------------------------------------------------
  recados: {
    rotulo: "Mural de recados",
    titulo: "Palavras de *quem nos quer bem*",
    lead: "Os recados que chegam ficam aqui depois que a gente lê.",
    /** Quantos recados aparecem na home (o resto fica em /recados). */
    quantidade: 3,
    verMural: "Ver o mural todo",
    escrever: "Deixar um recado",
    /** Quando ainda não há recado aprovado. */
    vazio: "Ainda não tem recado por aqui. Que tal ser a primeira pessoa a escrever?",
  },

  // --------------------------------------------------------------------------
  // Confirmação de presença: a resposta de verdade é em /confirmar (busca
  // pelo nome) ou pelo link do convite (/c/...). Aqui é só o convite a ir.
  // --------------------------------------------------------------------------
  rsvp: {
    rotulo: "Confirmação",
    titulo: "Conta pra gente se *você vem*",
    texto: "Responda até {prazo}. Depois dessa data, fale direto com a gente.",
    fotos: [
      { arquivo: "dsc06384.jpg", alt: "" },
      { arquivo: "dsc05969.jpg", alt: "" },
    ] satisfies Foto[],
    cartao: {
      titulo: "Cartão-resposta",
      texto:
        "Digite seu nome como está no convite e responda por todos do seu convite de uma vez. Leva um minuto, e dá para mudar depois.",
      botao: "Confirmar presença",
    },
  },

  // --------------------------------------------------------------------------
  // Dúvidas: perguntas e respostas vêm do banco; o contato também.
  // --------------------------------------------------------------------------
  duvidas: {
    rotulo: "Dúvidas",
    titulo: "Perguntas *frequentes*",
  },

  // --------------------------------------------------------------------------
  // Menu do topo e rodapé.
  // --------------------------------------------------------------------------
  menu: {
    /** Botão de destaque no menu (leva a /confirmar). */
    cta: "Confirmar presença",
    /**
     * Links extras, depois das seções. Galeria vem antes de Dúvidas, mas a
     * seção Dúvidas fica no fim da home; por isso Dúvidas é extra (âncora).
     */
    extras: [
      { texto: "Galeria", link: "/galeria" },
      { texto: "Dúvidas", link: "/#duvidas" },
      { texto: "Cerimonial", link: "/cerimonial" },
    ],
  },
  rodape: {
    /** Frase em itálico no rodapé. */
    frase: "“…que a mão do Senhor fez isto.” Isaías 41:20",
    links: [
      { texto: "Galeria", link: "/galeria" },
      { texto: "Lista de presentes", link: "/presentes" },
      { texto: "Mural de recados", link: "/recados" },
      { texto: "Manual dos padrinhos", link: "/padrinhos" },
      { texto: "Nossa cerimonialista", link: "/cerimonial" },
      { texto: "Confirmar presença", link: "/confirmar" },
    ],
  },
} satisfies {
  secoes: SecaoHome[];
  historia: Secao & {
    momentos: { ano: string; foto: Foto }[];
  };
  album: Secao;
  casamento: Omit<Secao, "titulo">;
  programacao: Secao;
  traje: Secao;
  presentes: Secao;
  recados: Secao & { quantidade: number };
  rsvp: Secao;
  duvidas: Secao;
  [k: string]: unknown;
};

export type HomeContent = typeof home;
