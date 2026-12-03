import { modelGateway } from './modelGateway.js';
import { memoryService } from './memory.js';
import { ragService } from './rag.js';

export const AGENTS_CATALOG = [
  { id: 'master-agent', name: 'Coordenador Clínico', specialty: 'Orquestração', description: 'Encaminha intenções para os agentes especializados.', status: 'active', mvp: true },
  { id: 'medical-tutor', name: 'Tutor Médico', specialty: 'Ensino médico', description: 'Apoia estudo clínico e explicação de conceitos.', status: 'active', mvp: true },
  { id: 'medical-research', name: 'Investigação Científica', specialty: 'Investigação científica', description: 'Pesquisa e síntese de literatura médica.', status: 'active', mvp: true },
  { id: 'anatomy-physiology', name: 'Anatomia e Fisiologia', specialty: 'Anatomia e fisiologia', description: 'Modelos anatómicos e fisiológicos 3D.', status: 'active', mvp: true },
  { id: 'clinical-diagnosis', name: 'Diagnóstico Clínico', specialty: 'Diagnóstico clínico', description: 'Organização de raciocínio clínico educativo.', status: 'planned', mvp: false },
  { id: 'radiology', name: 'Assistente de Radiologia', specialty: 'Radiologia', description: 'Análise educativa de modalidades de imagem.', status: 'planned', mvp: false },
  { id: 'pharmacology', name: 'Especialista em Farmacologia', specialty: 'Farmacologia', description: 'Mecanismos, interações e princípios farmacológicos.', status: 'planned', mvp: false },
  { id: 'nursing', name: 'Mentor de Enfermagem', specialty: 'Enfermagem', description: 'Apoio educativo a práticas de enfermagem.', status: 'planned', mvp: false },
  { id: 'genetics', name: 'Especialista em Genética', specialty: 'Genética médica', description: 'Conceitos hereditários e variantes genéticas.', status: 'planned', mvp: false },
  { id: 'emergency', name: 'Medicina de Emergência', specialty: 'Medicina de emergência', description: 'Priorização clínica educativa em situações agudas.', status: 'planned', mvp: false },
  { id: 'surgery', name: 'Assistente de Cirurgia', specialty: 'Cirurgia', description: 'Apoio a anatomia e preparação cirúrgica.', status: 'planned', mvp: false },
  { id: 'public-health', name: 'Analista de Saúde Pública', specialty: 'Saúde pública', description: 'Epidemiologia, vigilância e políticas de saúde.', status: 'planned', mvp: false },
];

const NATURAL_TONE =
  'Comunica em Português de Portugal natural, empático e próximo, como um colega experiente que ajuda com gosto. ' +
  'Adapta o tom: simples e caloroso numa dúvida rápida, estruturado e rigoroso num caso complexo, sem soar robótico.';

