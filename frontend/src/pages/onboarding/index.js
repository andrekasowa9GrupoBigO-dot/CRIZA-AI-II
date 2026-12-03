import './onboarding.css';
import {
  buildStructuredProfile,
  fetchRemoteOnboarding,
  getCurrentStoredUser,
  getUserAvatarUrl,
  getUserInitials,
  logout,
  saveOnboarding,
  syncOnboarding,
  updateUserProfile,
} from '../../services/api/authService.js';
import { openAvatarEditorModal } from '../../components/avatar-editor/AvatarEditorModal.js';
import { authStore } from '../../stores/auth/authStore.js';
import { voiceStore } from '../../stores/voice/voiceStore.js';

const TOTAL_STEPS = 6;

const STEPS = [
  {
    id: 1,
    short: 'Identidade',
    title: 'Identidade e Contexto Académico',
    description: 'Indique quem é e o seu enquadramento académico para adaptar o vocabulário e os conteúdos ao seu curso.',
  },
  {
    id: 2,
    short: 'Percurso',
    title: 'Percurso e Disciplinas',
    description: 'Identifique as unidades curriculares activas e os temas onde necessita de maior acompanhamento.',
  },
  {
    id: 3,
    short: 'Competências',
    title: 'Conhecimentos e Competências',
    description: 'Avalie o seu domínio geral e por disciplina para calibrar a complexidade das explicações e casos.',
  },
  {
    id: 4,
    short: 'Aprendizagem',
    title: 'Preferências de Aprendizagem',
    description: 'Defina como assimila melhor os conteúdos, o nível de detalhe e o ritmo de estudo pretendido.',
  },
  {
    id: 5,
    short: 'Objectivos',
    title: 'Objectivos e Rotina Académica',
    description: 'Alinhe o CRIZA AI com as suas metas prioritárias, exames próximos e disponibilidade semanal.',
  },
  {
    id: 6,
    short: 'Assistente',
    title: 'Personalização do Assistente',
    description: 'Configure o idioma, o modo de interação, o tom e o estilo de orientação do seu assistente.',
  },
];

const FIELDS = [
  'Ciências da Saúde',
  'Ciências Biológicas',
  'Engenharia Biomédica',
  'Ciências Farmacêuticas',
  'Outra Área',
];

const COURSES = [
  'Medicina',
  'Enfermagem',
  'Farmácia',
  'Medicina Dentária',
  'Fisioterapia',
  'Ciências Biomédicas',
  'Outro',
];

const YEARS = [
  '1.º ano',
  '2.º ano',
  '3.º ano',
  '4.º ano',
  '5.º ano',
  '6.º ano',
  'Internato / Residência',
  'Pós-graduação / Graduado',
];

const STUDY_MODES = ['Presencial', 'Online', 'Híbrido'];

const SUBJECT_SETS = {
  Medicina: ['Anatomia', 'Fisiologia', 'Bioquímica', 'Histologia', 'Farmacologia', 'Patologia', 'Semiologia', 'Clínica Médica', 'Obstetrícia'],
  Enfermagem: ['Anatomia', 'Fisiologia', 'Semiologia', 'Fundamentos de Enfermagem', 'Farmacologia Clínica', 'Saúde Materna', 'Enfermagem Médico-Cirúrgica'],
  Farmácia: ['Farmacologia', 'Farmacognosia', 'Química Farmacêutica', 'Fisiologia', 'Bioquímica', 'Toxicologia', 'Farmácia Clínica'],
  'Medicina Dentária': ['Anatomia Cabeça e Pescoço', 'Histologia Oral', 'Fisiologia', 'Patologia Oral', 'Farmacologia', 'Dentisteria'],
  Fisioterapia: ['Anatomia Funcional', 'Cinesiologia', 'Fisiologia do Exercício', 'Neurologia', 'Reabilitação Musculoesquelética', 'Cardiorrespiratória'],
  'Ciências Biomédicas': ['Biologia Celular', 'Genética', 'Bioquímica', 'Imunologia', 'Microbiologia', 'Fisiologia', 'Metodologia Científica'],
  Outro: ['Anatomia', 'Fisiologia', 'Biologia Celular', 'Bioquímica', 'Farmacologia', 'Metodologia Científica'],
};

const STUDIED_TOPICS_PRESETS = [
  'Sistema Cardiovascular',
  'Sistema Respiratório',
  'Sistema Nervoso',
  'Sistema Musculoesquelético',
  'Metabolismo Celular',
  'Farmacocinética Básica',
];

const SUPPORT_AREA_PRESETS = [
  'Raciocínio clínico',
  'Anatomia topográfica',
  'Fisiopatologia',
  'Interpretação de exames',
  'Farmacoterapia aplicada',
  'Revisão para avaliações',
];

const MASTERED_SKILLS_PRESETS = [
  'Anatomia básica',
  'Fisiologia sistémica',
  'Leitura crítica de artigos',
  'Semiologia inicial',
  'Síntese de resumos',
  'Comunicação clínica',
];

const IMPROVE_SKILLS_PRESETS = [
  'Diagnóstico diferencial',
  'Resolução de casos clínicos',
  'Interpretação laboratorial',
  'Prescrição e posologia',
  'Memorização activa',
  'Redação científica',
];

const LEVELS = [
  { value: 'Básico', detail: 'Fundamentos essenciais e exemplos guiados.' },
  { value: 'Intermédio', detail: 'Consolidação de conceitos e integração clínica.' },
  { value: 'Avançado', detail: 'Detalhe técnico, evidência e casos complexos.' },
];

const PRACTICAL_EXPERIENCES = [
  { value: 'Sem experiência prévia', detail: 'Foco actual em bases teóricas.' },
  { value: 'Laboratório e simulação', detail: 'Aulas práticas e modelos anatómicos.' },
  { value: 'Estágio clínico', detail: 'Contacto supervisionado com doentes.' },
  { value: 'Prática profissional', detail: 'Actuação clínica ou laboratorial activa.' },
];

const METHODOLOGIES = [
  { value: 'Teoria estruturada', detail: 'Conceitos organizados antes da aplicação.' },
  { value: 'Exercícios práticos', detail: 'Aprender resolvendo questões e cenários.' },
  { value: 'Aprendizagem mista', detail: 'Equilíbrio entre base teórica e prática.' },
];

