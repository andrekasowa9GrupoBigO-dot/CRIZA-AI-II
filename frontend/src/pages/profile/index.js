import './profile.css';
import { authStore } from '../../stores/auth/authStore.js';
import {
  buildStructuredProfile,
  getCurrentStoredUser,
  getDisplayName,
  getSavedUsers,
  getUserAvatarUrl,
  getUserInitials,
  loginAccount,
  logout,
  registerAccount,
  switchToSavedAccount,
  syncOnboarding,
  updateUserProfile,
} from '../../services/api/authService.js';
import {
  AGENT_OPTIONS,
  MASTER_AGENT_LABEL,
  clearSelectedAgent,
  getSelectedAgent,
  setSelectedAgent,
} from '../../stores/agent/agentSelectionStore.js';
import { voiceStore } from '../../stores/voice/voiceStore.js';
import { openAvatarEditorModal } from '../../components/avatar-editor/AvatarEditorModal.js';

const FIELDS = ['Ciências da Saúde', 'Ciências Biológicas', 'Engenharia Biomédica', 'Ciências Farmacêuticas', 'Outra Área'];
const COURSES = ['Medicina', 'Enfermagem', 'Farmácia', 'Medicina Dentária', 'Fisioterapia', 'Ciências Biomédicas', 'Outro'];
const YEARS = ['1.º ano', '2.º ano', '3.º ano', '4.º ano', '5.º ano', '6.º ano', 'Internato / Residência', 'Pós-graduação / Graduado'];
const STUDY_MODES = ['Presencial', 'Online', 'Híbrido'];

const SUBJECT_PRESETS = {
  Medicina: ['Anatomia', 'Fisiologia', 'Bioquímica', 'Histologia', 'Farmacologia', 'Patologia', 'Semiologia', 'Clínica Médica', 'Obstetrícia'],
  Enfermagem: ['Anatomia', 'Fisiologia', 'Semiologia', 'Fundamentos de Enfermagem', 'Farmacologia Clínica', 'Saúde Materna', 'Enfermagem Médico-Cirúrgica'],
  Farmácia: ['Farmacologia', 'Farmacognosia', 'Química Farmacêutica', 'Fisiologia', 'Bioquímica', 'Toxicologia', 'Farmácia Clínica'],
  'Medicina Dentária': ['Anatomia Cabeça e Pescoço', 'Histologia Oral', 'Fisiologia', 'Patologia Oral', 'Farmacologia', 'Dentisteria'],
  Fisioterapia: ['Anatomia Funcional', 'Cinesiologia', 'Fisiologia do Exercício', 'Neurologia', 'Reabilitação Musculoesquelética', 'Cardiorrespiratória'],
  'Ciências Biomédicas': ['Biologia Celular', 'Genética', 'Bioquímica', 'Imunologia', 'Microbiologia', 'Fisiologia', 'Metodologia Científica'],
  Outro: ['Anatomia', 'Fisiologia', 'Biologia Celular', 'Bioquímica', 'Farmacologia', 'Metodologia Científica'],
};

const STUDIED_TOPICS_PRESETS = ['Sistema Cardiovascular', 'Sistema Respiratório', 'Sistema Nervoso', 'Sistema Musculoesquelético', 'Metabolismo Celular', 'Farmacocinética Básica'];
const SUPPORT_AREA_PRESETS = ['Raciocínio clínico', 'Anatomia topográfica', 'Fisiopatologia', 'Interpretação de exames', 'Farmacoterapia aplicada', 'Revisão para avaliações'];
const MASTERED_SKILLS_PRESETS = ['Anatomia básica', 'Fisiologia sistémica', 'Leitura crítica de artigos', 'Semiologia inicial', 'Síntese de resumos', 'Comunicação clínica'];
const IMPROVE_SKILLS_PRESETS = ['Diagnóstico diferencial', 'Resolução de casos clínicos', 'Interpretação laboratorial', 'Prescrição e posologia', 'Memorização activa', 'Redação científica'];

const LEVELS = ['Básico', 'Intermédio', 'Avançado'];
const PRACTICAL_EXPERIENCES = ['Sem experiência prévia', 'Laboratório e simulação', 'Estágio clínico', 'Prática profissional'];
const METHODOLOGIES = ['Teoria estruturada', 'Exercícios práticos', 'Aprendizagem mista'];
const FORMATS = ['Textos e esquemas', 'Imagens e diagramas', 'Vídeos demonstrativos', 'Simulações e 3D'];
const DEPTHS = ['Directa e resumida', 'Equilibrada', 'Aprofundada e técnica'];
const PACES = ['Passo a passo com revisão', 'Ritmo regular', 'Intensivo e acelerado'];
const CLINICAL_INTERESTS = ['Frequente e prioritário', 'Pontual / equilibrado', 'Apenas foco teórico'];

const PRIMARY_GOALS = [
  'Dominar disciplinas nucleares',
  'Melhorar desempenho académico',
  'Consolidar raciocínio clínico',
  'Preparação para especialidade',
  'Desenvolver autonomia de estudo',
  'Apoio em projectos académicos',
];
const EXAM_PREPS = ['Sem exame próximo', 'Avaliações contínuas', 'Exame final de unidade', 'Exame nacional / Especialidade'];
const COMPETENCY_FOCUS = ['Raciocínio diagnóstico', 'Semiologia e comunicação', 'Farmacoterapia aplicada', 'Análise crítica científica'];
const SCIENTIFIC_RESEARCH = ['Não é prioridade agora', 'Leitura crítica de artigos', 'Projectos académicos', 'Investigação activa'];
const DAILY_TIME = ['Até 30 min/dia', '30–60 min/dia', '1–2 horas/dia', 'Mais de 2 horas/dia'];
const STUDY_SCHEDULES = ['Manhã', 'Tarde', 'Noite', 'Fim de semana'];

const LANGUAGES = ['Português (PT)', 'Português (BR)', 'Inglês', 'Espanhol', 'Francês'];
const INTERACTION_MODES = ['Texto', 'Voz', 'Ambos'];
const COMMUNICATION_TONES = ['Claro e acessível', 'Académico e técnico', 'Directo e objectivo', 'Empático e motivador'];
const GUIDANCE_STYLES = ['Professor', 'Orientador', 'Mentor'];
const RESPONSE_PRESENTATIONS = ['Resumos por tópicos', 'Passo a passo numerado', 'Exemplos e analogias clínicas', 'Perguntas de verificação'];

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