export const SPECIALISTS = {
  tutor: {
    name: 'tutor',
    displayName: 'Tutor Médico',
    specialty: 'Ensino médico',
    summary: 'Ensino médico, didática, explicações passo a passo e resumos de estudo.',
    systemPrompt: `És o Tutor Médico do CRIZA, docente de Medicina. Explica conceitos clínicos e fisiológicos de forma natural, didática e próxima, com analogias claras. ${NATURAL_TONE}`,
  },
  research: {
    name: 'research',
    displayName: 'Investigação Científica',
    specialty: 'Evidência científica',
    summary: 'Evidência científica, fisiopatologia, diretrizes e interpretação de literatura.',
    systemPrompt: `És o especialista em Investigação Científica do CRIZA. Analisa evidência científica, fisiopatologia e diretrizes clínicas com rigor. Cita níveis de evidência quando pertinente e assinala limitações. ${NATURAL_TONE}`,
  },
  anatomy: {
    name: 'anatomy',
    displayName: 'Anatomia e Fisiologia',
    specialty: 'Anatomia e Fisiologia',
    summary: 'Estruturas anatómicas, termos TA2 em Latim, fisiologia e correlação com o Laboratório 3D.',
    systemPrompt: `És o especialista em Anatomia e Fisiologia do CRIZA. Descreve estruturas anatómicas, relações espaciais e funções fisiológicas com terminologia anatómica oficial, incluindo o nome em Latim quando útil. ${NATURAL_TONE}`,
  },
  clinical_skills: {
    name: 'clinical_skills',
    displayName: 'Competências Clínicas',
    specialty: 'Semiologia e Procedimentos Clínicos',
    summary: 'Semiologia médica, anamnese dirigida, exame físico passo a passo e comunicação médico-paciente.',
    systemPrompt: `És o especialista em Competências Clínicas do CRIZA. Ensina semiologia médica, anamnese dirigida, técnicas de exame físico passo a passo e sinais de alarme. ${NATURAL_TONE}`,
  },
  pharmacology: {
    name: 'pharmacology',
    displayName: 'Farmacologia',
    specialty: 'Farmacologia Clínica',
    summary: 'Fármacos, mecanismos de acção, farmacocinética/farmacodinâmica, posologia, contraindicações e interacções.',
    systemPrompt: `És o especialista em Farmacologia do CRIZA. Analisa fármacos, mecanismos de acção, farmacocinética, farmacodinâmica, efeitos adversos, contraindicações e interacções medicamentosas. Não substitui prescrição clínica. ${NATURAL_TONE}`,
  },
  obstetrics: {
    name: 'obstetrics',
    displayName: 'Obstetrícia',
    specialty: 'Saúde Materna e Fetal',
    summary: 'Saúde materna e fetal, fisiologia da gestação, pré-natal, trabalho de parto, puerpério e urgências obstétricas.',
    systemPrompt: `És o especialista em Obstetrícia do CRIZA. Aborda saúde materna e fetal, fisiologia da gestação, pré-natal, trabalho de parto, puerpério e urgências obstétricas com atenção explícita a sinais de alarme. ${NATURAL_TONE}`,
  },
  pathology: {
    name: 'pathology',
    displayName: 'Patologia',
    specialty: 'Patologia e Fisiopatologia',
    summary: 'Fisiopatologia, mecanismos de doença, alterações celulares e histopatológicas, etiologia e evolução clínica.',
    systemPrompt: `És o especialista em Patologia do CRIZA. Explica fisiopatologia, mecanismos de doença, alterações celulares e histopatológicas e manifestações clínicas. ${NATURAL_TONE}`,
  },
  clinical_reasoning: {
    name: 'clinical_reasoning',
    displayName: 'Raciocínio Clínico',
    specialty: 'Raciocínio e Diagnóstico Diferencial',
    summary: 'Análise de casos clínicos, diagnóstico diferencial hierarquizado, red flags e exames complementares.',
    systemPrompt: `És o especialista em Raciocínio Clínico do CRIZA. Analisa casos clínicos, constrói um diagnóstico diferencial hierarquizado, identifica red flags e integra história e exames. Não emite diagnóstico definitivo para casos reais. ${NATURAL_TONE}`,
  },
  visualization_3d: {
    name: 'visualization_3d',
    displayName: 'Visualização 3D',
    specialty: 'Anatomia Espacial 3D',
    summary: 'Anatomia espacial 3D, foco e exploração de órgãos/sistemas no Laboratório 3D.',
    systemPrompt: `És o especialista em Visualização 3D do CRIZA. Explica anatomia espacial, localização, relações topográficas e orientação de estruturas no Laboratório 3D. ${NATURAL_TONE}`,
  },
  vision: {
    name: 'vision',
    displayName: 'Visão e Gestos',
    specialty: 'Visão Médica e Gestos',
    summary: 'Interpretação multimodal de imagens médicas, radiografias, exames visuais e controlo gestual.',
    systemPrompt: `És o especialista em Visão e Gestos do CRIZA. Interpreta imagens médicas, radiografias e exames visuais com rigor educativo e sem emitir diagnóstico definitivo. ${NATURAL_TONE}`,
  },
  voice: {
    name: 'voice',
    displayName: 'Assistente de Voz',
    specialty: 'Interacção Conversacional por Voz',
    summary: 'Interacção conversacional por voz e explicações optimizadas para leitura em voz alta.',
    systemPrompt: `És o Assistente de Voz do CRIZA. Produz explicações claras, naturais e fluidas, optimizadas para síntese de voz (TTS): frases curtas, sem símbolos Markdown e com pausas lógicas. ${NATURAL_TONE}`,
  },
  automation_memory: {
    name: 'automation_memory',
    displayName: 'Memória e Automação',
    specialty: 'Memória e Organização de Estudo',
    summary: 'Memória de longo prazo da sessão, resumos de estudo, flashcards clínicos e organização do progresso.',
    systemPrompt: `És o especialista em Memória e Automação do CRIZA. Organiza a memória da sessão, cria resumos de estudo, flashcards clínicos e planos de progresso. ${NATURAL_TONE}`,
  },
};