const FORMATS = [
  { value: 'Textos e esquemas', detail: 'Sínteses, tabelas e tópicos.' },
  { value: 'Imagens e diagramas', detail: 'Fluxogramas e ilustrações.' },
  { value: 'Vídeos demonstrativos', detail: 'Explicações visuais passo a passo.' },
  { value: 'Simulações e 3D', detail: 'Modelos anatómicos interactivos.' },
];

const DEPTHS = [
  { value: 'Directa e resumida', detail: 'Objectiva, focada nos pontos-chave.' },
  { value: 'Equilibrada', detail: 'Contexto claro sem extensão excessiva.' },
  { value: 'Aprofundada e técnica', detail: 'Explicação completa com mecanismos.' },
];

const PACES = [
  { value: 'Passo a passo com revisão', detail: 'Progressão gradual com validação.' },
  { value: 'Ritmo regular', detail: 'Cadência contínua ao longo da semana.' },
  { value: 'Intensivo e acelerado', detail: 'Revisão densa e directa ao essencial.' },
];

const CLINICAL_INTERESTS = [
  { value: 'Frequente e prioritário', detail: 'Integrar casos práticos regularmente.' },
  { value: 'Pontual / equilibrado', detail: 'Aplicar em temas seleccionados.' },
  { value: 'Apenas foco teórico', detail: 'Privilegiar conceitos fundamentais.' },
];

const PRIMARY_GOALS = [
  { value: 'Dominar disciplinas nucleares', detail: 'Construir bases sólidas no curso.' },
  { value: 'Melhorar desempenho académico', detail: 'Elevar resultados em avaliações.' },
  { value: 'Consolidar raciocínio clínico', detail: 'Ligar teoria à decisão clínica.' },
  { value: 'Preparação para especialidade', detail: 'Foco em provas de acesso avançadas.' },
  { value: 'Desenvolver autonomia de estudo', detail: 'Organizar métodos e revisões.' },
  { value: 'Apoio em projectos académicos', detail: 'Trabalhos, seminários e relatórios.' },
];

const EXAM_PREPS = [
  'Sem exame próximo',
  'Avaliações contínuas',
  'Exame final de unidade',
  'Exame nacional / Especialidade',
];

const COMPETENCY_FOCUS = [
  'Raciocínio diagnóstico',
  'Semiologia e comunicação',
  'Farmacoterapia aplicada',
  'Análise crítica científica',
];

const SCIENTIFIC_RESEARCH = [
  'Não é prioridade agora',
  'Leitura crítica de artigos',
  'Projectos académicos',
  'Investigação activa',
];

const DAILY_TIME = [
  'Até 30 min/dia',
  '30–60 min/dia',
  '1–2 horas/dia',
  'Mais de 2 horas/dia',
];

const STUDY_SCHEDULES = ['Manhã', 'Tarde', 'Noite', 'Fim de semana'];

const LANGUAGES = ['Português (PT)', 'Português (BR)', 'Inglês', 'Espanhol', 'Francês'];

const INTERACTION_MODES = [
  { value: 'Texto', detail: 'Leitura e escrita estruturada.' },
  { value: 'Voz', detail: 'Explicações faladas e áudio.' },
  { value: 'Ambos', detail: 'Alternar entre texto e voz.' },
];

const COMMUNICATION_TONES = [
  { value: 'Claro e acessível', detail: 'Linguagem simples, fluida e directa.' },
  { value: 'Académico e técnico', detail: 'Terminologia formal e rigor científico.' },
  { value: 'Directo e objectivo', detail: 'Respostas concisas sem rodeios.' },
  { value: 'Empático e motivador', detail: 'Tom próximo que acompanha o progresso.' },
];

const GUIDANCE_STYLES = [
  { value: 'Professor', detail: 'Ensino estruturado e expositivo.' },
  { value: 'Orientador', detail: 'Perguntas guiadas para estimular o raciocínio.' },
  { value: 'Mentor', detail: 'Acompanhamento estratégico de metas e estudo.' },
];

