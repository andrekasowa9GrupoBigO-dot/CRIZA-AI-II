export const NAV_LINKS = [
  { label: 'Especialidades', href: '#ia-especializada' },
  { label: 'Academia', href: '#academia' },
  { label: 'Casos Clínicos', href: '#casos-clinicos' },
  { label: 'Como Funciona', href: '#como-funciona' },
];

export const HERO_CONTENT = {
  kicker: 'UMA NOVA FORMA DE APRENDER MEDICINA.',
  title: 'Aprender medicina, com inteligência aplicada',
  description:
    'A CRIZA AI combina inteligência artificial, conhecimento científico e experiências interactivas para transformar a forma como os estudantes de Medicina aprendem, exploram e desenvolvem o raciocínio clínico.',
  primaryCta: 'Começar gratuitamente',
  secondaryCta: 'Explorar a plataforma',
  highlights: [
    '12 Especialidades Médicas',
    'Laboratório Anatómico 3D',
    'Simulação de Casos Clínicos',
  ],
};

export const MASTER_AGENT = {
  name: 'Coordenador Clínico',
  role: 'Agente Orquestrador',
  description:
    'Analisa cada questão clínica, activa os especialistas relevantes em paralelo e sintetiza uma resposta estruturada com rigor científico.',
  capabilities: [
    'Orquestração paralela',
    'RAG documental indexado',
    'Memória de sessão',
    'Texto e voz em tempo real',
  ],
};

export const SPECIALIST_FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'basic', label: 'Ciências Básicas' },
  { id: 'clinical', label: 'Clínica & Diagnóstico' },
];

export const SPECIALISTS = [
  {
    id: 'anatomy',
    name: 'Anatomia e Fisiologia',
    shortName: 'Anatomia',
    icon: 'heart',
    domain: 'Morfologia & TA2',
    category: 'basic',
    featured: true,
    summary: 'Relaciona estruturas anatómicas, terminologia TA2 e fisiologia com o Laboratório 3D.',
    samplePrompt: 'Descreve as relações anatómicas do nervo vago no mediastino superior.',
  },
  {
    id: 'clinical_reasoning',
    name: 'Raciocínio Clínico',
    shortName: 'Raciocínio',
    icon: 'brain',
    domain: 'Diagnóstico Diferencial',
    category: 'clinical',
    featured: true,
    summary: 'Organiza diferenciais hierarquizados, red flags e estratégias de decisão clínica.',
    samplePrompt: 'Organiza o diagnóstico diferencial hierarquizado de dispneia súbita no adulto.',
  },
  {
    id: 'pathology',
    name: 'Patologia',
    shortName: 'Patologia',
    icon: 'virus',
    domain: 'Fisiopatologia',
    category: 'basic',
    summary: 'Aprofunda lesão celular, resposta inflamatória e bases das doenças sistémicas.',
    samplePrompt: 'Resume os eventos vasculares e celulares da inflamação aguda.',
  },
  {
    id: 'pharmacology',
    name: 'Farmacologia',
    shortName: 'Fármacos',
    icon: 'pill',
    domain: 'Terapêutica',
    category: 'basic',
    summary: 'Detalha mecanismos de acção, farmacocinética, efeitos adversos e interacções.',
    samplePrompt: 'Compara IECA e bloqueadores dos canais de cálcio na hipertensão.',
  },
  {
    id: 'clinical_skills',
    name: 'Competências Clínicas',
    shortName: 'Semiologia',
    icon: 'stethoscope',
    domain: 'Semiologia',
    category: 'clinical',
    summary: 'Guia a anamnese dirigida, exame físico sistematizado e sinais de alarme.',
    samplePrompt: 'Como estruturar a anamnese perante dor torácica aguda?',
  },
  {
    id: 'research',
    name: 'Investigação Científica',
    shortName: 'Evidência',
    icon: 'microscope',
    domain: 'Evidência',
    category: 'basic',
    summary: 'Sintetiza directrizes clínicas e literatura médica indexada na tua biblioteca.',
    samplePrompt: 'Quais os critérios actuais da insuficiência cardíaca com FE preservada?',
  },
  {
    id: 'tutor',
    name: 'Tutor Médico',
    shortName: 'Tutor IA',
    icon: 'book',
    domain: 'Didática',
    category: 'basic',
    summary: 'Explica mecanismos passo a passo e adapta a profundidade ao teu ano académico.',
    samplePrompt: 'Explica o sistema renina-angiotensina-aldosterona passo a passo.',
  },
  {
    id: 'visualization_3d',
    name: 'Visualização 3D',
    shortName: 'Anatomia 3D',
    icon: 'cube',
    domain: 'Espaço 3D',
    category: 'basic',
    summary: 'Foca órgãos e sistemas directamente na cena anatómica interactiva.',
    samplePrompt: 'Foca o coração no Laboratório 3D e explica as válvulas semilunares.',
  },
  {
    id: 'obstetrics',
    name: 'Obstetrícia',
    shortName: 'Obstetrícia',
    icon: 'maternal',
    domain: 'Materno-Fetal',
    category: 'clinical',
    summary: 'Acompanha fisiologia gestacional, pré-natal, parto e urgências obstétricas.',
    samplePrompt: 'Critérios de gravidade da pré-eclâmpsia e conduta inicial.',
  },
  {
    id: 'vision',
    name: 'Visão e Gestos',
    shortName: 'Visão',
    icon: 'eye',
    domain: 'Multimodal',
    category: 'clinical',
    summary: 'Analisa esquemas anatómicos e imagens médicas anexadas para estudo.',
    samplePrompt: 'Identifica os principais referenciais anatómicos desta imagem.',
  },
  {
    id: 'voice',
    name: 'Assistente de Voz',
    shortName: 'Voz Clínica',
    icon: 'mic',
    domain: 'Áudio Fluido',
    category: 'clinical',
    summary: 'Revisões orais rápidas e diálogo clínico natural em Português.',
    samplePrompt: 'Faz uma revisão oral sobre os pares cranianos motores.',
  },
  {
    id: 'automation_memory',
    name: 'Memória e Automação',
    shortName: 'Memória',
    icon: 'layers',
    domain: 'Revisão',
    category: 'clinical',
    summary: 'Consolida notas da sessão e preserva o contexto contínuo do teu estudo.',
    samplePrompt: 'Sintetiza os três conceitos-chave da sessão de hoje.',
  },
];