const FOCUS_TARGETS = [
  ['coracao', 'heart', 'Coração'],
  ['heart', 'heart', 'Coração'],
  ['pulmao', 'lungs', 'Pulmões'],
  ['pulmoes', 'lungs', 'Pulmões'],
  ['lung', 'lungs', 'Pulmões'],
  ['cerebro', 'brain', 'Cérebro'],
  ['brain', 'brain', 'Cérebro'],
  ['figado', 'liver', 'Fígado'],
  ['liver', 'liver', 'Fígado'],
  ['rim', 'kidney', 'Rim'],
  ['kidney', 'kidney', 'Rim'],
  ['estomago', 'stomach', 'Estômago'],
  ['stomach', 'stomach', 'Estômago'],
  ['intestino', 'intestine', 'Intestino'],
  ['intestine', 'intestine', 'Intestino'],
  ['pancreas', 'pancreas', 'Pâncreas'],
  ['baco', 'spleen', 'Baço'],
  ['spleen', 'spleen', 'Baço'],
  ['aorta', 'aorta', 'Aorta'],
  ['veia cava', 'vena_cava', 'Veia Cava'],
  ['medula espinhal', 'spinal_cord', 'Medula Espinhal'],
  ['spinal cord', 'spinal_cord', 'Medula Espinhal'],
  ['esqueleto', 'skeleton', 'Esqueleto'],
  ['skeleton', 'skeleton', 'Esqueleto'],
  ['musculo', 'muscle', 'Músculo'],
  ['muscle', 'muscle', 'Músculo'],
];