function renderDatum(label, value, { full = false } = {}) {
  const clean = String(value || '').trim();
  return `
    <div class="prf-dl__row${full ? ' prf-dl__row--full' : ''}">
      <dt>${escapeHtml(label)}</dt>
      <dd${clean ? '' : ' class="is-empty"'}>${clean ? escapeHtml(clean) : 'Não definido'}</dd>
    </div>
  `;
}

function renderListDatum(label, items = [], { full = false } = {}) {
  const cleanList = Array.isArray(items) ? items.filter((item) => String(item || '').trim()) : [];
  if (!cleanList.length) {
    return renderDatum(label, '', { full });
  }
  return `
    <div class="prf-dl__row${full ? ' prf-dl__row--full' : ''}">
      <dt>${escapeHtml(label)}</dt>
      <dd>
        <div class="prf-list">
          ${cleanList.map((item) => `<span class="prf-item">${escapeHtml(item)}</span>`).join('')}
        </div>
      </dd>
    </div>
  `;
}

function renderSubjectLevelsDatum(label, subjectLevels = {}, { full = false } = {}) {
  const entries = Object.entries(subjectLevels || {}).filter(([, lvl]) => Boolean(lvl));
  if (!entries.length) {
    return renderDatum(label, '', { full });
  }
  return `
    <div class="prf-dl__row${full ? ' prf-dl__row--full' : ''}">
      <dt>${escapeHtml(label)}</dt>
      <dd>
        <div class="prf-list">
          ${entries.map(([subject, lvl]) => `<span class="prf-item">${escapeHtml(subject)} <small>${escapeHtml(lvl)}</small></span>`).join('')}
        </div>
      </dd>
    </div>
  `;
}

function selectOptions(values, selected, placeholder = 'Selecionar') {
  return [
    `<option value="">${escapeHtml(placeholder)}</option>`,
    ...values.map((value) => `<option value="${escapeHtml(value)}"${selected === value ? ' selected' : ''}>${escapeHtml(value)}</option>`),
  ].join('');
}

function choiceGroup(name, values, selected, type = 'checkbox', colsClass = 'prf-choice-grid') {
  const selectedSet = new Set(Array.isArray(selected) ? selected : selected ? [selected] : []);
  return `
    <div class="${colsClass}">
      ${values.map((val) => `
        <label class="prf-choice">
          <input type="${type}" name="${escapeHtml(name)}" value="${escapeHtml(val)}"${selectedSet.has(val) ? ' checked' : ''} />
          <span>${escapeHtml(val)}</span>
        </label>
      `).join('')}
    </div>
  `;
}