export const LAB_3D_CONTENT = {
  eyebrow: 'Laboratório Anatómico 3D',
  title: 'Anatomia humana em alta definição espacial.',
  description:
    'Isole estruturas por camada, explore relações topográficas com terminologia TA2 e ligue o modelo directamente às explicações do Assistente.',
  specs: [
    {
      label: '9 Sistemas',
      detail: 'Esquelético, muscular, cardiovascular, nervoso, respiratório e visceral.',
    },
    {
      label: 'Modelos 3D Interactivos',
      detail: 'Malhas Z-Anatomy com controlo de camadas e pesquisa TA2.',
    },
    {
      label: 'Cortes em Tempo Real',
      detail: 'Planos Axial, Sagital e Coronal com modo transparência e Raio-X.',
    },
  ],
};

export const CLINICAL_CASES_CONTENT = {
  eyebrow: 'Casos Clínicos Interactivos',
  title: 'Treina a decisão clínica com segurança.',
  description:
    'Analisa sinais vitais, conduz a anamnese simulada e valida o teu diagnóstico diferencial com preceptoria estruturada.',
  disclaimer:
    'Simulações exclusivamente educativas — não substituem avaliação clínica presencial.',
  previewCases: [
    {
      specialty: 'Cardiologia',
      difficulty: 'Avançado',
      title: 'Dor torácica com elevação de ST',
      patient: 'Homem, 58 anos · Dor opressiva há 40 min com irradiação esquerda',
      vitals: [
        { label: 'PA', value: '148/92', altered: true },
        { label: 'FC', value: '112 bpm', altered: true },
        { label: 'SpO₂', value: '94%', altered: true },
        { label: 'Temp', value: '36,8 °C', altered: false },
      ],
      question: 'A dor alivia em repouso?',
      answer: 'Não. Mantém-se opressiva em repouso, com sudação fria.',
      focus: 'ECG de 12 derivações, estratificação imediata e diferenciais vitais.',
      image: '/assets/landing/criza-lab-3d.jpg',
      imageAlt: 'Visualização anatómica 3D do coração e grandes vasos para caso de Cardiologia',
    },
    {
      specialty: 'Pneumologia',
      difficulty: 'Intermédio',
      title: 'Dispneia e febre após viagem longa',
      patient: 'Mulher, 34 anos · Dispneia progressiva há 3 dias e dor pleurítica',
      vitals: [
        { label: 'PA', value: '118/76', altered: false },
        { label: 'FC', value: '104 bpm', altered: true },
        { label: 'FR', value: '26 irpm', altered: true },
        { label: 'SpO₂', value: '91%', altered: true },
      ],
      question: 'A tosse tornou-se produtiva?',
      answer: 'Sim, expectoração amarelada e dor agravada à inspiração.',
      focus: 'Troca gasosa, consolidação lobar e exclusão de embolia pulmonar.',
      image: '/assets/landing/criza-assistant-core.jpg',
      imageAlt: 'Núcleo analítico respiratório e monitorização clínica para caso de Pneumologia',
    },
    {
      specialty: 'Neurologia',
      difficulty: 'Avançado',
      title: 'Cefaleia súbita de intensidade máxima',
      patient: 'Homem, 45 anos · Início explosivo durante esforço há 90 min',
      vitals: [
        { label: 'PA', value: '186/108', altered: true },
        { label: 'FC', value: '96 bpm', altered: true },
        { label: 'FR', value: '20 irpm', altered: false },
        { label: 'SpO₂', value: '97%', altered: false },
      ],
      question: 'Houve aura visual prévia?',
      answer: 'Não. Dor máxima imediata desde o início, com vómitos.',
      focus: 'Red flags neurológicos, angio-TC urgente e conduta inicial.',
      image: '/assets/landing/criza-hero-core.jpg',
      imageAlt: 'Visualização neural em alta definição para caso de Neurologia',
    },
  ],
};