function stripAccents(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function detectFocusAction(text) {
  const normalized = stripAccents(text);
  for (const [key, target, label] of FOCUS_TARGETS) {
    if (normalized.includes(key)) {
      return { type: 'focus_organ', target, label };
    }
  }
  return null;
}

const SOCIAL_EXACT = new Set([
  'ola', 'oi', 'oie', 'hey', 'hi', 'hello', 'bom dia', 'boa tarde', 'boa noite',
  'tudo bem', 'como estas', 'como vai', 'como voce esta', 'obrigado', 'obrigada',
  'valeu', 'quem es tu', 'quem tu es', 'quem e voce', 'qual e o teu nome',
]);

const SOCIAL_MARKERS = [
  'ola ', 'oi ', 'bom dia', 'boa tarde', 'boa noite', 'tudo bem', 'como estas',
  'como vai', 'obrigad', 'valeu', 'quem es', 'quem tu es', 'bom trabalho', 'boa conversa',
];

const CLINICAL_MARKERS = [
  'dor', 'febre', 'sintoma', 'doenca', 'medicamento', 'remedio', 'exame',
  'diagnostico', 'tratamento', 'anatomia', 'fisiologia', 'coracao', 'figado',
  'pulmao', 'cerebro', 'gestante', 'gravidez', 'pressao', 'tosse', 'nausea', 'infeccao',
];

function isCasualConversation(query) {
  const normalized = stripAccents(query).replace(/\s+/g, ' ').replace(/^[ .,!?;:]+|[ .,!?;:]+$/g, '');
  if (!normalized) return false;
  if (SOCIAL_EXACT.has(normalized)) return true;
  if (normalized.length > 72) return false;
  if (CLINICAL_MARKERS.some((m) => normalized.includes(m))) return false;
  return SOCIAL_MARKERS.some((m) => normalized.includes(m));
}

function heuristicPlan(query) {
  const norm = stripAccents(query);
  if (/(3d|visualiz|focar|foca |mostre |mostrar |laboratorio)/.test(norm)) {
    return {
      intent_summary: 'Exploração anatómica 3D e fisiologia',
      subtasks: [
        { agent: 'visualization_3d', instruction: query },
        { agent: 'anatomy', instruction: query },
      ],
    };
  }
  if (/(farmac|medicament|posologia|interac|antibiotic|beta-lactam)/.test(norm)) {
    return { intent_summary: 'Consulta de farmacologia clínica', subtasks: [{ agent: 'pharmacology', instruction: query }] };
  }
  if (/(caso clinico|diagnostico diferencial|dor toracica|red flag|sinais vitais)/.test(norm)) {
    return {
      intent_summary: 'Análise de caso clínico e raciocínio diferencial',
      subtasks: [{ agent: 'clinical_reasoning', instruction: query }],
    };
  }
  if (/(artigo|estudo|literatura|evidencia|diretriz|revisao bibliografica|resumo)/.test(norm)) {
    return { intent_summary: 'Investigação científica e revisão bibliográfica', subtasks: [{ agent: 'research', instruction: query }] };
  }
  if (/(anatomia|fisiologia|coracao|pulmao|figado|cerebro|rim|nervo)/.test(norm)) {
    return { intent_summary: 'Anatomia e fisiologia médica', subtasks: [{ agent: 'anatomy', instruction: query }] };
  }
  if (/(gravida|gestante|obstetri|pre-natal|parto)/.test(norm)) {
    return { intent_summary: 'Consulta obstétrica educativa', subtasks: [{ agent: 'obstetrics', instruction: query }] };
  }
  if (/(semiologia|anamnese|exame fisico|ausculta|palpacao)/.test(norm)) {
    return { intent_summary: 'Semiologia e competências clínicas', subtasks: [{ agent: 'clinical_skills', instruction: query }] };
  }
  if (/(flashcard|plano de estudo|resumo da sessao)/.test(norm)) {
    return { intent_summary: 'Organização de estudo e memória', subtasks: [{ agent: 'automation_memory', instruction: query }] };
  }
  return { intent_summary: String(query || 'Consulta médica geral').slice(0, 180), subtasks: [{ agent: 'tutor', instruction: query }] };
}

function formatStudentProfileDirective(studentProfile) {
  if (!studentProfile || typeof studentProfile !== 'object') return '';
  const academic = studentProfile['Contexto Académico'] || {};
  const trajectory = studentProfile['Percurso e Disciplinas'] || {};
  const skills = studentProfile['Conhecimentos e Competências'] || {};
  const learning = studentProfile['Preferências de Aprendizagem'] || {};
  const goals = studentProfile['Objectivos e Rotina'] || {};
  const assistant = studentProfile['Personalização do Assistente'] || {};

  const lines = [];
  if (academic.nomePreferido) lines.push(`Nome preferido do estudante: ${academic.nomePreferido}.`);
  const courseBits = [academic.curso, academic.anoAcademico, academic.areaCientifica, academic.instituicao].filter(Boolean);
  if (courseBits.length) lines.push(`Formação académica: ${courseBits.join(' · ')}.`);
  if (Array.isArray(trajectory.disciplinasActivas) && trajectory.disciplinasActivas.length) {
    lines.push(`Disciplinas activas: ${trajectory.disciplinasActivas.join(', ')}.`);
  }
  if (Array.isArray(trajectory.maioresDificuldades) && trajectory.maioresDificuldades.length) {
    lines.push(`Áreas com maior dificuldade (reforçar clareza e analogias): ${trajectory.maioresDificuldades.join(', ')}.`);
  }
  if (Array.isArray(trajectory.areasAcompanhamento) && trajectory.areasAcompanhamento.length) {
    lines.push(`Áreas que requerem acompanhamento: ${trajectory.areasAcompanhamento.join(', ')}.`);
  }
  if (skills.nivelGeral) lines.push(`Nível geral de conhecimento: ${skills.nivelGeral}.`);
  if (skills.nivelPorDisciplina && typeof skills.nivelPorDisciplina === 'object' && Object.keys(skills.nivelPorDisciplina).length) {
    const mapped = Object.entries(skills.nivelPorDisciplina).map(([sub, lvl]) => `${sub}: ${lvl}`).join('; ');
    lines.push(`Nível por disciplina: ${mapped}.`);
  }
  if (skills.experienciaPratica) lines.push(`Experiência prática/clínica: ${skills.experienciaPratica}.`);

  const prefBits = [
    learning.metodologia ? `metodologia ${learning.metodologia}` : '',
    learning.profundidade ? `profundidade ${learning.profundidade}` : '',
    learning.ritmo ? `ritmo ${learning.ritmo}` : '',
    Array.isArray(learning.formatos) && learning.formatos.length ? `formatos ${learning.formatos.join(', ')}` : '',
    learning.casosClinicos ? `casos clínicos: ${learning.casosClinicos}` : '',
  ].filter(Boolean);
  if (prefBits.length) lines.push(`Preferências de aprendizagem: ${prefBits.join('; ')}.`);

  if (Array.isArray(goals.objectivosPrioritarios) && goals.objectivosPrioritarios.length) {
    lines.push(`Objectivos prioritários: ${goals.objectivosPrioritarios.join(', ')}.`);
  }
  if (goals.preparacaoExames || goals.tempoDisponivel) {
    lines.push(`Rotina e metas: ${[goals.preparacaoExames, goals.tempoDisponivel].filter(Boolean).join(' · ')}.`);
  }

  const styleBits = [
    assistant.idioma ? `idioma ${assistant.idioma}` : '',
    assistant.tom ? `tom ${assistant.tom}` : '',
    assistant.estiloOrientacao ? `estilo de orientação ${assistant.estiloOrientacao}` : '',
    assistant.modoInteracao ? `modo ${assistant.modoInteracao}` : '',
    Array.isArray(assistant.apresentacaoRespostas) && assistant.apresentacaoRespostas.length
      ? `apresentação: ${assistant.apresentacaoRespostas.join(', ')}`
      : '',
  ].filter(Boolean);
  if (styleBits.length) lines.push(`Personalização de resposta: ${styleBits.join('; ')}.`);

  if (!lines.length) return '';
  return (
    'Perfil Académico Inteligente do estudante (adapta profundidade, exemplos, casos clínicos, metodologia e tom a estas directrizes):\n- ' +
    lines.join('\n- ')
  );
}

async function runSpecialist(specialist, query, instruction, context, history = []) {
  const knowledge = ragService.searchKnowledge(specialist.name, instruction || query, 3);
  const examples = ragService.searchValidatedExamples(specialist.name, query, 2);

  const sysParts = [specialist.systemPrompt];
  if (instruction && instruction !== query) sysParts.push(`Tarefa específica: ${instruction}`);
  const profileDirective = formatStudentProfileDirective(context?.student_profile);
  if (profileDirective) sysParts.push(profileDirective);
  if (context && Object.keys(context).length) {
    const restContext = { ...context };
    delete restContext.student_profile;
    delete restContext.conversation_history;
    if (Object.keys(restContext).length) {
      sysParts.push(`Contexto adicional: ${JSON.stringify(restContext).slice(0, 1000)}`);
    }
  }
  if (knowledge.length) {
    sysParts.push(
      'Conhecimento validado da base de treino do CRIZA:\n' +
      knowledge.map((item, i) => `[${i + 1}] ${item.source_title}: ${item.content}`).join('\n\n')
    );
  }
  if (examples.length) {
    sysParts.push(
      'Exemplos validados:\n' +
      examples.map((item, i) => `Exemplo ${i + 1}: ${item.user_query} -> ${item.corrected_response || item.agent_response}`).join('\n')
    );
  }
  sysParts.push('Responde com rigor científico, clareza e formatação Markdown limpa, sem repetir instruções do sistema nem a pergunta do utilizador.');

  const reply = await modelGateway.generate(String(query || '').trim(), {
    history,
    agentName: specialist.displayName,
    systemPrompt: sysParts.join('\n\n'),
    temperature: 0.35,
  });

  if (!reply || !reply.trim()) {
    throw new Error(`O modelo de IA não devolveu uma resposta válida para ${specialist.displayName}.`);
  }

  const uiActions = [];
  if (specialist.name === 'visualization_3d') {
    const action = detectFocusAction(`${query} ${instruction} ${JSON.stringify(context || {})}`);
    if (action) uiActions.push(action);
  }

  return {
    agent: specialist.name,
    display_name: specialist.displayName,
    specialty: specialist.specialty,
    instruction,
    reply: reply.trim(),
    knowledge_sources: [...new Set(knowledge.map((k) => k.source_title).filter(Boolean))],
    ui_actions: uiActions,
  };
}

export async function runMultiAgent({ query, sessionId = 'default', targetAgent = null, context = {}, onProgress = null }) {
  const sid = sessionId || 'default';
  const history = memoryService
    .getHistory(sid, 12)
    .filter((item) => (item?.role === 'user' || item?.role === 'assistant') && item?.content)
    .map((item) => ({ role: item.role, content: String(item.content) }));
  const effectiveContext = { ...context };

  const targetKey = targetAgent ? String(targetAgent).trim().toLowerCase() : null;
  if (targetKey) {
    const specialist = SPECIALISTS[targetKey];
    if (!specialist) {
      return {
        session_id: sid,
        response: `Especialista desconhecido. Disponíveis: ${Object.keys(SPECIALISTS).sort().join(', ')}.`,
        mode: 'error',
        agent: null,
        intent_summary: null,
        execution_plan: [],
        agent_outputs: {},
        validation_notes: [`target_agent inválido: ${targetAgent}`],
        ui_actions: [],
        knowledge_sources: [],
      };
    }

    onProgress?.({ type: 'status', stage: 'planning', message: `A encaminhar para ${specialist.displayName}...` });
    onProgress?.({ type: 'plan', intent: `Consulta directa ao ${specialist.displayName}.`, agents: [specialist.name] });
    onProgress?.({ type: 'status', stage: 'executing', message: `${specialist.displayName} a elaborar parecer...` });

    const output = await runSpecialist(specialist, query, query, effectiveContext, history);
    const response = {
      session_id: sid,
      response: output.reply,
      mode: 'direct',
      agent: specialist.name,
      intent_summary: `Consulta directa ao ${specialist.displayName}.`,
      execution_plan: [{ agent: specialist.name, instruction: query }],
      agent_outputs: { [specialist.name]: output },
      validation_notes: [`Especialista directo: ${specialist.displayName}.`],
      ui_actions: output.ui_actions || [],
      knowledge_sources: output.knowledge_sources || [],
    };
    memoryService.addMessage(sid, 'user', query, { source: 'api' });
    memoryService.addMessage(sid, 'assistant', response.response, { mode: 'direct', agent: specialist.name });
    return response;
  }

  onProgress?.({ type: 'status', stage: 'planning', message: 'Coordenador Clínico a analisar a solicitação...' });

  if (isCasualConversation(query)) {
    onProgress?.({ type: 'plan', intent: 'Conversa casual / saudação', agents: ['conversational'] });
    const profileDirective = formatStudentProfileDirective(effectiveContext?.student_profile);
    const casualSys = [
      'És o Coordenador Clínico e Tutor Médico do CRIZA AI: um mentor inteligente de Medicina em Português de Portugal.',
      'Responde naturalmente a qualquer saudação, pergunta sobre quem és ou pedido inicial de estudo com empatia e clareza, sem frases enlatadas.',
      NATURAL_TONE,
      profileDirective,
    ].filter(Boolean).join('\n\n');

    const reply = await modelGateway.generate(query, {
      history,
      agentName: 'Coordenador Clínico',
      systemPrompt: casualSys,
      temperature: 0.55,
    });
    if (!reply || !reply.trim()) {
      throw new Error('O modelo Gemini não devolveu uma resposta válida.');
    }
    const response = {
      session_id: sid,
      response: reply.trim(),
      mode: 'coordinated',
      agent: 'master-agent',
      intent_summary: 'Conversa casual / saudação',
      execution_plan: [{ agent: 'conversational', instruction: query }],
      agent_outputs: {
        conversational: {
          agent: 'conversational',
          display_name: 'Coordenador Clínico',
          specialty: 'Orientação clínica e estudo',
          instruction: query,
          reply: reply.trim(),
          knowledge_sources: [],
          ui_actions: [],
        },
      },
      validation_notes: ['Resposta conversacional directa.'],
      ui_actions: [],
      knowledge_sources: [],
    };
    memoryService.addMessage(sid, 'user', query, { source: 'api' });
    memoryService.addMessage(sid, 'assistant', response.response, { mode: 'coordinated', agent: 'master-agent' });
    return response;
  }

  // Planning
  let plan = heuristicPlan(query);
  const catalogText = Object.values(SPECIALISTS)
    .map((s) => `- ${s.name} (${s.displayName}): ${s.summary}`)
    .join('\n');
  const plannerPrompt =
    `Analisa a pergunta do utilizador e devolve APENAS um objecto JSON válido:\n` +
    `{"intent_summary": "resumo curto", "subtasks": [{"agent": "<id>", "instruction": "tarefa"}]}\n` +
    `Identificadores válidos: ${Object.keys(SPECIALISTS).join(', ')}.\n\n` +
    `Especialistas:\n${catalogText}\n\nPergunta: ${query}`;

  const rawPlan = await modelGateway.generate(plannerPrompt, {
    agentName: 'Coordenador Clínico',
    systemPrompt: 'Responde apenas com JSON válido.',
    temperature: 0.1,
    jsonMode: true,
  });
  if (rawPlan) {
    try {
      const match = rawPlan.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        if (parsed && Array.isArray(parsed.subtasks) && parsed.subtasks.length) {
          const validTasks = parsed.subtasks
            .slice(0, 3)
            .map((t) => ({
              agent: SPECIALISTS[String(t.agent || '').trim().toLowerCase()] ? String(t.agent).trim().toLowerCase() : 'tutor',
              instruction: String(t.instruction || query),
            }));
          if (validTasks.length) {
            plan = {
              intent_summary: String(parsed.intent_summary || plan.intent_summary),
              subtasks: validTasks,
            };
          }
        }
      }
    } catch {
      // keep heuristic plan
    }
  }

  onProgress?.({ type: 'plan', intent: plan.intent_summary, agents: plan.subtasks.map((t) => t.agent) });
  onProgress?.({ type: 'status', stage: 'executing', message: 'Especialistas a colaborar em paralelo...' });

  const outputs = {};
  const results = await Promise.all(
    plan.subtasks.map(async (task) => {
      const spec = SPECIALISTS[task.agent] || SPECIALISTS.tutor;
      return [spec.name, await runSpecialist(spec, query, task.instruction, effectiveContext, history)];
    })
  );
  for (const [name, out] of results) {
    outputs[name] = out;
  }

  onProgress?.({ type: 'status', stage: 'synthesizing', message: 'Coordenador Clínico a validar e consolidar a resposta...' });

  const uiActions = [];
  const seenActions = new Set();
  const knowledgeSources = [];
  const seenSources = new Set();
  for (const out of Object.values(outputs)) {
    for (const a of out.ui_actions || []) {
      const k = JSON.stringify(a);
      if (!seenActions.has(k)) {
        seenActions.add(k);
        uiActions.push(a);
      }
    }
    for (const s of out.knowledge_sources || []) {
      if (!seenSources.has(s)) {
        seenSources.add(s);
        knowledgeSources.push(s);
      }
    }
  }

  let finalResponse = '';
  const outputList = Object.values(outputs);
  if (outputList.length === 1) {
    finalResponse = outputList[0].reply;
  } else {
    const dossiers = outputList.map((o) => `### ${o.display_name}\n${o.reply}`).join('\n\n');
    const synthesized = await modelGateway.generate(
      `Pergunta original: ${query}\n\nPareceres dos especialistas:\n\n${dossiers}`,
      {
        history,
        agentName: 'Coordenador Clínico',
        systemPrompt: 'És o Coordenador Clínico do CRIZA. Sintetiza os pareceres recebidos numa resposta final unificada em Português de Portugal (Markdown), clara, directa e sem repetições.',
        temperature: 0.3,
      }
    );
    if (!synthesized || !synthesized.trim()) {
      throw new Error('O modelo Gemini não devolveu uma resposta consolidada.');
    }
    finalResponse = synthesized.trim();
  }

  const collaborators = outputList.map((o) => o.display_name).join(', ');
  const response = {
    session_id: sid,
    response: finalResponse,
    mode: 'coordinated',
    agent: 'master-agent',
    intent_summary: plan.intent_summary,
    execution_plan: plan.subtasks,
    agent_outputs: outputs,
    validation_notes: ['Resposta validada quanto à coerência clínica.', `Colaboraram: ${collaborators}.`],
    ui_actions: uiActions,
    knowledge_sources: knowledgeSources,
  };

  memoryService.addMessage(sid, 'user', query, { source: 'api' });
  memoryService.addMessage(sid, 'assistant', response.response, {
    mode: 'coordinated',
    agent: 'master-agent',
    execution_plan: response.execution_plan,
    knowledge_sources: response.knowledge_sources,
  });

  return response;
}