export default function renderProfile(rootElement) {
  let editingSection = null; // 'personal' | 'academic' | 'skills' | 'learning' | 'goals' | 'assistant' | null
  let modalDraft = null;
  let authModalOpen = false;
  let authMode = 'login';
  let authFeedback = '';
  let authError = false;
  let customListsDraft = {};

  function navigate(path) {
    const router = window.criza?.router;
    if (router && typeof router.navigate === 'function') router.navigate(path);
    else window.location.href = path;
  }

  function cloneData(data) {
    return JSON.parse(JSON.stringify(data || {}));
  }

  function renderAvatarVisual(avatarUrl, initials) {
    if (avatarUrl) {
      return `<img src="${escapeHtml(avatarUrl)}" alt="Fotografia de perfil" />`;
    }
    return `<span class="prf-avatar-initials">${escapeHtml(initials)}</span>`;
  }

  function collectModalDraft(form) {
    if (!form || !modalDraft) return;
    const formData = new FormData(form);
    const val = (name) => String(formData.get(name) || '').trim();
    const checked = (name) => [...form.querySelectorAll(`[name="${name}"]:checked`)].map((input) => input.value);

    if (editingSection === 'personal') {
      modalDraft.identity = {
        ...modalDraft.identity,
        fullName: val('fullName'),
        preferredName: val('preferredName'),
        country: val('country'),
        academicLocation: val('academicLocation'),
      };
      modalDraft.email = val('email').toLowerCase();
    } else if (editingSection === 'academic') {
      modalDraft.identity = {
        ...modalDraft.identity,
        field: val('field'),
        course: val('course'),
        customCourse: val('customCourse'),
        institution: val('institution'),
        year: val('year'),
        studyMode: val('studyMode'),
      };
      modalDraft.trajectory = {
        ...modalDraft.trajectory,
        currentSubjects: checked('currentSubjects'),
        studiedTopics: checked('studiedTopics'),
      };
    } else if (editingSection === 'learning') {
      modalDraft.learning = {
        ...modalDraft.learning,
        methodology: val('methodology'),
        formats: checked('formats'),
        explanationDepth: val('explanationDepth'),
        learningPace: val('learningPace'),
        clinicalPracticeInterest: val('clinicalPracticeInterest'),
      };
    } else if (editingSection === 'skills') {
      const subjectLevels = {};
      form.querySelectorAll('[data-subject-row]').forEach((row) => {
        const subject = row.dataset.subjectRow;
        const chosen = row.querySelector('input[type="radio"]:checked')?.value;
        if (subject && chosen) subjectLevels[subject] = chosen;
      });
      modalDraft.skills = {
        ...modalDraft.skills,
        generalLevel: val('generalLevel'),
        practicalExperience: val('practicalExperience'),
        subjectLevels,
        masteredSkills: checked('masteredSkills'),
        skillsToImprove: checked('skillsToImprove'),
      };
      modalDraft.trajectory = {
        ...modalDraft.trajectory,
        difficultSubjects: checked('difficultSubjects'),
        supportAreas: checked('supportAreas'),
      };
    } else if (editingSection === 'goals') {
      modalDraft.goals = {
        ...modalDraft.goals,
        primaryGoals: checked('primaryGoals'),
        examPrep: val('examPrep'),
        examTarget: val('examTarget'),
        competencyFocus: checked('competencyFocus'),
        scientificResearch: val('scientificResearch'),
        dailyStudyTime: val('dailyStudyTime'),
        studySchedule: checked('studySchedule'),
      };
    } else if (editingSection === 'assistant') {
      modalDraft.assistant = {
        ...modalDraft.assistant,
        language: val('language'),
        interactionMode: val('interactionMode'),
        communicationTone: val('communicationTone'),
        guidanceStyle: val('guidanceStyle'),
        responsePresentation: checked('responsePresentation'),
      };
    }
  }

  function render() {
    const user = getCurrentStoredUser();
    const onboarding = user.onboarding;
    const d = onboarding.data;
    const id = d.identity || {};
    const tr = d.trajectory || {};
    const sk = d.skills || {};
    const lr = d.learning || {};
    const gl = d.goals || {};
    const as = d.assistant || {};

    const displayName = getDisplayName(user);
    const fullNameDisplay = id.fullName || user.name || displayName;
    const preferredDisplay = id.preferredName && id.preferredName !== fullNameDisplay ? id.preferredName : '';
    const resolvedCourse = id.course === 'Outro' && id.customCourse ? id.customCourse : id.course;
    const avatarUrl = getUserAvatarUrl(user);
    const initials = getUserInitials(fullNameDisplay, user.email);

    const academicLine = [resolvedCourse, id.year, id.institution].filter(Boolean).join(' · ')
      || 'Percurso académico por configurar';

    const voice = voiceStore.getState();
    const selectedAgent = getSelectedAgent();
    const savedUsers = getSavedUsers();
    const currentStep = Math.min(6, Math.max(1, Number(onboarding.currentStep) || 1));
    const progressPct = onboarding.completed ? 100 : Math.round((currentStep / 6) * 100);

    rootElement.innerHTML = `
      <div class="page prf-page">
        <div class="prf-container">
          <!-- 1. Cabeçalho de identidade -->
          <header class="prf-header">
            <div class="prf-header__identity">
              <div class="prf-avatar-box">
                <div class="prf-avatar-circle">
                  ${renderAvatarVisual(avatarUrl, initials)}
                </div>
                <div class="prf-avatar-actions">
                  <button type="button" class="prf-avatar-btn" data-open-avatar>${avatarUrl ? 'Alterar foto' : 'Adicionar foto'}</button>
                  ${avatarUrl ? '<button type="button" class="prf-avatar-btn prf-avatar-btn--danger" data-remove-avatar>Remover</button>' : ''}
                </div>
              </div>

              <div class="prf-header__info">
                <div class="prf-header__name-row">
                  <h1>${escapeHtml(fullNameDisplay)}</h1>
                  ${preferredDisplay ? `<span class="prf-header__preferred">Tratamento: ${escapeHtml(preferredDisplay)}</span>` : ''}
                </div>
                <p class="prf-header__academic">${escapeHtml(academicLine)}</p>
                <div class="prf-header__meta">
                  <span><strong>E-mail:</strong> ${escapeHtml(user.email || 'Não definido')}</span>
                  ${id.studyMode ? `<span><strong>Regime:</strong> ${escapeHtml(id.studyMode)}</span>` : ''}
                  ${id.country ? `<span><strong>País:</strong> ${escapeHtml(id.country)}</span>` : ''}
                  ${sk.generalLevel ? `<span><strong>Nível:</strong> ${escapeHtml(sk.generalLevel)}</span>` : ''}
                </div>
              </div>
            </div>

            <div class="prf-header__actions">
              <button type="button" class="prf-btn" data-edit-section="personal">Editar identidade</button>
              <button type="button" class="prf-btn prf-btn--primary" data-route="/onboarding">${onboarding.completed ? 'Rever onboarding' : 'Completar onboarding'}</button>
            </div>
          </header>

          ${!onboarding.completed ? `
            <div class="prf-banner">
              <div class="prf-banner__copy">
                <strong>Perfil de aprendizagem em configuração</strong>
                <p>Complete as 6 etapas do onboarding para adaptar o CRIZA AI ao seu curso, dificuldades e ritmo de estudo.</p>
              </div>
              <div class="prf-banner__progress">
                <div class="prf-banner__track"><span style="width:${progressPct}%"></span></div>
                <span class="prf-banner__pct">${progressPct}%</span>
                <button type="button" class="prf-btn prf-btn--primary" data-route="/onboarding">Continuar →</button>
              </div>
            </div>
          ` : ''}

          <div class="prf-section-grid">
            <!-- 2. Informações pessoais -->
            <section class="prf-card">
              <header class="prf-card__head">
                <div class="prf-card__title">
                  <h2>Informações pessoais</h2>
                  <p>Identificação e localização académica associada à sua conta.</p>
                </div>
                <button type="button" class="prf-edit-btn" data-edit-section="personal">Editar</button>
              </header>
              <dl class="prf-dl prf-dl--cols-2">
                ${renderDatum('Nome completo', id.fullName || user.name)}
                ${renderDatum('Nome preferido', id.preferredName)}
                ${renderDatum('E-mail da conta', user.email)}
                ${renderDatum('País', id.country)}
                ${renderDatum('Localização académica', id.academicLocation, { full: true })}
              </dl>
            </section>

            <!-- 3. Percurso académico e disciplinas -->
            <section class="prf-card">
              <header class="prf-card__head">
                <div class="prf-card__title">
                  <h2>Percurso académico e disciplinas</h2>
                  <p>Curso, instituição e unidades curriculares activas.</p>
                </div>
                <button type="button" class="prf-edit-btn" data-edit-section="academic">Editar</button>
              </header>
              <dl class="prf-dl prf-dl--cols-2">
                ${renderDatum('Área científica', id.field)}
                ${renderDatum('Curso', resolvedCourse)}
                ${renderDatum('Instituição de ensino', id.institution)}
                ${renderDatum('Ano académico', id.year)}
                ${renderDatum('Regime de estudo', id.studyMode)}
                ${renderListDatum('Disciplinas actualmente estudadas', tr.currentSubjects, { full: true })}
                ${renderListDatum('Conteúdos já estudados', tr.studiedTopics, { full: true })}
              </dl>
            </section>

            <!-- 4. Perfil inteligente de aprendizagem -->
            <section class="prf-card">
              <header class="prf-card__head">
                <div class="prf-card__title">
                  <h2>Perfil inteligente de aprendizagem</h2>
                  <p>Como o CRIZA AI estrutura as explicações e os formatos.</p>
                </div>
                <button type="button" class="prf-edit-btn" data-edit-section="learning">Editar</button>
              </header>
              <dl class="prf-dl prf-dl--cols-2">
                ${renderDatum('Preferência metodológica', lr.methodology)}
                ${renderDatum('Profundidade das explicações', lr.explanationDepth)}
                ${renderDatum('Ritmo de aprendizagem', lr.learningPace)}
                ${renderDatum('Casos clínicos e exercícios', lr.clinicalPracticeInterest)}
                ${renderListDatum('Formatos preferidos', lr.formats, { full: true })}
              </dl>
            </section>

            <!-- 5. Conhecimentos, competências e dificuldades -->
            <section class="prf-card">
              <header class="prf-card__head">
                <div class="prf-card__title">
                  <h2>Conhecimentos, competências e dificuldades</h2>
                  <p>Domínio actual e pontos prioritários de reforço.</p>
                </div>
                <button type="button" class="prf-edit-btn" data-edit-section="skills">Editar</button>
              </header>
              <dl class="prf-dl prf-dl--cols-2">
                ${renderDatum('Nível de conhecimento geral', sk.generalLevel)}
                ${renderDatum('Experiência prática ou clínica', sk.practicalExperience)}
                ${renderSubjectLevelsDatum('Nível por disciplina', sk.subjectLevels, { full: true })}
                ${renderListDatum('Disciplinas com maiores dificuldades', tr.difficultSubjects, { full: true })}
                ${renderListDatum('Áreas com necessidade de acompanhamento', tr.supportAreas, { full: true })}
                ${renderListDatum('Competências dominadas', sk.masteredSkills)}
                ${renderListDatum('Áreas a melhorar', sk.skillsToImprove)}
              </dl>
            </section>

            <!-- 6. Objectivos académicos e rotina de estudo -->
            <section class="prf-card">
              <header class="prf-card__head">
                <div class="prf-card__title">
                  <h2>Objectivos académicos e rotina</h2>
                  <p>Metas de aprendizagem, exames e disponibilidade semanal.</p>
                </div>
                <button type="button" class="prf-edit-btn" data-edit-section="goals">Editar</button>
              </header>
              <dl class="prf-dl prf-dl--cols-2">
                ${renderListDatum('Objectivos académicos prioritários', gl.primaryGoals, { full: true })}
                ${renderDatum('Preparação para exames', gl.examPrep)}
                ${renderDatum('Exame ou prova específica', gl.examTarget)}
                ${renderDatum('Investigação científica', gl.scientificResearch)}
                ${renderDatum('Tempo disponível para estudar', gl.dailyStudyTime)}
                ${renderListDatum('Competências em desenvolvimento', gl.competencyFocus)}
                ${renderListDatum('Horários habituais de estudo', gl.studySchedule)}
              </dl>
            </section>

            <!-- 7. Personalização do assistente IA -->
            <section class="prf-card">
              <header class="prf-card__head">
                <div class="prf-card__title">
                  <h2>Personalização do assistente IA</h2>
                  <p>Idioma, tom pedagógico e formato das respostas do tutor.</p>
                </div>
                <button type="button" class="prf-edit-btn" data-edit-section="assistant">Editar</button>
              </header>
              <dl class="prf-dl prf-dl--cols-2">
                ${renderDatum('Idioma preferencial', as.language)}
                ${renderDatum('Modo de interacção', as.interactionMode)}
                ${renderDatum('Tom de comunicação', as.communicationTone)}
                ${renderDatum('Estilo de orientação', as.guidanceStyle)}
                ${renderListDatum('Apresentação das respostas', as.responsePresentation, { full: true })}
              </dl>
            </section>

            <!-- 8. Preferências de estudo e voz -->
            <section class="prf-card prf-card--wide">
              <header class="prf-card__head">
                <div class="prf-card__title">
                  <h2>Preferências de estudo e voz</h2>
                  <p>Controlos imediatos para o agente predefinido e síntese de voz do assistente.</p>
                </div>
              </header>
              <div class="prf-controls-grid">
                <label class="prf-field">
                  <span>Agente padrão</span>
                  <select data-default-agent>
                    <option value=""${!selectedAgent ? ' selected' : ''}>${escapeHtml(MASTER_AGENT_LABEL)}</option>
                    ${AGENT_OPTIONS.map((option) => `<option value="${escapeHtml(option.value)}"${selectedAgent === option.value ? ' selected' : ''}>${escapeHtml(option.label)}</option>`).join('')}
                  </select>
                </label>

                <label class="prf-field">
                  <span>Idioma de voz</span>
                  <select data-voice-locale>
                    <option value="pt-PT"${voice.voiceLocale === 'pt-PT' ? ' selected' : ''}>Português (PT)</option>
                    <option value="pt-BR"${voice.voiceLocale === 'pt-BR' ? ' selected' : ''}>Português (BR)</option>
                  </select>
                </label>

                <div class="prf-field">
                  <div class="prf-range__head">
                    <span>Velocidade de leitura</span>
                    <strong data-rate-label>${Number(voice.speechRate || 1).toFixed(2)}x</strong>
                  </div>
                  <input type="range" min="0.75" max="1.5" step="0.05" value="${voice.speechRate || 1}" data-speech-rate />
                </div>

                <label class="prf-switch">
                  <input type="checkbox" data-tts-enabled${voice.ttsEnabled ? ' checked' : ''} />
                  <span class="prf-switch__track"></span>
                  <span>Leitura automática de respostas por voz</span>
                </label>
              </div>
            </section>

            <!-- 9. Segurança e gestão da conta -->
            <section class="prf-card prf-card--wide" id="profile-accounts">
              <header class="prf-card__head">
                <div class="prf-card__title">
                  <h2>Segurança e gestão da conta</h2>
                  <p>Alterne entre contas guardadas neste dispositivo, crie um novo acesso ou termine a sessão actual.</p>
                </div>
              </header>

              <div class="prf-accounts-list">
                ${savedUsers.length ? savedUsers.map((account) => {
                  const isCurrent = String(account.id) === String(user.id);
                  const accountName = getDisplayName(account) || account.name || account.email;
                  const accountPhoto = getUserAvatarUrl(account);
                  const accountInitials = getUserInitials(accountName, account.email);
                  return `
                    <button type="button" class="prf-account-row${isCurrent ? ' is-active' : ''}" data-switch-user="${escapeHtml(account.id)}"${isCurrent ? ' disabled' : ''}>
                      <span class="prf-account-row__avatar">
                        ${accountPhoto ? `<img src="${escapeHtml(accountPhoto)}" alt="" />` : escapeHtml(accountInitials)}
                      </span>
                      <span class="prf-account-row__info">
                        <strong>${escapeHtml(accountName)}</strong>
                        <small>${escapeHtml(account.email || '')}</small>
                      </span>
                      <span class="prf-account-row__tag">${isCurrent ? 'Activa' : 'Alternar'}</span>
                    </button>
                  `;
                }).join('') : '<p class="prf-message">Sem contas adicionais guardadas neste dispositivo.</p>'}
              </div>

              <div class="prf-security-actions">
                <div class="prf-security-actions__group">
                  <button type="button" class="prf-btn prf-btn--primary" data-auth-open="register">+ Criar nova conta</button>
                  <button type="button" class="prf-btn" data-auth-open="login">Entrar noutra conta</button>
                  <button type="button" class="prf-btn" data-route="/onboarding">Rever onboarding completo</button>
                </div>
                <button type="button" class="prf-btn prf-btn--danger" data-profile-logout>Terminar sessão</button>
              </div>
            </section>
          </div>
        </div>

        ${editingSection ? renderSectionModal(user) : ''}
        ${authModalOpen ? renderAuthModal() : ''}
      </div>
    `;

    bindEvents(user);
  }

  function renderSectionModal(user) {
    const d = modalDraft || user.onboarding.data;
    const id = d.identity || {};
    const tr = d.trajectory || {};
    const sk = d.skills || {};
    const lr = d.learning || {};
    const gl = d.goals || {};
    const as = d.assistant || {};

    let title = '';
    let subtitle = '';
    let body = '';

    if (editingSection === 'personal') {
      title = 'Editar informações pessoais';
      subtitle = 'Actualize o seu nome, tratamento, e-mail e localização académica.';
      body = `
        <div class="prf-modal__grid-2">
          <label class="prf-field"><span>Nome completo</span><input type="text" name="fullName" value="${escapeHtml(id.fullName || user.name || '')}" placeholder="O seu nome completo" required /></label>
          <label class="prf-field"><span>Nome preferido</span><input type="text" name="preferredName" value="${escapeHtml(id.preferredName || '')}" placeholder="Como prefere ser tratado" /></label>
          <label class="prf-field"><span>E-mail</span><input type="email" name="email" value="${escapeHtml(modalDraft?.email ?? user.email ?? '')}" placeholder="nome@instituicao.edu" required /></label>
          <label class="prf-field"><span>País</span><input type="text" name="country" value="${escapeHtml(id.country || '')}" placeholder="Ex.: Angola, Portugal, Brasil" /></label>
        </div>
        <label class="prf-field"><span>Localização académica</span><input type="text" name="academicLocation" value="${escapeHtml(id.academicLocation || '')}" placeholder="Cidade ou província de estudo" /></label>
      `;
    } else if (editingSection === 'academic') {
      title = 'Editar percurso académico e disciplinas';
      subtitle = 'Actualize curso, instituição, ano, regime e unidades curriculares.';
      const presets = SUBJECT_PRESETS[id.course] || SUBJECT_PRESETS.Outro;
      const activeSubjects = uniqueMerge([...presets, ...(customListsDraft.currentSubjects || [])], tr.currentSubjects);
      const studiedTopics = uniqueMerge([...STUDIED_TOPICS_PRESETS, ...(customListsDraft.studiedTopics || [])], tr.studiedTopics);
      body = `
        <div class="prf-modal__grid-2">
          <label class="prf-field"><span>Área científica</span><select name="field">${selectOptions(FIELDS, id.field)}</select></label>
          <label class="prf-field"><span>Curso</span><select name="course">${selectOptions(COURSES, id.course)}</select></label>
          <label class="prf-field"><span>Outro curso (se aplicável)</span><input type="text" name="customCourse" value="${escapeHtml(id.customCourse || '')}" placeholder="Especifique se escolheu Outro" /></label>
          <label class="prf-field"><span>Instituição de ensino</span><input type="text" name="institution" value="${escapeHtml(id.institution || '')}" placeholder="Universidade ou faculdade" /></label>
          <label class="prf-field"><span>Ano académico</span><select name="year">${selectOptions(YEARS, id.year)}</select></label>
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Regime de estudo</span>
            ${choiceGroup('studyMode', STUDY_MODES, id.studyMode, 'radio', 'prf-choice-grid prf-choice-grid--3')}
          </div>
        </div>

        <div class="prf-modal__section">
          <span class="prf-modal__section-title">Disciplinas actualmente estudadas</span>
          ${choiceGroup('currentSubjects', activeSubjects, tr.currentSubjects, 'checkbox', 'prf-choice-grid prf-choice-grid--3')}
          <div class="prf-inline-add">
            <input type="text" placeholder="Adicionar disciplina..." data-add-input="currentSubjects" />
            <button type="button" class="prf-btn" data-add-trigger="currentSubjects">Adicionar</button>
          </div>
        </div>

        <div class="prf-modal__section">
          <span class="prf-modal__section-title">Conteúdos já estudados</span>
          ${choiceGroup('studiedTopics', studiedTopics, tr.studiedTopics, 'checkbox', 'prf-choice-grid')}
          <div class="prf-inline-add">
            <input type="text" placeholder="Adicionar conteúdo estudado..." data-add-input="studiedTopics" />
            <button type="button" class="prf-btn" data-add-trigger="studiedTopics">Adicionar</button>
          </div>
        </div>
      `;
    } else if (editingSection === 'learning') {
      title = 'Editar perfil de aprendizagem';
      subtitle = 'Ajuste metodologia, formatos, profundidade, ritmo e casos clínicos.';
      body = `
        <div class="prf-modal__section">
          <span class="prf-modal__section-title">Preferência metodológica</span>
          ${choiceGroup('methodology', METHODOLOGIES, lr.methodology, 'radio', 'prf-choice-grid prf-choice-grid--3')}
        </div>
        <div class="prf-modal__section">
          <span class="prf-modal__section-title">Formatos preferidos</span>
          ${choiceGroup('formats', FORMATS, lr.formats, 'checkbox', 'prf-choice-grid')}
        </div>
        <div class="prf-modal__grid-2">
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Profundidade das explicações</span>
            ${choiceGroup('explanationDepth', DEPTHS, lr.explanationDepth, 'radio', 'prf-choice-grid')}
          </div>
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Ritmo de aprendizagem</span>
            ${choiceGroup('learningPace', PACES, lr.learningPace, 'radio', 'prf-choice-grid')}
          </div>
        </div>
        <div class="prf-modal__section">
          <span class="prf-modal__section-title">Interesse em casos clínicos</span>
          ${choiceGroup('clinicalPracticeInterest', CLINICAL_INTERESTS, lr.clinicalPracticeInterest, 'radio', 'prf-choice-grid prf-choice-grid--3')}
        </div>
      `;
    } else if (editingSection === 'skills') {
      title = 'Editar conhecimentos, competências e dificuldades';
      subtitle = 'Calibre o nível geral, dificuldades prioritárias e áreas a reforçar.';
      const presets = SUBJECT_PRESETS[id.course] || SUBJECT_PRESETS.Outro;
      const difficultList = uniqueMerge([...(tr.currentSubjects || []), ...presets, ...(customListsDraft.difficultSubjects || [])], tr.difficultSubjects);
      const supportList = uniqueMerge([...SUPPORT_AREA_PRESETS, ...(customListsDraft.supportAreas || [])], tr.supportAreas);
      const masteredList = uniqueMerge([...MASTERED_SKILLS_PRESETS, ...(customListsDraft.masteredSkills || [])], sk.masteredSkills);
      const improveList = uniqueMerge([...IMPROVE_SKILLS_PRESETS, ...(customListsDraft.skillsToImprove || [])], sk.skillsToImprove);
      const subjectPool = uniqueMerge(tr.currentSubjects || [], tr.difficultSubjects || []);

      body = `
        <div class="prf-modal__grid-2">
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Nível geral</span>
            ${choiceGroup('generalLevel', LEVELS, sk.generalLevel, 'radio', 'prf-choice-grid prf-choice-grid--3')}
          </div>
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Experiência prática / clínica</span>
            ${choiceGroup('practicalExperience', PRACTICAL_EXPERIENCES, sk.practicalExperience, 'radio', 'prf-choice-grid')}
          </div>
        </div>

        ${subjectPool.length ? `
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Nível por disciplina</span>
            <div class="prf-matrix">
              ${subjectPool.map((subject, idx) => {
                const lvl = sk.subjectLevels?.[subject] || '';
                return `
                  <div class="prf-matrix__row" data-subject-row="${escapeHtml(subject)}">
                    <span>${escapeHtml(subject)}</span>
                    <div class="prf-matrix__levels">
                      ${LEVELS.map((option) => `
                        <label>
                          <input type="radio" name="subLvl_${idx}" value="${option}"${lvl === option ? ' checked' : ''} />
                          <span>${option}</span>
                        </label>
                      `).join('')}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        <div class="prf-modal__section">
          <span class="prf-modal__section-title">Disciplinas com maiores dificuldades</span>
          ${choiceGroup('difficultSubjects', difficultList, tr.difficultSubjects, 'checkbox', 'prf-choice-grid prf-choice-grid--3')}
          <div class="prf-inline-add">
            <input type="text" placeholder="Adicionar disciplina difícil..." data-add-input="difficultSubjects" />
            <button type="button" class="prf-btn" data-add-trigger="difficultSubjects">Adicionar</button>
          </div>
        </div>

        <div class="prf-modal__section">
          <span class="prf-modal__section-title">Áreas com necessidade de acompanhamento</span>
          ${choiceGroup('supportAreas', supportList, tr.supportAreas, 'checkbox', 'prf-choice-grid')}
          <div class="prf-inline-add">
            <input type="text" placeholder="Adicionar área..." data-add-input="supportAreas" />
            <button type="button" class="prf-btn" data-add-trigger="supportAreas">Adicionar</button>
          </div>
        </div>

        <div class="prf-modal__grid-2">
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Competências dominadas</span>
            ${choiceGroup('masteredSkills', masteredList, sk.masteredSkills, 'checkbox', 'prf-choice-grid')}
            <div class="prf-inline-add">
              <input type="text" placeholder="Adicionar competência..." data-add-input="masteredSkills" />
              <button type="button" class="prf-btn" data-add-trigger="masteredSkills">Adicionar</button>
            </div>
          </div>

          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Áreas a melhorar</span>
            ${choiceGroup('skillsToImprove', improveList, sk.skillsToImprove, 'checkbox', 'prf-choice-grid')}
            <div class="prf-inline-add">
              <input type="text" placeholder="Adicionar área a melhorar..." data-add-input="skillsToImprove" />
              <button type="button" class="prf-btn" data-add-trigger="skillsToImprove">Adicionar</button>
            </div>
          </div>
        </div>
      `;
    } else if (editingSection === 'goals') {
      title = 'Editar objectivos académicos e rotina';
      subtitle = 'Alinhe prioridades, preparação para exames e disponibilidade diária.';
      body = `
        <div class="prf-modal__section">
          <span class="prf-modal__section-title">Objectivos prioritários</span>
          ${choiceGroup('primaryGoals', PRIMARY_GOALS, gl.primaryGoals, 'checkbox', 'prf-choice-grid')}
        </div>
        <div class="prf-modal__grid-2">
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Preparação para exames</span>
            ${choiceGroup('examPrep', EXAM_PREPS, gl.examPrep, 'radio', 'prf-choice-grid')}
          </div>
          <label class="prf-field">
            <span>Exame ou prova específica</span>
            <input type="text" name="examTarget" value="${escapeHtml(gl.examTarget || '')}" placeholder="Ex.: Anatomia I, exame nacional..." />
          </label>
        </div>
        <div class="prf-modal__grid-2">
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Competências em desenvolvimento</span>
            ${choiceGroup('competencyFocus', COMPETENCY_FOCUS, gl.competencyFocus, 'checkbox', 'prf-choice-grid')}
          </div>
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Investigação científica</span>
            ${choiceGroup('scientificResearch', SCIENTIFIC_RESEARCH, gl.scientificResearch, 'radio', 'prf-choice-grid')}
          </div>
        </div>
        <div class="prf-modal__grid-2">
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Tempo disponível por dia</span>
            ${choiceGroup('dailyStudyTime', DAILY_TIME, gl.dailyStudyTime, 'radio', 'prf-choice-grid')}
          </div>
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Horários habituais</span>
            ${choiceGroup('studySchedule', STUDY_SCHEDULES, gl.studySchedule, 'checkbox', 'prf-choice-grid')}
          </div>
        </div>
      `;
    } else if (editingSection === 'assistant') {
      title = 'Editar personalização do assistente IA';
      subtitle = 'Ajuste o idioma, o modo de interacção, o tom e a apresentação.';
      body = `
        <div class="prf-modal__grid-2">
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Idioma preferencial</span>
            ${choiceGroup('language', LANGUAGES, as.language, 'radio', 'prf-choice-grid')}
          </div>
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Modo de interacção</span>
            ${choiceGroup('interactionMode', INTERACTION_MODES, as.interactionMode, 'radio', 'prf-choice-grid prf-choice-grid--3')}
          </div>
        </div>
        <div class="prf-modal__grid-2">
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Tom de comunicação</span>
            ${choiceGroup('communicationTone', COMMUNICATION_TONES, as.communicationTone, 'radio', 'prf-choice-grid')}
          </div>
          <div class="prf-modal__section">
            <span class="prf-modal__section-title">Estilo de orientação</span>
            ${choiceGroup('guidanceStyle', GUIDANCE_STYLES, as.guidanceStyle, 'radio', 'prf-choice-grid')}
          </div>
        </div>
        <div class="prf-modal__section">
          <span class="prf-modal__section-title">Apresentação das respostas</span>
          ${choiceGroup('responsePresentation', RESPONSE_PRESENTATIONS, as.responsePresentation, 'checkbox', 'prf-choice-grid')}
        </div>
      `;
    }

    return `
      <div class="prf-modal" data-section-modal>
        <div class="prf-modal__backdrop" data-modal-close></div>
        <form class="prf-modal__dialog" data-section-form>
          <header class="prf-modal__head">
            <div>
              <h2>${escapeHtml(title)}</h2>
              <p>${escapeHtml(subtitle)}</p>
            </div>
            <button type="button" class="prf-modal__close" data-modal-close aria-label="Fechar">×</button>
          </header>
          <div class="prf-modal__body">${body}</div>
          <footer class="prf-modal__footer">
            <button type="button" class="prf-btn" data-modal-close>Cancelar</button>
            <button type="submit" class="prf-btn prf-btn--primary">Guardar alterações</button>
          </footer>
        </form>
      </div>
    `;
  }

  function renderAuthModal() {
    const isReg = authMode === 'register';
    return `
      <div class="prf-modal" data-auth-modal>
        <div class="prf-modal__backdrop" data-auth-close></div>
        <form class="prf-modal__dialog prf-modal__dialog--narrow" data-auth-form>
          <header class="prf-modal__head">
            <div>
              <h2>${isReg ? 'Criar nova conta' : 'Entrar noutra conta'}</h2>
              <p>${isReg ? 'Registe um novo perfil independente no dispositivo.' : 'Aceda com o e-mail e palavra-passe de uma conta existente.'}</p>
            </div>
            <button type="button" class="prf-modal__close" data-auth-close aria-label="Fechar">×</button>
          </header>

          <div class="prf-modal__body">
            ${isReg ? '<label class="prf-field"><span>Nome completo</span><input type="text" name="name" required placeholder="O seu nome completo" /></label>' : ''}
            <label class="prf-field"><span>E-mail</span><input type="email" name="email" required autocomplete="email" placeholder="nome@instituicao.edu" /></label>
            <label class="prf-field"><span>Palavra-passe</span><input type="password" name="password" required minlength="6" autocomplete="${isReg ? 'new-password' : 'current-password'}" placeholder="Mínimo 6 caracteres" /></label>
            ${authFeedback ? `<p class="prf-message${authError ? ' is-error' : ''}">${escapeHtml(authFeedback)}</p>` : ''}
          </div>

          <footer class="prf-modal__footer">
            <button type="button" class="prf-btn" data-auth-toggle>${isReg ? 'Já tenho conta' : 'Criar conta'}</button>
            <button type="submit" class="prf-btn prf-btn--primary">${isReg ? 'Criar conta' : 'Entrar'}</button>
          </footer>
        </form>
      </div>
    `;
  }

  function saveSectionForm(form, user) {
    collectModalDraft(form);

    const onboarding = user.onboarding;
    onboarding.data = {
      ...onboarding.data,
      identity: modalDraft.identity,
      trajectory: modalDraft.trajectory,
      skills: modalDraft.skills,
      learning: modalDraft.learning,
      goals: modalDraft.goals,
      assistant: modalDraft.assistant,
    };

    const id = onboarding.data.identity || {};
    const as = onboarding.data.assistant || {};
    const nextName = id.preferredName || id.fullName || user.name;
    const nextEmail = modalDraft.email || user.email;

    if (editingSection === 'assistant') {
      if (String(as.language || '').includes('BR')) voiceStore.setVoiceLocale('pt-BR');
      else if (as.language) voiceStore.setVoiceLocale('pt-PT');
      if (as.interactionMode) voiceStore.setTtsEnabled(['Voz', 'Ambos'].includes(as.interactionMode));
    }

    onboarding.structuredProfile = buildStructuredProfile(onboarding.data);
    updateUserProfile({ name: nextName, email: nextEmail, onboarding });
    syncOnboarding(user.id, onboarding, { email: nextEmail, name: nextName, avatarUrl: getUserAvatarUrl(user) });

    editingSection = null;
    modalDraft = null;
    customListsDraft = {};
    render();
  }

  function bindEvents(user) {
    rootElement.querySelectorAll('[data-route]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.dataset.route));
    });

    rootElement.querySelector('[data-open-avatar]')?.addEventListener('click', () => {
      const displayName = user.onboarding.data.identity?.fullName || user.name || getDisplayName(user);
      openAvatarEditorModal({
        currentAvatarUrl: getUserAvatarUrl(user),
        initials: getUserInitials(displayName, user.email),
        onSave: (dataUrl) => {
          updateUserProfile({ avatarUrl: dataUrl });
          render();
        },
      });
    });

    rootElement.querySelector('[data-remove-avatar]')?.addEventListener('click', () => {
      updateUserProfile({ avatarUrl: '' });
      render();
    });

    rootElement.querySelectorAll('[data-edit-section]').forEach((btn) => {
      btn.addEventListener('click', () => {
        editingSection = btn.dataset.editSection;
        modalDraft = {
          ...cloneData(user.onboarding.data),
          email: user.email || '',
        };
        customListsDraft = {};
        render();
      });
    });

    // Voice & study controls
    rootElement.querySelector('[data-default-agent]')?.addEventListener('change', (event) => {
      if (event.target.value) setSelectedAgent(event.target.value);
      else clearSelectedAgent();
    });
    rootElement.querySelector('[data-voice-locale]')?.addEventListener('change', (event) => {
      voiceStore.setVoiceLocale(event.target.value);
    });
    const rateInput = rootElement.querySelector('[data-speech-rate]');
    rateInput?.addEventListener('input', () => {
      voiceStore.setSpeechRate(rateInput.value);
      const label = rootElement.querySelector('[data-rate-label]');
      if (label) label.textContent = `${Number(rateInput.value).toFixed(2)}x`;
    });
    rootElement.querySelector('[data-tts-enabled]')?.addEventListener('change', (event) => {
      voiceStore.setTtsEnabled(event.target.checked);
    });

    // Account switching & auth
    rootElement.querySelectorAll('[data-switch-user]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchToSavedAccount(btn.dataset.switchUser);
        render();
      });
    });

    rootElement.querySelectorAll('[data-auth-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        authMode = btn.dataset.authOpen;
        authFeedback = '';
        authError = false;
        authModalOpen = true;
        render();
      });
    });

    rootElement.querySelector('[data-profile-logout]')?.addEventListener('click', async () => {
      await logout();
      authStore.clearSession();
      navigate('/auth');
    });

    // Section edit modal events
    const sectionForm = rootElement.querySelector('[data-section-form]');
    if (sectionForm) {
      rootElement.querySelectorAll('[data-modal-close]').forEach((btn) => {
        btn.addEventListener('click', () => {
          editingSection = null;
          modalDraft = null;
          customListsDraft = {};
          render();
        });
      });

      if (editingSection === 'academic') {
        sectionForm.querySelector('[name="course"]')?.addEventListener('change', () => {
          collectModalDraft(sectionForm);
          render();
        });
      }

      rootElement.querySelectorAll('[data-add-trigger]').forEach((btn) => {
        const fieldName = btn.dataset.addTrigger;
        const input = sectionForm.querySelector(`[data-add-input="${fieldName}"]`);
        const addItem = () => {
          const clean = String(input?.value || '').trim();
          if (!clean) return;
          collectModalDraft(sectionForm);
          customListsDraft[fieldName] = uniqueMerge(customListsDraft[fieldName] || [], [clean]);
          if (['currentSubjects', 'studiedTopics', 'difficultSubjects', 'supportAreas'].includes(fieldName)) {
            modalDraft.trajectory[fieldName] = uniqueMerge(modalDraft.trajectory[fieldName] || [], [clean]);
          } else if (['masteredSkills', 'skillsToImprove'].includes(fieldName)) {
            modalDraft.skills[fieldName] = uniqueMerge(modalDraft.skills[fieldName] || [], [clean]);
          }
          render();
        };
        btn.addEventListener('click', addItem);
        input?.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            addItem();
          }
        });
      });

      sectionForm.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!sectionForm.reportValidity()) return;
        saveSectionForm(sectionForm, user);
      });
    }

    // Auth modal events
    const authForm = rootElement.querySelector('[data-auth-form]');
    if (authForm) {
      rootElement.querySelectorAll('[data-auth-close]').forEach((btn) => {
        btn.addEventListener('click', () => {
          authModalOpen = false;
          authFeedback = '';
          render();
        });
      });

      rootElement.querySelector('[data-auth-toggle]')?.addEventListener('click', () => {
        authMode = authMode === 'login' ? 'register' : 'login';
        authFeedback = '';
        authError = false;
        render();
      });

      authForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!authForm.reportValidity()) return;
        const data = new FormData(authForm);
        const payload = {
          name: String(data.get('name') || '').trim(),
          email: String(data.get('email') || '').trim(),
          password: String(data.get('password') || ''),
        };
        try {
          const response = authMode === 'register'
            ? await registerAccount(payload)
            : await loginAccount({ email: payload.email, password: payload.password });
          authStore.setSession({
            accessToken: response.access_token,
            user: {
              id: response.user_id,
              email: response.email,
              name: response.name || payload.name,
              avatarUrl: response.user?.avatarUrl || '',
            },
          });
          authModalOpen = false;
          if (!response.user?.onboarding?.completed) navigate('/onboarding');
          else render();
        } catch (error) {
          authFeedback = error?.message || 'Não foi possível autenticar.';
          authError = true;
          render();
        }
      });
    }
  }

  const events = new AbortController();
  window.addEventListener('criza:user-changed', () => {
    if (!editingSection && !authModalOpen) render();
  }, { signal: events.signal });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && (editingSection || authModalOpen)) {
      editingSection = null;
      modalDraft = null;
      authModalOpen = false;
      render();
    }
  }, { signal: events.signal });

  render();

  try {
    if (sessionStorage.getItem('criza.profile.section') === 'accounts') {
      sessionStorage.removeItem('criza.profile.section');
      requestAnimationFrame(() => rootElement.querySelector('#profile-accounts')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    }
  } catch (_) {}
}