export const LIBRARY_CONTENT = {
  eyebrow: 'Biblioteca RAG',
  title: 'Os teus apontamentos ligados aos agentes.',
  description:
    'Carrega artigos em PDF ou notas clínicas e pesquisa com citações directas por especialidade.',
  highlights: [
    'Indexação por especialidade ou base global',
    'Leitura instantânea de PDFs e notas clínicas',
    'Respostas fundamentadas com citação de fonte',
  ],
  mockupDocs: [
    { title: 'Diretrizes ESC Insuficiência Cardíaca.pdf', scope: 'Cardiologia · 42 excertos', match: '98%' },
    { title: 'Farmacologia Renal & Anti-hipertensores.md', scope: 'Farmacologia · 19 excertos', match: '94%' },
    { title: 'Atlas Mediastino & Nervo Vago.pdf', scope: 'Anatomia · 27 excertos', match: '91%' },
  ],
  mockupQuery: 'Critérios diagnósticos de IC com fração de ejeção preservada',
};

export const ACADEMY_CONTENT = {
  eyebrow: 'Academia Médica',
  title: 'Aprender, rever e medir evolução.',
  description:
    'Trilhas modulares por disciplina com flashcards de repetição activa e quizzes com feedback clínico imediato.',
  tracks: [
    { name: 'Anatomia & Fisiologia', level: 'Fundamental', progress: 84, modules: '12 módulos' },
    { name: 'Farmacologia Clínica', level: 'Intermédio', progress: 68, modules: '9 módulos' },
    { name: 'Semiologia & Raciocínio', level: 'Avançado', progress: 52, modules: '10 módulos' },
  ],
  pillars: [
    'Sínteses orientadas a exame',
    'Flashcards de revisão activa',
    'Quizzes comentados por tema',
    'Registo contínuo de domínio',
  ],
};

export const HOW_IT_WORKS_STEPS = [
  {
    step: '01.',
    title: 'Cria a tua conta',
    body: 'Registo rápido com e-mail académico ou acesso Google.',
  },
  {
    step: '02.',
    title: 'Define o teu perfil',
    body: 'Ajusta ano, disciplinas prioritárias e tom do assistente.',
  },
  {
    step: '03.',
    title: 'Explora em 3D e IA',
    body: 'Alterna entre agentes, anatomia interactiva e biblioteca RAG.',
  },
  {
    step: '04.',
    title: 'Consolida na prática',
    body: 'Treina casos clínicos, quizzes e flashcards ao teu ritmo.',
  },
];

export const FAQ_ITEMS = [
  {
    question: 'O que é a CRIZA AI?',
    answer:
      'Uma plataforma de aprendizagem médica que integra um Assistente multiagente com 12 especialidades, Laboratório Anatómico 3D, Casos Clínicos simulados, Academia e Biblioteca RAG.',
  },
  {
    question: 'Como funciona o Coordenador Clínico?',
    answer:
      'Analisa a tua questão, delega subtarefas aos especialistas relevantes em paralelo e devolve uma síntese clara — ou podes consultar qualquer agente directamente.',
  },
  {
    question: 'O Laboratório 3D corre no navegador?',
    answer:
      'Sim. Funciona directamente no browser com modelos Z-Anatomy de 9 sistemas, controlo de camadas, transparência, cortes em tempo real e pesquisa TA2.',
  },
  {
    question: 'Posso carregar os meus PDFs de estudo?',
    answer:
      'Sim. A Biblioteca RAG indexa ficheiros PDF e notas clínicas para fundamentar as respostas dos agentes com excertos das tuas fontes.',
  },
  {
    question: 'Os casos clínicos substituem prática médica?',
    answer:
      'Não. Todas as simulações e respostas têm finalidade estritamente educativa e não substituem avaliação clínica presencial.',
  },
];

export const LEGAL_CONTENT = {
  privacy: {
    title: 'Política de Privacidade',
    sections: [
      {
        heading: 'Dados de conta e perfil académico',
        text: 'A CRIZA AI utiliza apenas os dados fornecidos no registo e onboarding para personalizar a tua experiência de estudo.',
      },
      {
        heading: 'Documentos e sessões',
        text: 'Os ficheiros carregados na Biblioteca e o histórico de conversas servem exclusivamente para contextualizar as sessões dentro da plataforma.',
      },
      {
        heading: 'Controlo pelo utilizador',
        text: 'Podes editar o teu perfil e remover documentos indexados a qualquer momento.',
      },
    ],
  },
  terms: {
    title: 'Termos de Utilização',
    sections: [
      {
        heading: 'Finalidade educativa',
        text: 'A CRIZA AI destina-se ao estudo médico, revisão académica e treino simulado, não constituindo dispositivo médico.',
      },
      {
        heading: 'Responsabilidade clínica',
        text: 'Nenhuma resposta gerada por IA substitui julgamento clínico presencial ou orientação por profissionais de saúde habilitados.',
      },
    ],
  },
};