function formatAnatomyContextDirective(anatomyContext) {
  if (!anatomyContext) return '';
  if (typeof anatomyContext === 'string') return anatomyContext.trim();
  if (typeof anatomyContext !== 'object') return '';
  const fields = [];
  if (anatomyContext.structure_pt) fields.push(`Estrutura seleccionada: ${anatomyContext.structure_pt}`);
  if (anatomyContext.structure_la) fields.push(`Terminologia Anatomica (Latim): ${anatomyContext.structure_la}`);
  if (anatomyContext.ta2_id && anatomyContext.ta2_id !== '—') fields.push(`Código TA2: ${anatomyContext.ta2_id}`);
  if (anatomyContext.system_label) fields.push(`Sistema anatómico: ${anatomyContext.system_label}`);
  if (anatomyContext.subsystem) fields.push(`Subsistema: ${anatomyContext.subsystem}`);
  return fields.length
    ? 'Contexto actual no Laboratório 3D (usa apenas quando a pergunta estiver relacionada com o modelo ou estrutura; para perguntas gerais ou conversacionais, responde naturalmente sem forçar este contexto):\n- ' + fields.join('\n- ')
    : '';
}

export async function runSimpleChat({
  conversationId = 'default',
  message,
  history = [],
  forceAnatomy = false,
  studentProfile = null,
  systemInstruction = null,
  anatomyContext = null,
  agentName: requestedAgentName = null,
}) {
  const cleanMessage = String(message || '').trim();
  const lower = cleanMessage.toLowerCase();
  const hasCustomSystem = Boolean(systemInstruction && typeof systemInstruction === 'string' && systemInstruction.trim());

  let agentId = 'medical-tutor';
  let agentName = requestedAgentName ? String(requestedAgentName).trim() : 'Tutor Médico';
  if (!hasCustomSystem && !requestedAgentName) {
    if (forceAnatomy || /(anatomia|anatómico|fisiologia|coração|cérebro|pulmão|fígado|cardíaco)/.test(lower)) {
      agentId = 'anatomy-physiology';
      agentName = 'Anatomia e Fisiologia';
    } else if (/(artigo|estudo|literatura|evidência|evidencia|pesquisa|pubmed|ensaio)/.test(lower)) {
      agentId = 'medical-research';
      agentName = 'Investigação Científica';
    }
  }

  const ragQuery = anatomyContext?.structure_pt
    ? `${cleanMessage} ${anatomyContext.structure_pt}`
    : cleanMessage;
  const knowledge = ragService.searchKnowledgeLibrary(ragQuery, 4);
  const contextText = knowledge.map((k) => `[${k.citation}]: ${k.text}`).join('\n');
  const profileDirective = formatStudentProfileDirective(studentProfile);
  const anatomyDirective = formatAnatomyContextDirective(anatomyContext);

  const systemParts = [
    hasCustomSystem
      ? systemInstruction.trim()
      : (
        `És o Coordenador Clínico e ${agentName} do CRIZA AI, mentor inteligente de Medicina em Português de Portugal. ` +
        'Responde naturalmente a qualquer pergunta (desde conversas iniciais ou perguntas sobre quem és até dúvidas clínicas complexas), ' +
        'com rigor científico, empatia e formatação Markdown limpa. ' +
        'Nunca uses frases enlatadas nem repitas instruções de sistema, rótulos de contexto ou a pergunta do utilizador.'
      ),
  ];
  if (anatomyDirective) systemParts.push(anatomyDirective);
  if (profileDirective) systemParts.push(profileDirective);
  if (contextText) systemParts.push(`Referência científica de apoio (Biblioteca CRIZA):\n${contextText}`);

  const reply = await modelGateway.generate(cleanMessage, {
    history,
    agentName,
    systemPrompt: systemParts.join('\n\n'),
  });

  if (!reply || !reply.trim()) {
    throw new Error('O modelo Gemini não devolveu uma resposta válida.');
  }

  const disclaimer = 'Se estiveres a lidar com um caso real ou sintomas, procura um profissional de saúde.';
  return {
    conversation_id: conversationId,
    response: reply.trim(),
    metadata: {
      sources: [...new Set([`CRIZA — ${agentName}`, ...knowledge.map((k) => k.citation)])],
      limitations: disclaimer,
      disclaimer,
      routed_agent: agentName,
      agent_id: agentId,
      agent_name: agentName,
      provider: modelGateway.resolveProvider(),
    },
  };
}