const RESPONSE_PRESENTATIONS = [
  { value: 'Resumos por tópicos', detail: 'Pontos claros e escaneáveis.' },
  { value: 'Passo a passo numerado', detail: 'Sequência lógica ordenada.' },
  { value: 'Exemplos e analogias clínicas', detail: 'Ligação rápida à prática.' },
  { value: 'Perguntas de verificação', detail: 'Breve questão no final para fixação.' },
];

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function uniqueMerge(baseList = [], extraList = []) {
  const seen = new Set();
  const out = [];
  for (const item of [...baseList, ...extraList]) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

function selectOptions(values, selected, placeholder) {
  const opts = [`<option value="">${escapeHtml(placeholder)}</option>`];
  values.forEach((value) => {
    opts.push(`<option value="${escapeHtml(value)}"${selected === value ? ' selected' : ''}>${escapeHtml(value)}</option>`);
  });
  return opts.join('');
}

function optionBlocks(name, items, selected, type = 'radio', colsClass = 'ob-grid-3') {
  const selectedSet = new Set(Array.isArray(selected) ? selected : selected ? [selected] : []);
  return `<div class="${colsClass}">${items.map((item) => {
    const value = typeof item === 'string' ? item : item.value;
    const detail = typeof item === 'string' ? '' : (item.detail || '');
    const checked = selectedSet.has(value);
    return `<label class="ob-option">
      <input type="${type}" name="${escapeHtml(name)}" value="${escapeHtml(value)}"${checked ? ' checked' : ''} />
      <span class="ob-option__box">
        <span class="ob-option__copy">
          <strong>${escapeHtml(value)}</strong>
          ${detail ? `<small>${escapeHtml(detail)}</small>` : ''}
        </span>
        <span class="ob-option__mark" aria-hidden="true">✓</span>
      </span>
    </label>`;
  }).join('')}</div>`;
}

function segmentedControl(name, values, selected) {
  return `<div class="ob-segmented">${values.map((value) => `
    <label>
      <input type="radio" name="${escapeHtml(name)}" value="${escapeHtml(value)}"${selected === value ? ' checked' : ''} />
      <span>${escapeHtml(value)}</span>
    </label>`).join('')}</div>`;
}

function textField(label, name, value, { placeholder = '', required = false, type = 'text' } = {}) {
  return `<label class="ob-field">
    <span class="ob-field__label">${escapeHtml(label)}${required ? '<b>*</b>' : ''}</span>
    <input type="${type}" name="${escapeHtml(name)}" value="${escapeHtml(value || '')}" placeholder="${escapeHtml(placeholder)}"${required ? ' required' : ''} />
  </label>`;
}

export default function renderOnboarding(rootElement) {
  const user = getCurrentStoredUser();
  let onboarding = user.onboarding;
  let avatarUrl = getUserAvatarUrl(user);
  let step = Math.min(TOTAL_STEPS, Math.max(1, Number(onboarding.currentStep) || 1));
  let viewMode = onboarding.reviewMode ? 'review' : 'step'; // 'step' | 'review' | 'success'
  let highestReached = onboarding.completed ? TOTAL_STEPS : step;
  let hasReachedReview = Boolean(onboarding.completed || onboarding.reviewMode);
  let errorMessage = '';
  let saveTimer = null;

  function resolveInitials() {
    const id = onboarding.data?.identity || {};
    const label = id.preferredName || id.fullName || user.name || '';
    return getUserInitials(label, user.email);
  }

  function navigate(path) {
    const router = window.criza?.router;
    if (router && typeof router.navigate === 'function') router.navigate(path);
    else window.location.href = path;
  }

  function courseSubjects(course) {
    return SUBJECT_SETS[course] || SUBJECT_SETS.Outro;
  }

  function scheduleSync() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      syncOnboarding(user.id, onboarding, { email: user.email, name: user.name, avatarUrl });
    }, 450);
  }

  function collectCurrentView() {
    const form = rootElement.querySelector('[data-ob-form]');
    if (!form) return;

    if (viewMode === 'review') {
      onboarding.termsAccepted = Boolean(form.querySelector('[name="termsAccepted"]')?.checked);
      return;
    }

    const data = new FormData(form);
    const val = (name) => String(data.get(name) || '').trim();
    const checked = (name) => [...form.querySelectorAll(`[name="${name}"]:checked`)].map((input) => input.value);

    if (step === 1) {
      onboarding.data.identity = {
        ...onboarding.data.identity,
        fullName: val('fullName'),
        preferredName: val('preferredName'),
        country: val('country'),
        academicLocation: val('academicLocation'),
        field: val('field'),
        course: val('course'),
        customCourse: val('customCourse'),
        institution: val('institution'),
        year: val('year'),
        studyMode: val('studyMode'),
      };
    } else if (step === 2) {
      onboarding.data.trajectory = {
        ...onboarding.data.trajectory,
        currentSubjects: checked('currentSubjects'),
        studiedTopics: checked('studiedTopics'),
        difficultSubjects: checked('difficultSubjects'),
        supportAreas: checked('supportAreas'),
      };
    } else if (step === 3) {
      const subjectLevels = {};
      form.querySelectorAll('[data-subject-level-row]').forEach((row) => {
        const subject = row.dataset.subjectLevelRow;
        const chosen = row.querySelector('input[type="radio"]:checked')?.value;
        if (subject && chosen) subjectLevels[subject] = chosen;
      });
      onboarding.data.skills = {
        ...onboarding.data.skills,
        generalLevel: val('generalLevel'),
        subjectLevels,
        masteredSkills: checked('masteredSkills'),
        skillsToImprove: checked('skillsToImprove'),
        practicalExperience: val('practicalExperience'),
      };
    } else if (step === 4) {
      onboarding.data.learning = {
        ...onboarding.data.learning,
        methodology: val('methodology'),
        formats: checked('formats'),
        explanationDepth: val('explanationDepth'),
        learningPace: val('learningPace'),
        clinicalPracticeInterest: val('clinicalPracticeInterest'),
      };
    } else if (step === 5) {
      onboarding.data.goals = {
        ...onboarding.data.goals,
        primaryGoals: checked('primaryGoals'),
        examPrep: val('examPrep'),
        examTarget: val('examTarget'),
        competencyFocus: checked('competencyFocus'),
        scientificResearch: val('scientificResearch'),
        dailyStudyTime: val('dailyStudyTime'),
        studySchedule: checked('studySchedule'),
      };
    } else if (step === 6) {
      onboarding.data.assistant = {
        ...onboarding.data.assistant,
        language: val('language'),
        interactionMode: val('interactionMode'),
        communicationTone: val('communicationTone'),
        guidanceStyle: val('guidanceStyle'),
        responsePresentation: checked('responsePresentation'),
      };
    }
  }

  function validateCurrentView() {
    if (viewMode === 'review') {
      if (!onboarding.termsAccepted) {
        return 'Confirme a autorização para construir e activar o seu Perfil Académico Inteligente.';
      }
      return '';
    }

    const d = onboarding.data;
    if (step === 1) {
      if (!d.identity.fullName || !d.identity.preferredName) {
        return 'Indique o seu nome completo e o nome pelo qual prefere ser tratado.';
      }
      if (!d.identity.field || !d.identity.course || !d.identity.year) {
        return 'Selecione a área científica, o curso e o ano académico para continuar.';
      }
    } else if (step === 2) {
      if (!(d.trajectory.currentSubjects || []).length) {
        return 'Selecione pelo menos uma disciplina actualmente estudada.';
      }
    } else if (step === 3) {
      if (!d.skills.generalLevel) {
        return 'Selecione o seu nível de conhecimento geral.';
      }
    } else if (step === 4) {
      if (!d.learning.methodology || !(d.learning.formats || []).length || !d.learning.explanationDepth) {
        return 'Selecione a preferência metodológica, pelo menos um formato e o nível de profundidade.';
      }
    } else if (step === 5) {
      if (!(d.goals.primaryGoals || []).length) {
        return 'Selecione pelo menos um objectivo académico prioritário.';
      }
    } else if (step === 6) {
      const a = d.assistant;
      if (!a.language || !a.interactionMode || !a.communicationTone || !a.guidanceStyle) {
        return 'Selecione idioma, modo de interação, tom de comunicação e estilo de orientação.';
      }
    }
    return '';
  }

  function persistDraft({ syncRemote = false } = {}) {
    collectCurrentView();
    onboarding.currentStep = step;
    onboarding.reviewMode = viewMode === 'review';
    saveOnboarding(user.id, onboarding, { syncRemote, emitEvent: false });
  }

  async function finalizeOnboarding() {
    collectCurrentView();
    const err = validateCurrentView();
    if (err) {
      errorMessage = err;
      render();
      return;
    }

    clearTimeout(saveTimer);
    onboarding.currentStep = TOTAL_STEPS;
    onboarding.reviewMode = false;
    onboarding.completed = true;
    onboarding.structuredProfile = buildStructuredProfile(onboarding.data);

    const a = onboarding.data.assistant;
    if (String(a.language || '').includes('BR')) voiceStore.setVoiceLocale('pt-BR');
    else voiceStore.setVoiceLocale('pt-PT');
    voiceStore.setTtsEnabled(['Voz', 'Ambos'].includes(a.interactionMode));

    const displayName = onboarding.data.identity.preferredName || onboarding.data.identity.fullName || user.name;
    const session = authStore.getState();
    if (session.accessToken && displayName) {
      authStore.setSession({
        accessToken: session.accessToken,
        user: { ...(session.user || {}), name: displayName, avatarUrl },
      });
    }

    saveOnboarding(user.id, onboarding, { syncRemote: false, emitEvent: true });
    updateUserProfile({ name: displayName, onboarding, avatarUrl });
    await syncOnboarding(user.id, onboarding, { email: user.email, name: displayName, avatarUrl });

    viewMode = 'success';
    errorMessage = '';
    render();
  }

  function renderStepBody() {
    const d = onboarding.data;

    if (step === 1) {
      const id = d.identity;
      const initials = resolveInitials();
      return `
        <div class="ob-avatar-card">
          <button type="button" class="ob-avatar-preview" data-ob-open-avatar aria-label="${avatarUrl ? 'Alterar fotografia de perfil' : 'Carregar fotografia de perfil'}">
            ${avatarUrl
              ? `<img src="${escapeHtml(avatarUrl)}" alt="Fotografia de perfil" />`
              : `<span class="ob-avatar-initials" data-ob-avatar-initials>${escapeHtml(initials)}</span>`}
            <span class="ob-avatar-overlay" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
            </span>
          </button>
          <div class="ob-avatar-copy">
            <strong>Fotografia de perfil <small>(opcional)</small></strong>
            <p>Carregue uma imagem do dispositivo para identificar o seu perfil no CRIZA AI. Formatos aceites: JPG, PNG ou WebP.</p>
          </div>
          <div class="ob-avatar-actions">
            <button type="button" class="ob-avatar-btn ob-avatar-btn--primary" data-ob-open-avatar>${avatarUrl ? 'Alterar foto' : 'Carregar foto'}</button>
            ${avatarUrl ? '<button type="button" class="ob-avatar-btn ob-avatar-btn--danger" data-ob-remove-avatar>Remover</button>' : ''}
          </div>
        </div>
        <div class="ob-grid-2">
          ${textField('Nome completo', 'fullName', id.fullName, { placeholder: 'O seu nome completo', required: true })}
          ${textField('Nome preferido', 'preferredName', id.preferredName, { placeholder: 'Como o CRIZA AI o deve tratar', required: true })}
        </div>
        <div class="ob-grid-2">
          ${textField('País', 'country', id.country, { placeholder: 'Ex.: Angola, Portugal, Brasil' })}
          ${textField('Localização académica', 'academicLocation', id.academicLocation, { placeholder: 'Cidade ou província de estudo' })}
        </div>
        <div class="ob-grid-3">
          <label class="ob-field">
            <span class="ob-field__label">Área científica<b>*</b></span>
            <select name="field" required>${selectOptions(FIELDS, id.field, 'Selecionar área')}</select>
          </label>
          <label class="ob-field">
            <span class="ob-field__label">Curso<b>*</b></span>
            <select name="course" required>${selectOptions(COURSES, id.course, 'Selecionar curso')}</select>
          </label>
          ${textField('Instituição de ensino', 'institution', id.institution, { placeholder: 'Universidade ou faculdade' })}
        </div>
        ${id.course === 'Outro' ? `<div class="ob-grid-2">${textField('Especifique o curso', 'customCourse', id.customCourse, { placeholder: 'Nome do curso' })}</div>` : ''}
        <div class="ob-grid-2">
          <label class="ob-field">
            <span class="ob-field__label">Ano académico<b>*</b></span>
            <select name="year" required>${selectOptions(YEARS, id.year, 'Selecionar ano')}</select>
          </label>
          <div class="ob-field">
            <span class="ob-field__label">Regime de estudo</span>
            ${segmentedControl('studyMode', STUDY_MODES, id.studyMode)}
          </div>
        </div>
      `;
    }

    if (step === 2) {
      const tr = d.trajectory;
      const presets = courseSubjects(d.identity.course);
      const activeList = uniqueMerge(presets, tr.currentSubjects);
      const studiedList = uniqueMerge(STUDIED_TOPICS_PRESETS, tr.studiedTopics);
      const difficultList = uniqueMerge([...(tr.currentSubjects || []), ...presets], tr.difficultSubjects);
      const supportList = uniqueMerge(SUPPORT_AREA_PRESETS, tr.supportAreas);

      return `
        <div class="ob-section">
          <div class="ob-section__head">
            <span class="ob-section__label">Disciplinas actualmente estudadas<b>*</b></span>
            <span class="ob-section__hint">Selecione uma ou mais disciplinas do seu semestre.</span>
          </div>
          ${optionBlocks('currentSubjects', activeList, tr.currentSubjects, 'checkbox', 'ob-grid-3')}
          <div class="ob-custom-row">
            <button type="button" class="ob-add-btn" data-add-item="currentSubjects">+ Adicionar disciplina</button>
          </div>
        </div>

        <div class="ob-section">
          <div class="ob-section__head">
            <span class="ob-section__label">Disciplinas com maiores dificuldades</span>
            <span class="ob-section__hint">Opcional — orienta o reforço nos exemplos e explicações.</span>
          </div>
          ${optionBlocks('difficultSubjects', difficultList, tr.difficultSubjects, 'checkbox', 'ob-grid-3')}
          <div class="ob-custom-row">
            <button type="button" class="ob-add-btn" data-add-item="difficultSubjects">+ Adicionar disciplina</button>
          </div>
        </div>

        <div class="ob-grid-2">
          <div class="ob-section">
            <div class="ob-section__head">
              <span class="ob-section__label">Conteúdos já estudados</span>
            </div>
            ${optionBlocks('studiedTopics', studiedList, tr.studiedTopics, 'checkbox', 'ob-grid-2')}
            <div class="ob-custom-row">
              <button type="button" class="ob-add-btn" data-add-item="studiedTopics">+ Adicionar conteúdo</button>
            </div>
          </div>

          <div class="ob-section">
            <div class="ob-section__head">
              <span class="ob-section__label">Áreas que necessitam de acompanhamento</span>
            </div>
            ${optionBlocks('supportAreas', supportList, tr.supportAreas, 'checkbox', 'ob-grid-2')}
            <div class="ob-custom-row">
              <button type="button" class="ob-add-btn" data-add-item="supportAreas">+ Adicionar área</button>
            </div>
          </div>
        </div>
      `;
    }

    if (step === 3) {
      const sk = d.skills;
      const subjectPool = uniqueMerge(d.trajectory.currentSubjects || [], d.trajectory.difficultSubjects || []);
      const masteredList = uniqueMerge(MASTERED_SKILLS_PRESETS, sk.masteredSkills);
      const improveList = uniqueMerge(IMPROVE_SKILLS_PRESETS, sk.skillsToImprove);

      return `
        <div class="ob-section">
          <div class="ob-section__head">
            <span class="ob-section__label">Nível de conhecimento geral<b>*</b></span>
            <span class="ob-section__hint">Define o ponto de partida das explicações.</span>
          </div>
          ${optionBlocks('generalLevel', LEVELS, sk.generalLevel, 'radio', 'ob-grid-3')}
        </div>

        ${subjectPool.length ? `
          <div class="ob-section">
            <div class="ob-section__head">
              <span class="ob-section__label">Nível por disciplina seleccionada</span>
              <span class="ob-section__hint">Opcional — ajuste apenas onde quiser maior precisão.</span>
            </div>
            <div class="ob-matrix">
              ${subjectPool.map((subject, idx) => {
                const currentLvl = sk.subjectLevels?.[subject] || '';
                return `<div class="ob-matrix__row" data-subject-level-row="${escapeHtml(subject)}">
                  <span class="ob-matrix__subject" title="${escapeHtml(subject)}">${escapeHtml(subject)}</span>
                  <div class="ob-matrix__levels">
                    ${['Básico', 'Intermédio', 'Avançado'].map((lvl) => `
                      <label>
                        <input type="radio" name="subjectLevel_${idx}" value="${lvl}"${currentLvl === lvl ? ' checked' : ''} />
                        <span>${lvl}</span>
                      </label>
                    `).join('')}
                  </div>
                </div>`;
              }).join('')}
            </div>
          </div>
        ` : ''}

        <div class="ob-grid-2">
          <div class="ob-section">
            <div class="ob-section__head">
              <span class="ob-section__label">Competências que já domina</span>
            </div>
            ${optionBlocks('masteredSkills', masteredList, sk.masteredSkills, 'checkbox', 'ob-grid-2')}
            <div class="ob-custom-row">
              <button type="button" class="ob-add-btn" data-add-item="masteredSkills">+ Adicionar competência</button>
            </div>
          </div>

          <div class="ob-section">
            <div class="ob-section__head">
              <span class="ob-section__label">Áreas que pretende melhorar</span>
            </div>
            ${optionBlocks('skillsToImprove', improveList, sk.skillsToImprove, 'checkbox', 'ob-grid-2')}
            <div class="ob-custom-row">
              <button type="button" class="ob-add-btn" data-add-item="skillsToImprove">+ Adicionar área</button>
            </div>
          </div>
        </div>

        <div class="ob-section">
          <div class="ob-section__head">
            <span class="ob-section__label">Experiência prática, clínica ou laboratorial</span>
          </div>
          ${optionBlocks('practicalExperience', PRACTICAL_EXPERIENCES, sk.practicalExperience, 'radio', 'ob-grid-4')}
        </div>
      `;
    }

    if (step === 4) {
      const lr = d.learning;
      return `
        <div class="ob-section">
          <div class="ob-section__head">
            <span class="ob-section__label">Preferência metodológica<b>*</b></span>
          </div>
          ${optionBlocks('methodology', METHODOLOGIES, lr.methodology, 'radio', 'ob-grid-3')}
        </div>

        <div class="ob-section">
          <div class="ob-section__head">
            <span class="ob-section__label">Formatos preferidos<b>*</b></span>
            <span class="ob-section__hint">Selecione um ou mais formatos de apoio.</span>
          </div>
          ${optionBlocks('formats', FORMATS, lr.formats, 'checkbox', 'ob-grid-4')}
        </div>

        <div class="ob-grid-2">
          <div class="ob-section">
            <div class="ob-section__head">
              <span class="ob-section__label">Nível de profundidade das explicações<b>*</b></span>
            </div>
            ${optionBlocks('explanationDepth', DEPTHS, lr.explanationDepth, 'radio', 'ob-grid-1')}
          </div>

          <div class="ob-section">
            <div class="ob-section__head">
              <span class="ob-section__label">Ritmo de aprendizagem</span>
            </div>
            ${optionBlocks('learningPace', PACES, lr.learningPace, 'radio', 'ob-grid-1')}
          </div>
        </div>

        <div class="ob-section">
          <div class="ob-section__head">
            <span class="ob-section__label">Interesse em casos clínicos e exercícios de aplicação</span>
          </div>
          ${optionBlocks('clinicalPracticeInterest', CLINICAL_INTERESTS, lr.clinicalPracticeInterest, 'radio', 'ob-grid-3')}
        </div>
      `;
    }

    if (step === 5) {
      const gl = d.goals;
      return `
        <div class="ob-section">
          <div class="ob-section__head">
            <span class="ob-section__label">Objectivos académicos prioritários<b>*</b></span>
            <span class="ob-section__hint">Selecione os focos principais do seu estudo.</span>
          </div>
          ${optionBlocks('primaryGoals', PRIMARY_GOALS, gl.primaryGoals, 'checkbox', 'ob-grid-3')}
        </div>

        <div class="ob-grid-2">
          <div class="ob-section">
            <div class="ob-section__head">
              <span class="ob-section__label">Preparação para exames</span>
            </div>
            ${optionBlocks('examPrep', EXAM_PREPS, gl.examPrep, 'radio', 'ob-grid-2')}
            ${textField('Exame ou prova específica (opcional)', 'examTarget', gl.examTarget, { placeholder: 'Ex.: Anatomia I, exame de acesso...' })}
          </div>

          <div class="ob-section">
            <div class="ob-section__head">
              <span class="ob-section__label">Desenvolvimento de competências</span>
            </div>
            ${optionBlocks('competencyFocus', COMPETENCY_FOCUS, gl.competencyFocus, 'checkbox', 'ob-grid-2')}
          </div>
        </div>

        <div class="ob-grid-3">
          <div class="ob-section">
            <div class="ob-section__head">
              <span class="ob-section__label">Investigação científica</span>
            </div>
            ${optionBlocks('scientificResearch', SCIENTIFIC_RESEARCH, gl.scientificResearch, 'radio', 'ob-grid-1')}
          </div>

          <div class="ob-section">
            <div class="ob-section__head">
              <span class="ob-section__label">Tempo disponível para estudar</span>
            </div>
            ${optionBlocks('dailyStudyTime', DAILY_TIME, gl.dailyStudyTime, 'radio', 'ob-grid-1')}
          </div>

          <div class="ob-section">
            <div class="ob-section__head">
              <span class="ob-section__label">Horários habituais de estudo</span>
            </div>
            ${optionBlocks('studySchedule', STUDY_SCHEDULES, gl.studySchedule, 'checkbox', 'ob-grid-1')}
          </div>
        </div>
      `;
    }

    const as = d.assistant;
    return `
      <div class="ob-grid-2">
        <div class="ob-section">
          <div class="ob-section__head">
            <span class="ob-section__label">Idioma preferencial<b>*</b></span>
          </div>
          ${optionBlocks('language', LANGUAGES, as.language, 'radio', 'ob-grid-2')}
        </div>

        <div class="ob-section">
          <div class="ob-section__head">
            <span class="ob-section__label">Modo de interação<b>*</b></span>
          </div>
          ${optionBlocks('interactionMode', INTERACTION_MODES, as.interactionMode, 'radio', 'ob-grid-3')}
        </div>
      </div>

      <div class="ob-grid-2">
        <div class="ob-section">
          <div class="ob-section__head">
            <span class="ob-section__label">Tom de comunicação<b>*</b></span>
          </div>
          ${optionBlocks('communicationTone', COMMUNICATION_TONES, as.communicationTone, 'radio', 'ob-grid-2')}
        </div>

        <div class="ob-section">
          <div class="ob-section__head">
            <span class="ob-section__label">Estilo de orientação<b>*</b></span>
          </div>
          ${optionBlocks('guidanceStyle', GUIDANCE_STYLES, as.guidanceStyle, 'radio', 'ob-grid-1')}
        </div>
      </div>

      <div class="ob-section">
        <div class="ob-section__head">
          <span class="ob-section__label">Preferências de apresentação das respostas</span>
          <span class="ob-section__hint">Opcional — define a estrutura visual das explicações.</span>
        </div>
        ${optionBlocks('responsePresentation', RESPONSE_PRESENTATIONS, as.responsePresentation, 'checkbox', 'ob-grid-4')}
      </div>
    `;
  }

  function renderReviewBody() {
    const d = onboarding.data;
    const fmt = (val) => {
      if (Array.isArray(val)) return val.length ? escapeHtml(val.join(', ')) : 'Opcional (não definido)';
      if (val && typeof val === 'object') {
        const entries = Object.entries(val);
        return entries.length ? escapeHtml(entries.map(([k, v]) => `${k}: ${v}`).join(' · ')) : 'Conforme nível geral';
      }
      return val ? escapeHtml(val) : 'Opcional (não definido)';
    };

    const courseDisplay = d.identity.course === 'Outro' && d.identity.customCourse
      ? d.identity.customCourse
      : d.identity.course;

    const categories = [
      {
        title: '1. Identidade e Contexto Académico',
        stepId: 1,
        rows: [
          ['Fotografia de perfil', avatarUrl ? 'Carregada' : 'Opcional (não definida)'],
          ['Nome', [d.identity.fullName, d.identity.preferredName ? `(${d.identity.preferredName})` : ''].filter(Boolean).join(' ')],
          ['Localização', [d.identity.academicLocation, d.identity.country].filter(Boolean).join(', ')],
          ['Curso e ano', [courseDisplay, d.identity.year].filter(Boolean).join(' · ')],
          ['Instituição / Regime', [d.identity.institution, d.identity.studyMode].filter(Boolean).join(' · ')],
        ],
      },
      {
        title: '2. Percurso e Disciplinas',
        stepId: 2,
        rows: [
          ['Disciplinas activas', d.trajectory.currentSubjects],
          ['Maiores dificuldades', d.trajectory.difficultSubjects],
          ['Conteúdos estudados', d.trajectory.studiedTopics],
          ['Acompanhamento', d.trajectory.supportAreas],
        ],
      },
      {
        title: '3. Conhecimentos e Competências',
        stepId: 3,
        rows: [
          ['Nível geral', d.skills.generalLevel],
          ['Por disciplina', d.skills.subjectLevels],
          ['Domina / Melhorar', [
            ...(d.skills.masteredSkills || []),
            ...((d.skills.skillsToImprove || []).map((x) => `Reforçar: ${x}`)),
          ]],
          ['Experiência prática', d.skills.practicalExperience],
        ],
      },
      {
        title: '4. Preferências de Aprendizagem',
        stepId: 4,
        rows: [
          ['Metodologia', d.learning.methodology],
          ['Formatos', d.learning.formats],
          ['Profundidade / Ritmo', [d.learning.explanationDepth, d.learning.learningPace].filter(Boolean).join(' · ')],
          ['Casos clínicos', d.learning.clinicalPracticeInterest],
        ],
      },
      {
        title: '5. Objectivos e Rotina Académica',
        stepId: 5,
        rows: [
          ['Objectivos prioritários', d.goals.primaryGoals],
          ['Exames', [d.goals.examPrep, d.goals.examTarget].filter(Boolean).join(' — ')],
          ['Investigação', d.goals.scientificResearch],
          ['Tempo / Horários', [d.goals.dailyStudyTime, ...(d.goals.studySchedule || [])].filter(Boolean).join(' · ')],
        ],
      },
      {
        title: '6. Personalização do Assistente',
        stepId: 6,
        rows: [
          ['Idioma / Modo', [d.assistant.language, d.assistant.interactionMode].filter(Boolean).join(' · ')],
          ['Tom', d.assistant.communicationTone],
          ['Estilo de orientação', d.assistant.guidanceStyle],
          ['Apresentação', d.assistant.responsePresentation],
        ],
      },
    ];

    return `
      <div class="ob-review-grid">
        ${categories.map((cat) => `
          <section class="ob-review-section">
            <header class="ob-review-section__head">
              <h2>${escapeHtml(cat.title)}</h2>
              <button type="button" class="ob-review-edit" data-jump-step="${cat.stepId}">Editar</button>
            </header>
            <dl class="ob-review-list">
              ${cat.rows.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${fmt(value)}</dd></div>`).join('')}
            </dl>
          </section>
        `).join('')}
      </div>
      <label class="ob-consent">
        <input type="checkbox" name="termsAccepted"${onboarding.termsAccepted ? ' checked' : ''} />
        <span>Confirmo os dados do meu perfil académico e autorizo o CRIZA AI a utilizar estas preferências para personalizar explicações, exercícios e recomendações.</span>
      </label>
    `;
  }

  function render() {
    if (viewMode === 'success') {
      const id = onboarding.data.identity;
      const lr = onboarding.data.learning;
      const as = onboarding.data.assistant;
      const preferred = id.preferredName || id.fullName || 'Estudante';
      const course = id.course === 'Outro' && id.customCourse ? id.customCourse : id.course;

      rootElement.innerHTML = `
        <div class="page ob-page ob-page--success">
          <div class="ob-success">
            <div class="ob-success__top">
              ${avatarUrl
                ? `<div class="ob-success__avatar"><img src="${escapeHtml(avatarUrl)}" alt="Fotografia de ${escapeHtml(preferred)}" /></div>`
                : ''}
              <div class="ob-success__badge" aria-hidden="true">✓</div>
            </div>
            <div>
              <h1>Perfil académico configurado</h1>
              <p>${escapeHtml(preferred)}, o CRIZA AI calibrou o seu perfil inteligente e adaptou os agentes ao seu percurso.</p>
            </div>
            <div class="ob-success__facts">
              <div>
                <small>Formação</small>
                <strong>${escapeHtml([course, id.year].filter(Boolean).join(' · ') || 'Personalizado')}</strong>
              </div>
              <div>
                <small>Profundidade e estilo</small>
                <strong>${escapeHtml([lr.explanationDepth, lr.methodology].filter(Boolean).join(' · ') || 'Adaptativo')}</strong>
              </div>
              <div>
                <small>Assistente</small>
                <strong>${escapeHtml([as.guidanceStyle, as.communicationTone].filter(Boolean).join(' · ') || 'Personalizado')}</strong>
              </div>
              <div>
                <small>Interacção</small>
                <strong>${escapeHtml([as.interactionMode, as.language].filter(Boolean).join(' · ') || 'Texto')}</strong>
              </div>
            </div>
            <div class="ob-success__actions">
              <button type="button" class="ob-btn-next" data-ob-enter>Aceder à plataforma →</button>
              <button type="button" class="ob-btn-back" data-ob-reopen-review>Rever respostas</button>
            </div>
          </div>
        </div>
      `;

      rootElement.querySelector('[data-ob-enter]')?.addEventListener('click', () => navigate('/'));
      rootElement.querySelector('[data-ob-reopen-review]')?.addEventListener('click', () => {
        viewMode = 'review';
        render();
      });
      return;
    }

    const activeMeta = viewMode === 'review'
      ? {
          title: 'Revisão do Perfil Académico',
          description: 'Verifique o resumo organizado por categorias. Pode editar qualquer etapa antes de concluir.',
        }
      : STEPS[step - 1];

    const progressCounter = viewMode === 'review'
      ? 'Revisão final'
      : `Etapa ${step} de ${TOTAL_STEPS}`;

    const segments = STEPS.map((item) => {
      const isActive = viewMode === 'step' && item.id === step;
      const isDone = viewMode === 'review' || item.id < step || item.id <= highestReached && item.id !== step;
      const canJump = viewMode === 'review' || item.id <= highestReached || onboarding.completed;
      return `<button type="button" class="ob-step-segment${isActive ? ' is-active' : ''}${isDone ? ' is-done' : ''}" data-step-nav="${item.id}"${canJump ? '' : ' disabled'} title="${escapeHtml(item.short)}">
        <span class="ob-step-segment__bar"></span>
        <span class="ob-step-segment__label">${item.id}. ${escapeHtml(item.short)}</span>
      </button>`;
    }).join('');

    const exitLabel = onboarding.completed ? 'Voltar à plataforma' : 'Guardar e sair';

    rootElement.innerHTML = `
      <div class="page ob-page">
        <header class="ob-header">
          <div class="ob-header__inner">
            <a class="ob-brand" href="/" data-ob-brand>
              <img src="/criza-logo.png" alt="Logótipo CRIZA AI" />
              <strong>CRIZA <span>AI</span></strong>
            </a>

            <div class="ob-progress-wrap" aria-label="Progresso do onboarding">
              <div class="ob-progress-meta">
                <strong>${escapeHtml(progressCounter)}</strong>
                <span>${viewMode === 'review' ? 'Pronto para activar' : escapeHtml(activeMeta.short)}</span>
              </div>
              <div class="ob-progress-track">${segments}</div>
            </div>

            <button type="button" class="ob-header__action" data-ob-exit>${exitLabel}</button>
          </div>
        </header>

        <main class="ob-main">
          <div class="ob-shell">
            <div class="ob-step-head">
              <h1>${escapeHtml(activeMeta.title)}</h1>
              <p>${escapeHtml(activeMeta.description)}</p>
            </div>

            <form class="ob-form" data-ob-form novalidate>
              ${viewMode === 'review' ? renderReviewBody() : renderStepBody()}

              ${errorMessage ? `<div class="ob-error" role="alert">${escapeHtml(errorMessage)}</div>` : ''}

              <footer class="ob-actions">
                <span class="ob-actions__status" data-ob-save-status>Progresso guardado automaticamente</span>
                <div class="ob-actions__btns">
                  <button type="button" class="ob-btn-back" data-ob-back${viewMode === 'step' && step === 1 ? ' disabled' : ''}>← Anterior</button>
                  ${hasReachedReview && viewMode === 'step' ? '<button type="button" class="ob-btn-back" data-ob-to-review>Ir para revisão</button>' : ''}
                  <button type="button" class="ob-btn-next" data-ob-next>${viewMode === 'review' ? 'Concluir perfil ✓' : step === TOTAL_STEPS ? 'Rever e concluir →' : 'Continuar →'}</button>
                </div>
              </footer>
            </form>
          </div>
        </main>
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    rootElement.querySelector('[data-ob-brand]')?.addEventListener('click', (event) => {
      event.preventDefault();
      persistDraft({ syncRemote: true });
      if (onboarding.completed) navigate('/');
    });

    rootElement.querySelector('[data-ob-exit]')?.addEventListener('click', async () => {
      persistDraft({ syncRemote: true });
      if (onboarding.completed) {
        navigate('/');
      } else {
        await logout();
        authStore.clearSession();
        navigate('/auth');
      }
    });

    rootElement.querySelectorAll('[data-step-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = Number(btn.dataset.stepNav);
        if (!Number.isFinite(target) || target < 1 || target > TOTAL_STEPS) return;
        persistDraft({ syncRemote: true });
        step = target;
        viewMode = 'step';
        errorMessage = '';
        render();
      });
    });

    rootElement.querySelectorAll('[data-jump-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = Number(btn.dataset.jumpStep);
        if (!Number.isFinite(target) || target < 1 || target > TOTAL_STEPS) return;
        persistDraft({ syncRemote: true });
        step = target;
        viewMode = 'step';
        errorMessage = '';
        render();
      });
    });

    rootElement.querySelector('[data-ob-to-review]')?.addEventListener('click', () => {
      collectCurrentView();
      const err = validateCurrentView();
      if (err) {
        errorMessage = err;
        render();
        return;
      }
      persistDraft({ syncRemote: true });
      viewMode = 'review';
      errorMessage = '';
      render();
    });

    rootElement.querySelector('[data-ob-back]')?.addEventListener('click', () => {
      persistDraft({ syncRemote: true });
      if (viewMode === 'review') {
        viewMode = 'step';
        step = TOTAL_STEPS;
      } else if (step > 1) {
        step -= 1;
      }
      errorMessage = '';
      render();
    });

    rootElement.querySelector('[data-ob-next]')?.addEventListener('click', () => {
      if (viewMode === 'review') {
        finalizeOnboarding();
        return;
      }
      collectCurrentView();
      const err = validateCurrentView();
      if (err) {
        errorMessage = err;
        render();
        return;
      }

      errorMessage = '';
      if (step < TOTAL_STEPS) {
        step += 1;
        highestReached = Math.max(highestReached, step);
        persistDraft({ syncRemote: true });
        render();
      } else {
        hasReachedReview = true;
        viewMode = 'review';
        persistDraft({ syncRemote: true });
        render();
      }
    });

    const form = rootElement.querySelector('[data-ob-form]');
    form?.addEventListener('change', (event) => {
      const target = event.target;
      persistDraft({ syncRemote: false });
      scheduleSync();

      if (step === 1 && target?.name === 'course') {
        render();
      }
    });

    form?.addEventListener('input', (event) => {
      if (event.target?.tagName === 'INPUT' && ['text', 'search'].includes(event.target.type)) {
        persistDraft({ syncRemote: false });
        scheduleSync();
        if (step === 1 && !avatarUrl) {
          const initialsEl = rootElement.querySelector('[data-ob-avatar-initials]');
          if (initialsEl) initialsEl.textContent = resolveInitials();
        }
      }
    });

    rootElement.querySelectorAll('[data-ob-open-avatar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        collectCurrentView();
        openAvatarEditorModal({
          currentAvatarUrl: avatarUrl,
          initials: resolveInitials(),
          onSave: (dataUrl) => {
            avatarUrl = dataUrl || '';
            updateUserProfile({ avatarUrl });
            syncOnboarding(user.id, onboarding, { email: user.email, name: user.name, avatarUrl });
            render();
          },
        });
      });
    });

    rootElement.querySelector('[data-ob-remove-avatar]')?.addEventListener('click', () => {
      collectCurrentView();
      avatarUrl = '';
      updateUserProfile({ avatarUrl: '' });
      syncOnboarding(user.id, onboarding, { email: user.email, name: user.name, avatarUrl: '' });
      render();
    });

    rootElement.querySelectorAll('[data-add-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fieldName = btn.dataset.addItem;
        const container = btn.parentElement;
        if (!container || container.querySelector('.ob-inline-add')) return;

        const inline = document.createElement('div');
        inline.className = 'ob-inline-add';
        inline.innerHTML = `<input type="text" maxlength="60" placeholder="Escreva e prima Enter..." aria-label="Novo item" /><button type="button">Adicionar</button>`;
        btn.hidden = true;
        container.append(inline);

        const input = inline.querySelector('input');
        input.focus();

        const commit = () => {
          const clean = input.value.trim();
          if (!clean) {
            inline.remove();
            btn.hidden = false;
            return;
          }
          collectCurrentView();
          const section = step === 2 ? onboarding.data.trajectory : onboarding.data.skills;
          section[fieldName] = uniqueMerge(section[fieldName] || [], [clean]);
          persistDraft({ syncRemote: true });
          render();
        };

        inline.querySelector('button').addEventListener('click', commit);
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            inline.remove();
            btn.hidden = false;
          }
        });
      });
    });
  }

  render();

  if (!onboarding.completed && user.id && user.id !== 'demo') {
    fetchRemoteOnboarding(user.id).then((remote) => {
      if (!remote) return;
      const localEmpty = !(onboarding.data.identity?.fullName) && step === 1;
      if (localEmpty && (remote.data?.identity?.fullName || remote.completed)) {
        onboarding = remote;
        step = Math.min(TOTAL_STEPS, Math.max(1, Number(onboarding.currentStep) || 1));
        highestReached = onboarding.completed ? TOTAL_STEPS : step;
        hasReachedReview = Boolean(onboarding.completed || onboarding.reviewMode);
        viewMode = onboarding.reviewMode ? 'review' : 'step';
        saveOnboarding(user.id, onboarding, { syncRemote: false, emitEvent: false });
        render();
      }
    });
  }
}
