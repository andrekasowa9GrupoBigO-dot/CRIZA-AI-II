import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CLINICAL_CASES_BANK, CLINICAL_SPECIALTIES, DEFAULT_WEIGHTS } from './clinicalCasesData.js';
import { runMultiAgent, SPECIALISTS } from './agents.js';
import { modelGateway } from './modelGateway.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'clinical_state.json');

const STAGE_SPECIALIST_MAP = {
  1: 'clinical_skills',
  2: 'clinical_skills',
  3: 'clinical_skills',
  4: 'research',
  5: 'clinical_reasoning',
  6: 'clinical_reasoning',
  7: 'pharmacology',
  8: 'tutor',
};

function stripAccents(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(Number(value) || 0)));
}

function findCase(caseId) {
  const cleanId = String(caseId || '').trim().toLowerCase();
  return CLINICAL_CASES_BANK.find((item) => item.id === cleanId || item.code.toLowerCase() === cleanId) || null;
}

function normalizeUserId(userId) {
  const clean = String(userId || '').trim();
  return clean || 'default-student';
}

class ClinicalSimulationService {
  constructor() {
    this._ensureStore();
  }

  _ensureStore() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(STORE_FILE)) {
      this._writeStore({ users: {} });
    }
  }

  _readStore() {
    try {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        parsed.users ||= {};
        return parsed;
      }
    } catch {
      // return clean default
    }
    return { users: {} };
  }

  _writeStore(store) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmp, STORE_FILE);
  }

  _getUserBucket(store, userId) {
    const uid = normalizeUserId(userId);
    if (!store.users[uid]) {
      store.users[uid] = { bookmarks: [], sessions: {} };
    }
    store.users[uid].bookmarks ||= [];
    store.users[uid].sessions ||= {};
    return store.users[uid];
  }

  _summarizeUser(bucket) {
    const allSessions = Object.values(bucket.sessions || {});
    const completedSessions = allSessions.filter((s) => s.status === 'completed' && s.evaluation);
    const inProgressSessions = allSessions.filter((s) => s.status === 'in_progress');
    const completedCaseIds = new Set(completedSessions.map((s) => s.caseId));

    // Best score per completed case
    const bestByCase = new Map();
    for (const s of completedSessions) {
      const prev = bestByCase.get(s.caseId) ?? 0;
      const score = Number(s.evaluation?.overallScore || 0);
      if (score >= prev) bestByCase.set(s.caseId, score);
    }

    const totalCases = CLINICAL_CASES_BANK.length;
    const completedCount = completedCaseIds.size;
    const scores = [...bestByCase.values()];
    const averageScore = scores.length
      ? Math.round(scores.reduce((sum, v) => sum + v, 0) / scores.length)
      : 0;
    const progressPercent = totalCases ? Math.round((completedCount / totalCases) * 100) : 0;

    return {
      totalCases,
      completedCount,
      inProgressCount: inProgressSessions.length,
      bookmarksCount: (bucket.bookmarks || []).length,
      averageScore,
      progressPercent,
      bestByCase: Object.fromEntries(bestByCase),
    };
  }

  _serializeCaseCard(caseItem, bucket) {
    const sessions = Object.values(bucket.sessions || {})
      .filter((s) => s.caseId === caseItem.id)
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

    const activeSession = sessions.find((s) => s.status === 'in_progress') || null;
    const completedSession = sessions.find((s) => s.status === 'completed') || null;
    const status = activeSession ? 'in_progress' : (completedSession ? 'completed' : 'not_started');

    const bestScore = sessions
      .filter((s) => s.status === 'completed' && s.evaluation)
      .reduce((max, s) => Math.max(max, Number(s.evaluation.overallScore || 0)), 0);

    return {
      id: caseItem.id,
      code: caseItem.code,
      title: caseItem.title,
      specialty: caseItem.specialty,
      difficulty: caseItem.difficulty,
      estimatedMinutes: caseItem.estimatedMinutes,
      challengeMinutes: caseItem.challengeMinutes,
      summary: caseItem.summary,
      weights: caseItem.weights || DEFAULT_WEIGHTS,
      bookmarked: (bucket.bookmarks || []).includes(caseItem.id),
      status,
      activeSessionId: activeSession?.id || null,
      activeStage: activeSession?.currentStage || null,
      lastCompletedSessionId: completedSession?.id || null,
      bestScore: completedSession ? bestScore : null,
      attemptsCount: sessions.length,
    };
  }

  listCases(userId, filters = {}) {
    const store = this._readStore();
    const bucket = this._getUserBucket(store, userId);

    const search = stripAccents(filters.search || '');
    const specialty = String(filters.specialty || '').trim();
    const difficulty = String(filters.difficulty || '').trim();
    const status = String(filters.status || '').trim();
    const duration = String(filters.duration || '').trim();
    const bookmarkedOnly = String(filters.bookmarked || '') === 'true';

    let items = CLINICAL_CASES_BANK.map((item) => this._serializeCaseCard(item, bucket));

    if (specialty && specialty !== 'Todas') {
      items = items.filter((item) => item.specialty === specialty);
    }
    if (difficulty && difficulty !== 'Todos') {
      items = items.filter((item) => item.difficulty === difficulty);
    }
    if (status && status !== 'Todos') {
      items = items.filter((item) => item.status === status);
    }
    if (duration && duration !== 'Todas') {
      if (duration === 'short') items = items.filter((item) => item.estimatedMinutes <= 15);
      else if (duration === 'medium') items = items.filter((item) => item.estimatedMinutes > 15 && item.estimatedMinutes <= 20);
      else if (duration === 'long') items = items.filter((item) => item.estimatedMinutes > 20);
    }
    if (bookmarkedOnly) {
      items = items.filter((item) => item.bookmarked);
    }
    if (search) {
      items = items.filter((item) => {
        const hay = stripAccents(`${item.code} ${item.title} ${item.specialty} ${item.summary} ${item.difficulty}`);
        return hay.includes(search);
      });
    }

    return {
      specialties: CLINICAL_SPECIALTIES,
      summary: this._summarizeUser(bucket),
      cases: items,
    };
  }

  getCaseOverview(userId, caseId) {
    const caseItem = findCase(caseId);
    if (!caseItem) {
      const err = new Error('Caso clínico não encontrado.');
      err.status = 404;
      throw err;
    }
    const store = this._readStore();
    const bucket = this._getUserBucket(store, userId);
    return {
      ...this._serializeCaseCard(caseItem, bucket),
      presentation: caseItem.presentation,
      references: caseItem.references,
      anamnesisCategories: Object.entries(caseItem.anamnesis)
        .filter(([k]) => !['quickQuestions', 'qaBank'].includes(k))
        .map(([key, val]) => ({ key, label: val.label })),
      physicalManeuvers: Object.entries(caseItem.physicalExam.maneuvers)
        .map(([key, val]) => ({ key, label: val.label })),
      examsCatalog: caseItem.exams.map((ex) => ({
        id: ex.id,
        name: ex.name,
        category: ex.category,
        purpose: ex.purpose,
        cost: ex.cost,
      })),
    };
  }

  _buildSessionView(session, caseItem) {
    const isCompleted = session.status === 'completed';
    const isStudy = session.mode === 'study';
    const canRevealInterpretations = isCompleted || isStudy;

    // Selective anamnesis
    const anamnesisCategories = Object.entries(caseItem.anamnesis)
      .filter(([k]) => !['quickQuestions', 'qaBank'].includes(k))
      .map(([key, item]) => {
        const revealed = isStudy || (session.revealedAnamnesis || []).includes(key);
        return {
          key,
          label: item.label,
          revealed,
          finding: revealed ? item.finding : null,
        };
      });

    // Selective physical exam
    const vitals = (isStudy || session.vitalsRequested) ? caseItem.physicalExam.vitals : null;
    const physicalManeuvers = Object.entries(caseItem.physicalExam.maneuvers).map(([key, item]) => {
      const revealed = isStudy || (session.revealedPhysical || []).includes(key);
      return {
        key,
        label: item.label,
        revealed,
        finding: revealed ? item.finding : null,
      };
    });

    // Selective complementary exams
    const orderedIds = new Set((session.orderedExams || []).map((o) => o.examId));
    const examsCatalog = caseItem.exams.map((ex) => {
      const ordered = orderedIds.has(ex.id);
      const orderMeta = (session.orderedExams || []).find((o) => o.examId === ex.id);
      return {
        id: ex.id,
        name: ex.name,
        category: ex.category,
        purpose: ex.purpose,
        cost: ex.cost,
        ordered,
        orderedAt: orderMeta?.orderedAt || null,
        result: ordered ? ex.result : null,
        referenceValue: ordered ? ex.referenceValue : null,
        altered: ordered ? ex.altered : null,
        interpretation: (ordered && canRevealInterpretations) || isCompleted ? ex.interpretation : null,
        appropriateness: isCompleted ? ex.appropriateness : null,
      };
    });

    const totalExamCost = (session.orderedExams || []).reduce((sum, item) => sum + (Number(item.cost) || 0), 0);

    return {
      session: {
        id: session.id,
        caseId: session.caseId,
        mode: session.mode,
        status: session.status,
        currentStage: session.currentStage,
        unlockedStage: isStudy ? 8 : session.unlockedStage,
        vitalsRequested: isStudy || Boolean(session.vitalsRequested),
        revealedAnamnesis: isStudy ? anamnesisCategories.map((c) => c.key) : (session.revealedAnamnesis || []),
        revealedPhysical: isStudy ? physicalManeuvers.map((m) => m.key) : (session.revealedPhysical || []),
        customQuestions: session.customQuestions || [],
        orderedExams: session.orderedExams || [],
        totalExamCost,
        responses: session.responses || {},
        tutorMessages: session.tutorMessages || [],
        timerTotalSeconds: session.timerTotalSeconds || 0,
        timerRemainingSeconds: session.timerRemainingSeconds || 0,
        timerPaused: Boolean(session.timerPaused),
        startedAt: session.startedAt,
        updatedAt: session.updatedAt,
        completedAt: session.completedAt || null,
        evaluation: isCompleted ? session.evaluation : null,
        feedback: isCompleted ? session.feedback : null,
      },
      caseData: {
        id: caseItem.id,
        code: caseItem.code,
        title: caseItem.title,
        specialty: caseItem.specialty,
        difficulty: caseItem.difficulty,
        estimatedMinutes: caseItem.estimatedMinutes,
        challengeMinutes: caseItem.challengeMinutes,
        summary: caseItem.summary,
        weights: caseItem.weights || DEFAULT_WEIGHTS,
        presentation: caseItem.presentation,
        anamnesisCategories,
        quickQuestions: caseItem.anamnesis.quickQuestions || [],
        vitals,
        physicalManeuvers,
        examsCatalog,
        suggestedHypotheses: caseItem.hypotheses.suggestedOptions || [],
        references: (isCompleted || isStudy) ? caseItem.references : [],
        // Only reveal reference diagnosis & expected treatment AFTER completion!
        referenceSolution: isCompleted
          ? {
              diagnosis: caseItem.diagnosis.referenceDiagnosis,
              justificationCriteria: caseItem.diagnosis.justificationCriteria,
              expectedDifferentials: caseItem.hypotheses.expectedDifferentials,
              reasoningPoints: caseItem.hypotheses.reasoningPoints,
              treatment: caseItem.treatment,
              references: caseItem.references,
            }
          : null,
      },
    };
  }

  startOrResumeSession(userId, { caseId, mode = 'simulation', challengeMinutes = null, forceNew = false } = {}) {
    const caseItem = findCase(caseId);
    if (!caseItem) {
      const err = new Error('Caso clínico não encontrado.');
      err.status = 404;
      throw err;
    }

    const validModes = new Set(['study', 'simulation', 'challenge']);
    const cleanMode = validModes.has(mode) ? mode : 'simulation';

    const store = this._readStore();
    const bucket = this._getUserBucket(store, userId);

    if (!forceNew) {
      const existing = Object.values(bucket.sessions).find(
        (s) => s.caseId === caseItem.id && s.status === 'in_progress' && (!mode || s.mode === cleanMode)
      );
      if (existing) {
        return this._buildSessionView(existing, caseItem);
      }
    }

    const configuredMinutes = cleanMode === 'challenge'
      ? Math.max(15, Math.min(25, Number(challengeMinutes) || caseItem.challengeMinutes || 20))
      : 0;

    const now = new Date().toISOString();
    const sessionId = crypto.randomUUID();
    const session = {
      id: sessionId,
      userId: normalizeUserId(userId),
      caseId: caseItem.id,
      mode: cleanMode,
      status: 'in_progress',
      currentStage: 1,
      unlockedStage: cleanMode === 'study' ? 8 : 1,
      vitalsRequested: cleanMode === 'study',
      revealedAnamnesis: cleanMode === 'study'
        ? Object.keys(caseItem.anamnesis).filter((k) => !['quickQuestions', 'qaBank'].includes(k))
        : [],
      revealedPhysical: cleanMode === 'study'
        ? Object.keys(caseItem.physicalExam.maneuvers)
        : [],
      customQuestions: [],
      orderedExams: [],
      responses: {
        anamnesisNotes: '',
        examInterpretationNotes: '',
        hypotheses: { primary: '', selectedOptions: [], justification: '', differentials: '' },
        diagnosis: { finalDiagnosis: '', justification: '' },
        treatment: {
          condutaInicial: '',
          farmacologico: '',
          naoFarmacologico: '',
          monitorizacao: '',
          encaminhamento: '',
          acompanhamento: '',
        },
      },
      tutorMessages: [],
      timerTotalSeconds: configuredMinutes * 60,
      timerRemainingSeconds: configuredMinutes * 60,
      timerPaused: false,
      startedAt: now,
      updatedAt: now,
      completedAt: null,
      evaluation: null,
      feedback: null,
    };

    bucket.sessions[sessionId] = session;
    this._writeStore(store);
    return this._buildSessionView(session, caseItem);
  }

  listUserSessions(userId) {
    const store = this._readStore();
    const bucket = this._getUserBucket(store, userId);

    const sessions = Object.values(bucket.sessions || {})
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
      .map((s) => {
        const caseItem = findCase(s.caseId);
        return {
          id: s.id,
          caseId: s.caseId,
          caseCode: caseItem?.code || s.caseId,
          title: caseItem?.title || 'Caso Clínico',
          specialty: caseItem?.specialty || 'Geral',
          difficulty: caseItem?.difficulty || 'Intermédio',
          mode: s.mode,
          status: s.status,
          currentStage: s.currentStage,
          overallScore: s.evaluation?.overallScore ?? null,
          performanceTier: s.evaluation?.performanceTier || null,
          examsOrderedCount: (s.orderedExams || []).length,
          totalExamCost: (s.orderedExams || []).reduce((sum, e) => sum + (Number(e.cost) || 0), 0),
          startedAt: s.startedAt,
          updatedAt: s.updatedAt,
          completedAt: s.completedAt,
        };
      });

    return {
      summary: this._summarizeUser(bucket),
      sessions,
    };
  }

  getSessionState(userId, sessionId) {
    const store = this._readStore();
    const bucket = this._getUserBucket(store, userId);
    const session = bucket.sessions?.[sessionId];
    if (!session) {
      const err = new Error('Sessão de simulação não encontrada.');
      err.status = 404;
      throw err;
    }
    const caseItem = findCase(session.caseId);
    if (!caseItem) {
      const err = new Error('Caso associado não encontrado.');
      err.status = 404;
      throw err;
    }
    return this._buildSessionView(session, caseItem);
  }

  async investigate(userId, sessionId, payload = {}) {
    const store = this._readStore();
    const bucket = this._getUserBucket(store, userId);
    const session = bucket.sessions?.[sessionId];
    if (!session) {
      const err = new Error('Sessão não encontrada.');
      err.status = 404;
      throw err;
    }
    const caseItem = findCase(session.caseId);
    const type = String(payload.type || '').trim();

    if (type === 'anamnesis') {
      const category = String(payload.category || '').trim();
      const item = caseItem.anamnesis?.[category];
      if (!item || category === 'quickQuestions' || category === 'qaBank') {
        const err = new Error('Categoria de anamnese inválida.');
        err.status = 400;
        throw err;
      }
      session.revealedAnamnesis ||= [];
      if (!session.revealedAnamnesis.includes(category)) {
        session.revealedAnamnesis.push(category);
      }
      session.updatedAt = new Date().toISOString();
      this._writeStore(store);
      return this._buildSessionView(session, caseItem);
    }

    if (type === 'vitals') {
      session.vitalsRequested = true;
      session.updatedAt = new Date().toISOString();
      this._writeStore(store);
      return this._buildSessionView(session, caseItem);
    }

    if (type === 'physical') {
      const maneuver = String(payload.maneuver || '').trim();
      const item = caseItem.physicalExam?.maneuvers?.[maneuver];
      if (!item) {
        const err = new Error('Manobra de exame físico inválida.');
        err.status = 400;
        throw err;
      }
      session.revealedPhysical ||= [];
      if (!session.revealedPhysical.includes(maneuver)) {
        session.revealedPhysical.push(maneuver);
      }
      session.updatedAt = new Date().toISOString();
      this._writeStore(store);
      return this._buildSessionView(session, caseItem);
    }

    if (type === 'question') {
      const question = String(payload.question || '').trim();
      if (!question) {
        const err = new Error('Escreva uma pergunta para o paciente.');
        err.status = 400;
        throw err;
      }
      const normQ = stripAccents(question);
      const bankMatch = (caseItem.anamnesis.qaBank || []).find((entry) =>
        (entry.keywords || []).some((kw) => normQ.includes(stripAccents(kw)))
      );

      let answer = bankMatch?.answer || '';
      if (!answer) {
        const safeFacts = [
          `Queixa principal: ${caseItem.presentation.chiefComplaint}`,
          `HDA: ${caseItem.anamnesis.hda.finding}`,
          `Antecedentes: ${caseItem.anamnesis.antecedentesPessoais.finding}`,
          `Medicação: ${caseItem.anamnesis.medicacao.finding}`,
          `Sintomas associados: ${caseItem.anamnesis.sintomasAssociados.finding}`,
        ].join('\n');

        let aiAnswer = null;
        try {
          aiAnswer = await modelGateway.generate(question, {
            agentName: 'Paciente Simulado CRIZA',
            systemPrompt:
              'És o paciente numa simulação médica em Português de Portugal. Responde na primeira pessoa com simplicidade, baseando-te EXCLUSIVAMENTE nos factos clínicos abaixo. ' +
              'Se a pergunta pedir algo não descrito abaixo, responde de forma realista que não notaste esse sintoma ou não sabes precisar. NUNCA menciones diagnósticos médicos, sinais vitais nem resultados de exames.\n\n' +
              safeFacts,
            temperature: 0.2,
          });
        } catch {
          aiAnswer = null;
        }
        answer = aiAnswer?.trim() || 'Não notei outras alterações além do que já lhe contei até agora, doutor(a).';
      }

      session.customQuestions ||= [];
      session.customQuestions.push({
        id: crypto.randomUUID(),
        question,
        answer,
        askedAt: new Date().toISOString(),
      });
      session.updatedAt = new Date().toISOString();
      this._writeStore(store);
      return this._buildSessionView(session, caseItem);
    }

    const err = new Error('Tipo de investigação inválido.');
    err.status = 400;
    throw err;
  }

  orderExam(userId, sessionId, examId) {
    const store = this._readStore();
    const bucket = this._getUserBucket(store, userId);
    const session = bucket.sessions?.[sessionId];
    if (!session) {
      const err = new Error('Sessão não encontrada.');
      err.status = 404;
      throw err;
    }
    const caseItem = findCase(session.caseId);
    const exam = caseItem.exams.find((item) => item.id === String(examId || '').trim());
    if (!exam) {
      const err = new Error('Exame complementar não encontrado.');
      err.status = 404;
      throw err;
    }

    session.orderedExams ||= [];
    if (!session.orderedExams.some((item) => item.examId === exam.id)) {
      session.orderedExams.push({
        examId: exam.id,
        name: exam.name,
        category: exam.category,
        cost: exam.cost,
        appropriateness: exam.appropriateness,
        orderedAt: new Date().toISOString(),
      });
    }
    session.updatedAt = new Date().toISOString();
    this._writeStore(store);
    return this._buildSessionView(session, caseItem);
  }

  updateStage(userId, sessionId, payload = {}) {
    const store = this._readStore();
    const bucket = this._getUserBucket(store, userId);
    const session = bucket.sessions?.[sessionId];
    if (!session) {
      const err = new Error('Sessão não encontrada.');
      err.status = 404;
      throw err;
    }
    const caseItem = findCase(session.caseId);

    if (payload.responses && typeof payload.responses === 'object') {
      session.responses = {
        ...session.responses,
        ...payload.responses,
        hypotheses: {
          ...(session.responses?.hypotheses || {}),
          ...(payload.responses.hypotheses || {}),
        },
        diagnosis: {
          ...(session.responses?.diagnosis || {}),
          ...(payload.responses.diagnosis || {}),
        },
        treatment: {
          ...(session.responses?.treatment || {}),
          ...(payload.responses.treatment || {}),
        },
      };
    }

    if (typeof payload.timerRemainingSeconds === 'number' && session.mode === 'challenge') {
      session.timerRemainingSeconds = Math.max(0, Math.round(payload.timerRemainingSeconds));
    }
    if (typeof payload.timerPaused === 'boolean' && session.mode === 'challenge') {
      session.timerPaused = payload.timerPaused;
    }

    if (typeof payload.nextStage === 'number') {
      const requested = Math.max(1, Math.min(8, Math.round(payload.nextStage)));
      if (session.mode === 'study' || session.status === 'completed') {
        session.currentStage = requested;
      } else {
        // Progressive simulation: can revisit any unlocked stage or advance one step up to Stage 7 (Stage 8 via finalize)
        const maxAllowed = Math.min(7, Math.max(session.unlockedStage || 1, session.currentStage) + 1);
        if (requested <= maxAllowed) {
          session.currentStage = requested;
          session.unlockedStage = Math.max(session.unlockedStage || 1, requested);
        }
      }
    }

    session.updatedAt = new Date().toISOString();
    this._writeStore(store);
    return this._buildSessionView(session, caseItem);
  }

  async askTutor(userId, sessionId, payload = {}) {
    const store = this._readStore();
    const bucket = this._getUserBucket(store, userId);
    const session = bucket.sessions?.[sessionId];
    if (!session) {
      const err = new Error('Sessão não encontrada.');
      err.status = 404;
      throw err;
    }
    const caseItem = findCase(session.caseId);
    const message = String(payload.message || '').trim();
    if (!message) {
      const err = new Error('Escreva uma dúvida para o tutor.');
      err.status = 400;
      throw err;
    }

    const stageNum = Number(session.currentStage || 1);
    const requestedAgent = String(payload.targetAgent || '').trim();
    const specialistKey = SPECIALISTS[requestedAgent]
      ? requestedAgent
      : (STAGE_SPECIALIST_MAP[stageNum] || 'clinical_reasoning');

    // Collect ONLY already-unlocked facts to prevent premature leaks
    const disclosedAnamnesis = Object.entries(caseItem.anamnesis)
      .filter(([key]) => (session.mode === 'study' || (session.revealedAnamnesis || []).includes(key)) && !['quickQuestions', 'qaBank'].includes(key))
      .map(([, val]) => `- ${val.label}: ${val.finding}`)
      .join('\n');

    const disclosedVitals = (session.mode === 'study' || session.vitalsRequested)
      ? caseItem.physicalExam.vitals.map((v) => `${v.label}: ${v.value}`).join(' | ')
      : 'Ainda não solicitados pelo estudante.';

    const disclosedPhysical = Object.entries(caseItem.physicalExam.maneuvers)
      .filter(([key]) => session.mode === 'study' || (session.revealedPhysical || []).includes(key))
      .map(([, val]) => `- ${val.label}: ${val.finding}`)
      .join('\n');

    const disclosedExams = (session.orderedExams || [])
      .map((ord) => {
        const full = caseItem.exams.find((e) => e.id === ord.examId);
        return full ? `- ${full.name}: ${full.result} (Ref: ${full.referenceValue})` : '';
      })
      .filter(Boolean)
      .join('\n');

    const leakRule = session.status === 'completed'
      ? 'O caso já foi concluído; podes discutir livremente o diagnóstico final, erros e conduta de referência.'
      : session.mode === 'study'
        ? 'O estudante está no Modo de Estudo: orienta passo a passo o raciocínio clínico e ajuda a interpretar achados já descobertos, evitando dar imediatamente a resposta pronta sem explicar os porquês.'
        : 'REGRA ESTRITA ANTI-FUGA: O estudante está em simulação ativa. NUNCA reveles o diagnóstico final, NUNCA entregues a lista de respostas nem inventes sinais vitais ou resultados de exames que ainda não foram pedidos.';

    const contextPayload = {
      simulacao_caso: `${caseItem.code} — ${caseItem.specialty} (${caseItem.difficulty})`,
      etapa_atual: `Etapa ${stageNum} de 8`,
      modalidade: session.mode,
      paciente_inicial: `${caseItem.presentation.age} anos, ${caseItem.presentation.sex} — ${caseItem.presentation.chiefComplaint}`,
      anamnese_descoberta: disclosedAnamnesis || 'Nenhuma categoria investigada ainda.',
      sinais_vitais: disclosedVitals,
      exame_fisico_descoberto: disclosedPhysical || 'Nenhuma manobra realizada ainda.',
      exames_solicitados: disclosedExams || 'Nenhum exame complementar pedido ainda.',
      regra_tutoria: leakRule,
    };

    const result = await runMultiAgent({
      query: message,
      sessionId: `clinical-${session.id}`,
      targetAgent: specialistKey,
      context: contextPayload,
    });

    const replyContent = String(result?.response || '').trim();
    if (!replyContent) {
      throw new Error('O Tutor Clínico não obteve uma resposta válida do modelo Gemini.');
    }

    const entryUser = {
      id: crypto.randomUUID(),
      role: 'user',
      content: message,
      stage: stageNum,
      createdAt: new Date().toISOString(),
    };
    const entryAi = {
      id: crypto.randomUUID(),
      role: 'assistant',
      agentKey: specialistKey,
      agentName: SPECIALISTS[specialistKey]?.displayName || 'Tutor Clínico',
      content: replyContent,
      sources: result?.knowledge_sources || [],
      stage: stageNum,
      createdAt: new Date().toISOString(),
    };

    session.tutorMessages ||= [];
    session.tutorMessages.push(entryUser, entryAi);
    session.updatedAt = new Date().toISOString();
    this._writeStore(store);

    return {
      ...this._buildSessionView(session, caseItem),
      latestMessage: entryAi,
    };
  }

  _scoreTextCoverage(text, keywords = []) {
    const norm = stripAccents(text);
    if (!norm) return { ratio: 0, matched: [], missed: [...keywords] };
    const matched = [];
    const missed = [];
    for (const kw of keywords) {
      const cleanKw = stripAccents(kw);
      if (cleanKw && norm.includes(cleanKw)) matched.push(kw);
      else missed.push(kw);
    }
    const ratio = keywords.length ? matched.length / keywords.length : 0;
    return { ratio, matched, missed };
  }

  _evaluateSessionObjective(session, caseItem) {
    const weights = caseItem.weights || DEFAULT_WEIGHTS;

    // 1. Anamnesis (15%)
    const anamnesisEntries = Object.entries(caseItem.anamnesis).filter(([k]) => !['quickQuestions', 'qaBank'].includes(k));
    const essentialAnamnesis = anamnesisEntries.filter(([, v]) => v.pertinence === 'essential').map(([k]) => k);
    const revealedAnamnesis = new Set(session.mode === 'study' ? anamnesisEntries.map(([k]) => k) : (session.revealedAnamnesis || []));
    const essentialAnamnesisHit = essentialAnamnesis.filter((k) => revealedAnamnesis.has(k)).length;
    const totalAnamnesisHit = anamnesisEntries.filter(([k]) => revealedAnamnesis.has(k)).length;
    const customQBonus = Math.min(10, (session.customQuestions || []).length * 5);
    const anamnesisScore = clamp(
      (essentialAnamnesis.length ? (essentialAnamnesisHit / essentialAnamnesis.length) * 75 : 75) +
      (anamnesisEntries.length ? (totalAnamnesisHit / anamnesisEntries.length) * 15 : 15) +
      customQBonus
    );

    // 2. Physical Exam (15%)
    const maneuverEntries = Object.entries(caseItem.physicalExam.maneuvers);
    const essentialManeuvers = maneuverEntries.filter(([, v]) => v.pertinence === 'essential').map(([k]) => k);
    const revealedPhysical = new Set(session.mode === 'study' ? maneuverEntries.map(([k]) => k) : (session.revealedPhysical || []));
    const vitalsOk = session.mode === 'study' || Boolean(session.vitalsRequested);
    const essentialPhysicalHit = essentialManeuvers.filter((k) => revealedPhysical.has(k)).length;
    const totalPhysicalHit = maneuverEntries.filter(([k]) => revealedPhysical.has(k)).length;
    const physicalScore = clamp(
      (vitalsOk ? 35 : 0) +
      (essentialManeuvers.length ? (essentialPhysicalHit / essentialManeuvers.length) * 50 : 50) +
      (maneuverEntries.length ? (totalPhysicalHit / maneuverEntries.length) * 15 : 15)
    );

    // 3. Exam Selection (15%)
    const orderedIds = new Set((session.orderedExams || []).map((o) => o.examId));
    const essentialExams = caseItem.exams.filter((e) => e.appropriateness === 'essential');
    const usefulExams = caseItem.exams.filter((e) => e.appropriateness === 'useful');
    const unnecessaryExamsOrdered = caseItem.exams.filter((e) => e.appropriateness === 'unnecessary' && orderedIds.has(e.id));
    const missedEssentialExams = essentialExams.filter((e) => !orderedIds.has(e.id));
    const hitEssentialExams = essentialExams.filter((e) => orderedIds.has(e.id));
    const hitUsefulExams = usefulExams.filter((e) => orderedIds.has(e.id));

    const essentialRatio = essentialExams.length ? hitEssentialExams.length / essentialExams.length : 1;
    const usefulRatio = usefulExams.length ? Math.min(1, hitUsefulExams.length / Math.max(1, Math.ceil(usefulExams.length * 0.5))) : 1;
    const unnecessaryPenalty = Math.min(45, unnecessaryExamsOrdered.length * 12);
    const examScore = clamp(essentialRatio * 82 + usefulRatio * 18 - unnecessaryPenalty);

    // 4. Clinical Reasoning (25%)
    const hyp = session.responses?.hypotheses || {};
    const hypText = `${hyp.primary || ''} ${(hyp.selectedOptions || []).join(' ')} ${hyp.justification || ''} ${hyp.differentials || ''}`;
    const diagJustText = `${session.responses?.diagnosis?.justification || ''}`;
    const reasoningCombined = `${hypText} ${diagJustText} ${session.responses?.anamnesisNotes || ''} ${session.responses?.examInterpretationNotes || ''}`;

    const refDiagMatchedInHyp = this._scoreTextCoverage(hypText, caseItem.diagnosis.aliases).ratio > 0;
    const diffWords = caseItem.hypotheses.expectedDifferentials
      .flatMap((d) => stripAccents(d).split(/\s+/).filter((w) => w.length > 4))
      .slice(0, 8);
    const diffMatch = this._scoreTextCoverage(hyp.differentials || hypText, diffWords);
    const justLengthScore = Math.min(35, Math.floor(reasoningCombined.trim().length / 7));
    const reasoningScore = clamp(
      (refDiagMatchedInHyp ? 35 : (hyp.primary?.trim() ? 15 : 0)) +
      (diffMatch.ratio * 30) +
      justLengthScore
    );

    // 5. Final Diagnosis (20%)
    const finalDiagInput = String(session.responses?.diagnosis?.finalDiagnosis || '');
    const diagCoverage = this._scoreTextCoverage(finalDiagInput, caseItem.diagnosis.aliases);
    const diagHit = diagCoverage.ratio > 0;
    const diagJustificationOk = String(session.responses?.diagnosis?.justification || '').trim().length >= 25;
    const diagnosisScore = clamp(
      (diagHit ? 78 : (finalDiagInput.trim() ? 22 : 0)) +
      (diagHit && diagJustificationOk ? 22 : (diagJustificationOk ? 12 : 0))
    );

    // 6. Therapeutic Plan (10%)
    const tx = session.responses?.treatment || {};
    const txFields = [
      tx.condutaInicial,
      tx.farmacologico,
      tx.naoFarmacologico,
      tx.monitorizacao,
      tx.encaminhamento,
      tx.acompanhamento,
    ];
    const filledFieldsCount = txFields.filter((f) => String(f || '').trim().length >= 8).length;
    const txCombined = txFields.join(' ');
    const txKeywordCoverage = this._scoreTextCoverage(txCombined, caseItem.treatment.keywords || []);
    const treatmentScore = clamp(
      (filledFieldsCount / 6) * 40 +
      Math.min(1, txKeywordCoverage.ratio * 1.8) * 60
    );

    // Weighted overall score
    const totalWeight =
      (weights.anamnesis || 15) +
      (weights.physicalExam || 15) +
      (weights.examSelection || 15) +
      (weights.clinicalReasoning || 25) +
      (weights.diagnosis || 20) +
      (weights.treatmentPlan || 10);

    const overallScore = clamp(
      (
        anamnesisScore * (weights.anamnesis || 15) +
        physicalScore * (weights.physicalExam || 15) +
        examScore * (weights.examSelection || 15) +
        reasoningScore * (weights.clinicalReasoning || 25) +
        diagnosisScore * (weights.diagnosis || 20) +
        treatmentScore * (weights.treatmentPlan || 10)
      ) / (totalWeight || 100)
    );

    let performanceTier = 'Necessita Revisão';
    if (overallScore >= 85) performanceTier = 'Excelência Clínica';
    else if (overallScore >= 70) performanceTier = 'Competente';
    else if (overallScore >= 50) performanceTier = 'Em Evolução';

    const correctDecisions = [];
    const incorrectDecisions = [];

    if (anamnesisScore >= 75) correctDecisions.push('Anamnese dirigida completa nas categorias essenciais.');
    else incorrectDecisions.push('Anamnese incompleta: faltou investigar categorias clínicas prioritárias (HDA, antecedentes ou medicação/alergias).');

    if (vitalsOk && physicalScore >= 75) correctDecisions.push('Avaliação adequada dos sinais vitais e manobras físicas dirigidas.');
    else incorrectDecisions.push('Exame físico insuficiente ou sinais vitais não solicitados de forma sistemática.');

    if (hitEssentialExams.length === essentialExams.length && unnecessaryExamsOrdered.length === 0) {
      correctDecisions.push('Excelente gestão de recursos: solicitou todos os exames essenciais sem pedidos desnecessários.');
    } else {
      if (hitEssentialExams.length > 0) {
        correctDecisions.push(`Exames essenciais solicitados corretamente: ${hitEssentialExams.map((e) => e.name).join(', ')}.`);
      }
      if (missedEssentialExams.length > 0) {
        incorrectDecisions.push(`Exames essenciais omitidos: ${missedEssentialExams.map((e) => e.name).join(', ')}.`);
      }
      if (unnecessaryExamsOrdered.length > 0) {
        incorrectDecisions.push(`Exames desnecessários ou contraindicados pedidos: ${unnecessaryExamsOrdered.map((e) => e.name).join(', ')}.`);
      }
    }

    if (diagHit) correctDecisions.push('Diagnóstico final alinhado com a patologia de referência.');
    else incorrectDecisions.push(`Diagnóstico final divergente ou incompleto face à referência (${caseItem.diagnosis.referenceDiagnosis}).`);

    if (treatmentScore >= 65) correctDecisions.push('Plano terapêutico contemplou condutas centrais e prioridades clínicas.');
    else incorrectDecisions.push('Plano terapêutico omitiu medidas farmacológicas, de segurança ou de monitorização fundamentais.');

    return {
      overallScore,
      performanceTier,
      weights,
      pillarScores: {
        anamnesis: anamnesisScore,
        physicalExam: physicalScore,
        examSelection: examScore,
        clinicalReasoning: reasoningScore,
        diagnosis: diagnosisScore,
        treatmentPlan: treatmentScore,
      },
      correctDecisions,
      incorrectDecisions,
      missedEssentialExams: missedEssentialExams.map((e) => ({ id: e.id, name: e.name, purpose: e.purpose })),
      unnecessaryExams: unnecessaryExamsOrdered.map((e) => ({ id: e.id, name: e.name, cost: e.cost, interpretation: e.interpretation })),
      totalExamCost: (session.orderedExams || []).reduce((sum, item) => sum + (Number(item.cost) || 0), 0),
    };
  }

  async finalizeSession(userId, sessionId, payload = {}) {
    const store = this._readStore();
    const bucket = this._getUserBucket(store, userId);
    const session = bucket.sessions?.[sessionId];
    if (!session) {
      const err = new Error('Sessão não encontrada.');
      err.status = 404;
      throw err;
    }
    const caseItem = findCase(session.caseId);

    if (payload.responses && typeof payload.responses === 'object') {
      session.responses = {
        ...session.responses,
        ...payload.responses,
        hypotheses: {
          ...(session.responses?.hypotheses || {}),
          ...(payload.responses.hypotheses || {}),
        },
        diagnosis: {
          ...(session.responses?.diagnosis || {}),
          ...(payload.responses.diagnosis || {}),
        },
        treatment: {
          ...(session.responses?.treatment || {}),
          ...(payload.responses.treatment || {}),
        },
      };
    }

    if (typeof payload.timerRemainingSeconds === 'number' && session.mode === 'challenge') {
      session.timerRemainingSeconds = Math.max(0, Math.round(payload.timerRemainingSeconds));
      session.timerPaused = true;
    }

    const evaluation = this._evaluateSessionObjective(session, caseItem);

    // Generate structured pedagogical multi-agent feedback via existing CRIZA agents
    const feedbackPrompt =
      `Avalia o desempenho educativo de um estudante de Medicina no caso "${caseItem.title}" (${caseItem.specialty}, ${caseItem.difficulty}).\n\n` +
      `Pontuação objetiva: ${evaluation.overallScore}% (${evaluation.performanceTier}).\n` +
      `Notas por pilar: Anamnese ${evaluation.pillarScores.anamnesis}%, Exame Físico ${evaluation.pillarScores.physicalExam}%, Seleção de Exames ${evaluation.pillarScores.examSelection}%, Raciocínio ${evaluation.pillarScores.clinicalReasoning}%, Diagnóstico ${evaluation.pillarScores.diagnosis}%, Terapêutica ${evaluation.pillarScores.treatmentPlan}%.\n` +
      `Diagnóstico submetido pelo estudante: "${session.responses?.diagnosis?.finalDiagnosis || 'Não preenchido'}".\n` +
      `Justificação submetida: "${session.responses?.diagnosis?.justification || 'Não preenchida'}".\n` +
      `Diagnóstico de referência: "${caseItem.diagnosis.referenceDiagnosis}".\n` +
      `Conduta de referência resumida: "${caseItem.treatment.condutaInicial} ${caseItem.treatment.farmacologico}".\n` +
      `Exames essenciais omitidos: ${evaluation.missedEssentialExams.map((e) => e.name).join(', ') || 'Nenhum'}.\n` +
      `Exames desnecessários pedidos: ${evaluation.unnecessaryExams.map((e) => e.name).join(', ') || 'Nenhum'}.\n\n` +
      'Fornece uma análise formativa concisa em Português de Portugal (Markdown limpo) com: 1) Pontos fortes, 2) Explicação clara dos erros/omissões clínicas e 3) Três recomendações práticas de estudo.';

    let agentNarrative = '';
    let collaborators = ['Raciocínio Clínico', 'Tutor Médico'];
    try {
      const multiRes = await runMultiAgent({
        query: feedbackPrompt,
        sessionId: `clinical-eval-${session.id}`,
        targetAgent: 'clinical_reasoning',
        context: { modo_avaliacao: session.mode, caso_id: caseItem.id },
      });
      agentNarrative = multiRes?.response || '';
      if (multiRes?.knowledge_sources?.length) {
        collaborators = ['Raciocínio Clínico', ...multiRes.knowledge_sources];
      }
    } catch {
      agentNarrative = '';
    }

    if (!agentNarrative) {
      agentNarrative =
        `### Síntese Pedagógica (${evaluation.performanceTier})\n\n` +
        `**Pontos positivos:** ${evaluation.correctDecisions.join(' ') || 'Concluiu o percurso clínico até ao relatório final.'}\n\n` +
        `**Pontos a consolidar:** ${evaluation.incorrectDecisions.join(' ') || 'Manteve boa coerência clínica em todas as etapas.'}\n\n` +
        `**Foco de estudo recomendado:** Rever ${caseItem.diagnosis.referenceDiagnosis}, critérios de indicação racional de exames e prioridades terapêuticas segundo ${caseItem.references[0] || 'diretrizes clínicas atuais'}.`;
    }

    const studyRecommendations = [
      `Rever critérios diagnósticos e sinais de alarme de ${caseItem.diagnosis.referenceDiagnosis}`,
      ...(evaluation.missedEssentialExams.length
        ? [`Priorizar na abordagem inicial: ${evaluation.missedEssentialExams.map((e) => e.name).join(', ')}`]
        : []),
      ...(evaluation.unnecessaryExams.length
        ? [`Evitar pedidos sem impacto na conduta imediata (${evaluation.unnecessaryExams.map((e) => e.name).join(', ')})`]
        : []),
      `Consultar referência: ${caseItem.references[0] || caseItem.specialty}`,
    ];

    session.status = 'completed';
    session.currentStage = 8;
    session.unlockedStage = 8;
    session.completedAt = session.completedAt || new Date().toISOString();
    session.updatedAt = new Date().toISOString();
    session.evaluation = evaluation;
    session.feedback = {
      agent: 'clinical_reasoning',
      agentDisplayName: 'Coordenador Clínico & Raciocínio Clínico',
      collaborators,
      narrative: agentNarrative,
      studyRecommendations,
      disclaimer: 'Simulação académica para treino de raciocínio médico. Não substitui protocolos hospitalares nem supervisão clínica real.',
    };

    this._writeStore(store);
    return this._buildSessionView(session, caseItem);
  }

  getPerformanceOverview(userId) {
    const store = this._readStore();
    const bucket = this._getUserBucket(store, userId);
    const summary = this._summarizeUser(bucket);
    const completed = Object.values(bucket.sessions || {}).filter((s) => s.status === 'completed' && s.evaluation);

    const pillarTotals = {
      anamnesis: 0,
      physicalExam: 0,
      examSelection: 0,
      clinicalReasoning: 0,
      diagnosis: 0,
      treatmentPlan: 0,
    };

    const bySpecialty = {};
    for (const s of completed) {
      const caseItem = findCase(s.caseId);
      const spec = caseItem?.specialty || 'Geral';
      const ps = s.evaluation.pillarScores || {};
      for (const k of Object.keys(pillarTotals)) {
        pillarTotals[k] += Number(ps[k] || 0);
      }
      if (!bySpecialty[spec]) bySpecialty[spec] = { specialty: spec, count: 0, totalScore: 0, bestScore: 0 };
      bySpecialty[spec].count += 1;
      bySpecialty[spec].totalScore += Number(s.evaluation.overallScore || 0);
      bySpecialty[spec].bestScore = Math.max(bySpecialty[spec].bestScore, Number(s.evaluation.overallScore || 0));
    }

    const pillarAverages = Object.fromEntries(
      Object.entries(pillarTotals).map(([k, val]) => [k, completed.length ? Math.round(val / completed.length) : 0])
    );

    const specialtyStats = CLINICAL_SPECIALTIES.map((spec) => {
      const totalInBank = CLINICAL_CASES_BANK.filter((c) => c.specialty === spec).length;
      const entry = bySpecialty[spec];
      return {
        specialty: spec,
        totalCases: totalInBank,
        completedCount: entry?.count || 0,
        averageScore: entry ? Math.round(entry.totalScore / entry.count) : null,
        bestScore: entry?.bestScore ?? null,
      };
    });

    const recentEvaluations = completed
      .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')))
      .slice(0, 8)
      .map((s) => {
        const c = findCase(s.caseId);
        return {
          sessionId: s.id,
          caseId: s.caseId,
          caseCode: c?.code || s.caseId,
          title: c?.title || 'Caso Clínico',
          specialty: c?.specialty || '',
          mode: s.mode,
          overallScore: s.evaluation.overallScore,
          performanceTier: s.evaluation.performanceTier,
          completedAt: s.completedAt,
        };
      });

    return {
      summary,
      totalEvaluations: completed.length,
      pillarAverages,
      specialtyStats,
      recentEvaluations,
    };
  }

  toggleBookmark(userId, caseId) {
    const caseItem = findCase(caseId);
    if (!caseItem) {
      const err = new Error('Caso clínico não encontrado.');
      err.status = 404;
      throw err;
    }
    const store = this._readStore();
    const bucket = this._getUserBucket(store, userId);
    const idx = bucket.bookmarks.indexOf(caseItem.id);
    let bookmarked = false;
    if (idx >= 0) {
      bucket.bookmarks.splice(idx, 1);
      bookmarked = false;
    } else {
      bucket.bookmarks.push(caseItem.id);
      bookmarked = true;
    }
    this._writeStore(store);
    return { caseId: caseItem.id, bookmarked, bookmarksCount: bucket.bookmarks.length };
  }
}

export const clinicalService = new ClinicalSimulationService();
