function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderBasicMarkdown(text) {
  const safe = escapeHtml(text || '');
  return safe
    .replace(/^###\s+(.+)$/gm, '<h4>$1</h4>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/gs, '<ul>$1</ul>')
    .replace(/\n{2,}/g, '</p><p>')
    .replace(/\n/g, '<br />');
}

const MODE_LABELS = {
  study: 'Modo de Estudo',
  simulation: 'Modo de Simulação',
  challenge: 'Modo de Desafio',
};

const STAGE_DEFS = [
  { num: 1, label: 'Paciente' },
  { num: 2, label: 'Anamnese' },
  { num: 3, label: 'Exame Físico' },
  { num: 4, label: 'Exames' },
  { num: 5, label: 'Hipóteses' },
  { num: 6, label: 'Diagnóstico' },
  { num: 7, label: 'Terapêutica' },
  { num: 8, label: 'Avaliação' },
];

export function formatTimerSeconds(totalSeconds) {
  const sec = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatAgeLabel(age) {
  const num = Number(age);
  if (!Number.isFinite(num)) return '';
  if (num < 1) return `${Math.max(1, Math.round(num * 12))} meses`;
  return `${num} anos`;
}

function renderStageContent(sessionState) {
  const { session, caseData } = sessionState;
  const stage = session.currentStage;
  const isCompleted = session.status === 'completed';
  const isStudy = session.mode === 'study';
  const responses = session.responses || {};

  if (stage === 1) {
    const p = caseData.presentation;
    return `
      <section class="sim-panel">
        <header class="sim-panel__head">
          <div>
            <span class="sim-tag sim-tag--validated">Dados Clínicos Validados · Etapa 1</span>
            <h2>Apresentação do Paciente</h2>
          </div>
          <span class="sim-id-code">${escapeHtml(p.patientAlias)}</span>
        </header>

        <div class="sim-patient-grid">
          <div class="sim-data-cell">
            <small>Idade / Sexo</small>
            <strong>${escapeHtml(formatAgeLabel(p.age))} · ${escapeHtml(p.sex)}</strong>
          </div>
          <div class="sim-data-cell">
            <small>Especialidade</small>
            <strong>${escapeHtml(caseData.specialty)}</strong>
          </div>
          <div class="sim-data-cell">
            <small>Dificuldade</small>
            <strong>${escapeHtml(caseData.difficulty)}</strong>
          </div>
        </div>

        <div class="sim-callout">
          <h3>Queixa Principal</h3>
          <p>${escapeHtml(p.chiefComplaint)}</p>
        </div>

        <div class="sim-block">
          <h3>Motivo da Consulta</h3>
          <p>${escapeHtml(p.visitReason)}</p>
        </div>

        <div class="sim-block">
          <h3>Contexto Inicial à Admissão</h3>
          <p>${escapeHtml(p.initialContext)}</p>
        </div>

        <footer class="sim-stage-actions">
          <button type="button" class="cc-btn cc-btn--primary" data-go-stage="2">
            Iniciar Anamnese Interativa →
          </button>
        </footer>
      </section>
    `;
  }

  if (stage === 2) {
    const categories = caseData.anamnesisCategories || [];
    const revealedCount = categories.filter((c) => c.revealed).length;
    const customQuestions = session.customQuestions || [];
    const quickQuestions = caseData.quickQuestions || [];

    return `
      <section class="sim-panel">
        <header class="sim-panel__head">
          <div>
            <span class="sim-tag sim-tag--validated">Dados Clínicos Validados · Etapa 2</span>
            <h2>Anamnese Interativa</h2>
          </div>
          <span class="sim-counter">${revealedCount}/${categories.length} categorias investigadas</span>
        </header>

        <p class="sim-helper">Selecione apenas as áreas clínicas que deseja investigar. Os dados só são revelados conforme a sua colheita de história.</p>

        <div class="sim-investigate-grid">
          ${categories.map((cat) => `
            <article class="sim-finding-card ${cat.revealed ? 'is-revealed' : ''}">
              <div class="sim-finding-card__top">
                <strong>${escapeHtml(cat.label)}</strong>
                ${cat.revealed
                  ? '<span class="sim-state sim-state--ok">Investigado</span>'
                  : `<button type="button" class="cc-btn cc-btn--ghost" data-investigate-anamnesis="${escapeHtml(cat.key)}">Investigar</button>`}
              </div>
              ${cat.revealed ? `<p class="sim-finding-card__body">${escapeHtml(cat.finding)}</p>` : '<p class="sim-finding-card__locked">Clique em "Investigar" para colher esta secção da história clínica.</p>'}
            </article>
          `).join('')}
        </div>

        <div class="sim-block">
          <h3>Perguntar Diretamente ao Paciente</h3>
          ${quickQuestions.length ? `
            <div class="sim-quick-prompts">
              ${quickQuestions.map((q) => `
                <button type="button" class="sim-quick-btn" data-quick-patient-q="${escapeHtml(q)}">${escapeHtml(q)}</button>
              `).join('')}
            </div>
          ` : ''}
          <form class="sim-inline-form" data-patient-qa-form>
            <input type="text" name="question" placeholder="Ex.: A dor irradia ou melhora com alguma posição?" autocomplete="off" />
            <button type="submit" class="cc-btn cc-btn--secondary">Perguntar</button>
          </form>
          ${customQuestions.length ? `
            <div class="sim-qa-list">
              ${customQuestions.map((item) => `
                <div class="sim-qa-item">
                  <p class="sim-qa-q"><strong>Médico:</strong> ${escapeHtml(item.question)}</p>
                  <p class="sim-qa-a"><strong>Paciente:</strong> ${escapeHtml(item.answer)}</p>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <div class="sim-block">
          <label class="sim-field">
            <span>Notas de Anamnese (opcional)</span>
            <textarea rows="2" data-draft-field="anamnesisNotes" placeholder="Sintetize os achados positivos e negativos pertinentes...">${escapeHtml(responses.anamnesisNotes || '')}</textarea>
          </label>
        </div>

        <footer class="sim-stage-actions">
          <button type="button" class="cc-btn cc-btn--ghost" data-go-stage="1">← Etapa Anterior</button>
          <button type="button" class="cc-btn cc-btn--primary" data-go-stage="3">Avançar para Exame Físico →</button>
        </footer>
      </section>
    `;
  }

  if (stage === 3) {
    const vitals = caseData.vitals;
    const maneuvers = caseData.physicalManeuvers || [];
    const revealedCount = maneuvers.filter((m) => m.revealed).length;

    return `
      <section class="sim-panel">
        <header class="sim-panel__head">
          <div>
            <span class="sim-tag sim-tag--validated">Dados Clínicos Validados · Etapa 3</span>
            <h2>Exame Físico Dirigido</h2>
          </div>
          <span class="sim-counter">${revealedCount}/${maneuvers.length} manobras · Sinais vitais ${vitals ? 'medidos' : 'pendentes'}</span>
        </header>

        <div class="sim-block sim-block--top">
          <div class="sim-vitals-header">
            <div>
              <h3>Sinais Vitais</h3>
              <p class="sim-helper">Solicite a monitorização dos parâmetros vitais para avaliar gravidade e estabilidade hemodinâmica.</p>
            </div>
            ${vitals
              ? '<span class="sim-state sim-state--ok">Registados</span>'
              : '<button type="button" class="cc-btn cc-btn--primary" data-request-vitals>Medir Sinais Vitais</button>'}
          </div>
          ${vitals ? `
            <div class="sim-vitals-grid">
              ${vitals.map((v) => `
                <article class="sim-vital-box ${v.altered ? 'is-altered' : 'is-normal'}">
                  <small>${escapeHtml(v.label)}</small>
                  <strong>${escapeHtml(v.value)}</strong>
                  <span>${v.altered ? '▲ Alterado' : '● Normal'} · Ref: ${escapeHtml(v.reference)}</span>
                </article>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <div class="sim-block">
          <h3>Manobras de Exame Físico</h3>
          <div class="sim-investigate-grid">
            ${maneuvers.map((m) => `
              <article class="sim-finding-card ${m.revealed ? 'is-revealed' : ''}">
                <div class="sim-finding-card__top">
                  <strong>${escapeHtml(m.label)}</strong>
                  ${m.revealed
                    ? '<span class="sim-state sim-state--ok">Realizado</span>'
                    : `<button type="button" class="cc-btn cc-btn--ghost" data-investigate-physical="${escapeHtml(m.key)}">Examinar</button>`}
                </div>
                ${m.revealed ? `<p class="sim-finding-card__body">${escapeHtml(m.finding)}</p>` : '<p class="sim-finding-card__locked">Solicite esta manobra para observar o achado semiológico.</p>'}
              </article>
            `).join('')}
          </div>
        </div>

        <footer class="sim-stage-actions">
          <button type="button" class="cc-btn cc-btn--ghost" data-go-stage="2">← Anamnese</button>
          <button type="button" class="cc-btn cc-btn--primary" data-go-stage="4">Avançar para Exames Complementares →</button>
        </footer>
      </section>
    `;
  }

  if (stage === 4) {
    const exams = caseData.examsCatalog || [];
    const ordered = exams.filter((e) => e.ordered);
    const available = exams.filter((e) => !e.ordered);
    const showInterpretation = isStudy || isCompleted;

    return `
      <section class="sim-panel">
        <header class="sim-panel__head">
          <div>
            <span class="sim-tag sim-tag--validated">Dados Clínicos Validados · Etapa 4</span>
            <h2>Exames Complementares</h2>
          </div>
          <span class="sim-counter">${ordered.length} pedidos · Custo acumulado: <strong>${session.totalExamCost} u.c.</strong></span>
        </header>

        <p class="sim-helper">
          Selecione apenas os exames clinicamente pertinentes. Pedidos desnecessários aumentam o custo assistencial e penalizam a eficiência diagnóstica.
          ${!showInterpretation ? 'As interpretações pedagógicas detalhadas serão desbloqueadas após concluir o caso.' : ''}
        </p>

        ${ordered.length ? `
          <div class="sim-block">
            <h3>Resultados Obtidos (${ordered.length})</h3>
            <div class="sim-exams-results">
              ${ordered.map((ex) => `
                <article class="sim-exam-result ${ex.altered ? 'is-altered' : 'is-normal'}">
                  <div class="sim-exam-result__head">
                    <div>
                      <strong>${escapeHtml(ex.name)}</strong>
                      <small>${escapeHtml(ex.category)} · Custo: ${ex.cost} u.c.</small>
                    </div>
                    <span class="sim-state ${ex.altered ? 'sim-state--warn' : 'sim-state--ok'}">${ex.altered ? '▲ Alterado' : '● Dentro da ref.'}</span>
                  </div>
                  <p class="sim-exam-result__value">${escapeHtml(ex.result)}</p>
                  <p class="sim-exam-result__ref">Valor de referência: <span>${escapeHtml(ex.referenceValue)}</span></p>
                  ${showInterpretation && ex.interpretation ? `<p class="sim-exam-result__interp"><strong>Interpretação pedagógica:</strong> ${escapeHtml(ex.interpretation)}</p>` : ''}
                </article>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="sim-block">
          <h3>Catálogo de Exames Disponíveis</h3>
          <div class="sim-exam-catalog">
            ${available.map((ex) => `
              <article class="sim-exam-row">
                <div class="sim-exam-row__info">
                  <div class="sim-exam-row__title">
                    <strong>${escapeHtml(ex.name)}</strong>
                    <span>${escapeHtml(ex.category)} · ${ex.cost} u.c.</span>
                  </div>
                  <p>${escapeHtml(ex.purpose)}</p>
                </div>
                <button type="button" class="cc-btn cc-btn--secondary" data-order-exam="${escapeHtml(ex.id)}">Solicitar</button>
              </article>
            `).join('') || '<p class="sim-helper">Todos os exames do catálogo foram solicitados.</p>'}
          </div>
        </div>

        <div class="sim-block">
          <label class="sim-field">
            <span>Síntese e Interpretação dos Exames (opcional)</span>
            <textarea rows="2" data-draft-field="examInterpretationNotes" placeholder="Anote os desvios principais identificados nos resultados...">${escapeHtml(responses.examInterpretationNotes || '')}</textarea>
          </label>
        </div>

        <footer class="sim-stage-actions">
          <button type="button" class="cc-btn cc-btn--ghost" data-go-stage="3">← Exame Físico</button>
          <button type="button" class="cc-btn cc-btn--primary" data-go-stage="5">Formular Hipóteses Diagnósticas →</button>
        </footer>
      </section>
    `;
  }

  if (stage === 5) {
    const hyp = responses.hypotheses || {};
    const selectedSet = new Set(Array.isArray(hyp.selectedOptions) ? hyp.selectedOptions : []);
    const options = caseData.suggestedHypotheses || [];

    return `
      <section class="sim-panel">
        <header class="sim-panel__head">
          <div>
            <span class="sim-tag sim-tag--reasoning">Raciocínio Clínico · Etapa 5</span>
            <h2>Hipóteses Diagnósticas e Diferenciais</h2>
          </div>
        </header>

        <div class="sim-form-stack">
          <label class="sim-field">
            <span>Hipótese Diagnóstica Principal</span>
            <input type="text" data-hyp-field="primary" value="${escapeHtml(hyp.primary || '')}" placeholder="Escreva a sua principal hipótese diagnóstica..." />
          </label>

          <div class="sim-field">
            <span>Opções Sugeridas para Priorização (marque as consideradas relevantes)</span>
            <div class="sim-check-grid">
              ${options.map((opt) => `
                <label class="sim-check-option ${selectedSet.has(opt) ? 'is-checked' : ''}">
                  <input type="checkbox" data-hyp-option value="${escapeHtml(opt)}" ${selectedSet.has(opt) ? 'checked' : ''} />
                  <span>${escapeHtml(opt)}</span>
                </label>
              `).join('')}
            </div>
          </div>

          <label class="sim-field">
            <span>Justificação Clínica Baseada nos Achados</span>
            <textarea rows="3" data-hyp-field="justification" placeholder="Relacione os dados da anamnese, exame físico e exames que sustentam a hipótese...">${escapeHtml(hyp.justification || '')}</textarea>
          </label>

          <label class="sim-field">
            <span>Diagnósticos Diferenciais a Excluir / Ponderar</span>
            <textarea rows="3" data-hyp-field="differentials" placeholder="Liste os diagnósticos diferenciais pertinentes e o que os torna menos prováveis...">${escapeHtml(hyp.differentials || '')}</textarea>
          </label>
        </div>

        <footer class="sim-stage-actions">
          <button type="button" class="cc-btn cc-btn--ghost" data-go-stage="4">← Exames</button>
          <button type="button" class="cc-btn cc-btn--primary" data-go-stage="6">Definir Diagnóstico Final →</button>
        </footer>
      </section>
    `;
  }

  if (stage === 6) {
    const diag = responses.diagnosis || {};
    return `
      <section class="sim-panel">
        <header class="sim-panel__head">
          <div>
            <span class="sim-tag sim-tag--reasoning">Decisão Clínica · Etapa 6</span>
            <h2>Diagnóstico Final</h2>
          </div>
        </header>

        <div class="sim-form-stack">
          <label class="sim-field">
            <span>Diagnóstico Definitivo</span>
            <input type="text" data-diag-field="finalDiagnosis" value="${escapeHtml(diag.finalDiagnosis || '')}" placeholder="Indique o diagnóstico final mais específico possível..." />
          </label>

          <label class="sim-field">
            <span>Justificação Integrada (História + Exame Físico + Exames Complementares)</span>
            <textarea rows="5" data-diag-field="justification" placeholder="Fundamente o diagnóstico definitivo com base nos dados positivos e negativos recolhidos...">${escapeHtml(diag.justification || '')}</textarea>
          </label>
        </div>

        <footer class="sim-stage-actions">
          <button type="button" class="cc-btn cc-btn--ghost" data-go-stage="5">← Hipóteses</button>
          <button type="button" class="cc-btn cc-btn--primary" data-go-stage="7">Elaborar Plano Terapêutico →</button>
        </footer>
      </section>
    `;
  }

  if (stage === 7) {
    const tx = responses.treatment || {};
    const fields = [
      { key: 'condutaInicial', label: 'Conduta Inicial e Estabilização', placeholder: 'Ex.: Via aérea, acesso venoso, fluidoterapia, jejum, oxigenoterapia se indicado...' },
      { key: 'farmacologico', label: 'Tratamento Farmacológico', placeholder: 'Fármacos de primeira linha, via, precauções/alergias...' },
      { key: 'naoFarmacologico', label: 'Medidas Não Farmacológicas', placeholder: 'Repouso, isolamento, dieta, cessação tabágica, remoção de riscos...' },
      { key: 'monitorizacao', label: 'Monitorização Clínica e Laboratorial', placeholder: 'Parâmetros vitais, diurese, ECG, eletrólitos seriados...' },
      { key: 'encaminhamento', label: 'Encaminhamento / Nível de Cuidados', placeholder: 'Ambulatório, internamento, UCI, cirurgia, hemodinâmica...' },
      { key: 'acompanhamento', label: 'Seguimento e Prevenção', placeholder: 'Reavaliação programada, educação ao paciente, profilaxia...' },
    ];

    return `
      <section class="sim-panel">
        <header class="sim-panel__head">
          <div>
            <span class="sim-tag sim-tag--reasoning">Plano Terapêutico · Etapa 7</span>
            <h2>Plano Terapêutico Estruturado</h2>
          </div>
        </header>

        <div class="sim-tx-grid">
          ${fields.map((f) => `
            <label class="sim-field">
              <span>${escapeHtml(f.label)}</span>
              <textarea rows="3" data-tx-field="${escapeHtml(f.key)}" placeholder="${escapeHtml(f.placeholder)}">${escapeHtml(tx[f.key] || '')}</textarea>
            </label>
          `).join('')}
        </div>

        <footer class="sim-stage-actions">
          <button type="button" class="cc-btn cc-btn--ghost" data-go-stage="6">← Diagnóstico</button>
          <button type="button" class="cc-btn cc-btn--primary" data-finalize-case ${isCompleted ? '' : ''}>
            ${isCompleted ? 'Atualizar e Ver Avaliação Final →' : 'Submeter para Avaliação Final →'}
          </button>
        </footer>
      </section>
    `;
  }

  // Stage 8: Evaluation Report
  const evalData = session.evaluation;
  const feedback = session.feedback;
  const ref = caseData.referenceSolution;
  if (!evalData || !ref) {
    return `
      <section class="sim-panel">
        <h2>Avaliação Final Pendente</h2>
        <p class="sim-helper">Complete as etapas anteriores e submeta o plano terapêutico na Etapa 7 para gerar o relatório de avaliação.</p>
        <footer class="sim-stage-actions">
          <button type="button" class="cc-btn cc-btn--primary" data-go-stage="7">Ir para Etapa 7 →</button>
        </footer>
      </section>
    `;
  }

  const pillars = [
    { key: 'anamnesis', label: 'Anamnese', weight: evalData.weights?.anamnesis || 15 },
    { key: 'physicalExam', label: 'Exame Físico', weight: evalData.weights?.physicalExam || 15 },
    { key: 'examSelection', label: 'Seleção de Exames', weight: evalData.weights?.examSelection || 15 },
    { key: 'clinicalReasoning', label: 'Raciocínio Clínico', weight: evalData.weights?.clinicalReasoning || 25 },
    { key: 'diagnosis', label: 'Diagnóstico', weight: evalData.weights?.diagnosis || 20 },
    { key: 'treatmentPlan', label: 'Plano Terapêutico', weight: evalData.weights?.treatmentPlan || 10 },
  ];

  const elapsedSec = session.mode === 'challenge'
    ? Math.max(0, (session.timerTotalSeconds || 0) - (session.timerRemainingSeconds || 0))
    : 0;

  return `
    <section class="sim-panel sim-report">
      <header class="sim-report__hero">
        <div>
          <span class="sim-tag sim-tag--validated">Relatório de Avaliação · Etapa 8</span>
          <h2>${escapeHtml(evalData.performanceTier)}</h2>
          <p class="sim-helper">
            ${escapeHtml(MODE_LABELS[session.mode] || session.mode)}
            · Custo em exames: <strong>${evalData.totalExamCost} u.c.</strong>
            ${session.mode === 'challenge' ? ` · Tempo utilizado: <strong>${formatTimerSeconds(elapsedSec)}</strong>` : ''}
          </p>
        </div>
        <div class="sim-score-ring">
          <strong>${evalData.overallScore}%</strong>
          <small>Nota Global</small>
        </div>
      </header>

      <div class="sim-block">
        <h3>Desagregação por Competência (Pesos Ponderados)</h3>
        <div class="sim-pillars-grid">
          ${pillars.map((p) => {
            const val = Number(evalData.pillarScores?.[p.key] || 0);
            return `
              <div class="sim-pillar-item">
                <div class="sim-pillar-item__head">
                  <span>${escapeHtml(p.label)} <small>(${p.weight}%)</small></span>
                  <strong>${val}%</strong>
                </div>
                <div class="sim-pillar-track"><i style="width:${val}%"></i></div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="sim-compare-grid">
        <article class="sim-compare-box">
          <span class="sim-tag sim-tag--reasoning">A Sua Resposta</span>
          <h3>Diagnóstico &amp; Raciocínio Submetidos</h3>
          <p><strong>Diagnóstico final:</strong> ${escapeHtml(responses.diagnosis?.finalDiagnosis || 'Não preenchido')}</p>
          <p><strong>Justificação:</strong> ${escapeHtml(responses.diagnosis?.justification || 'Não preenchida')}</p>
          <p><strong>Diferenciais:</strong> ${escapeHtml(responses.hypotheses?.differentials || 'Não preenchidos')}</p>
        </article>
        <article class="sim-compare-box sim-compare-box--ref">
          <span class="sim-tag sim-tag--validated">Referência Clínica Validada</span>
          <h3>Diagnóstico e Critérios Esperados</h3>
          <p><strong>Diagnóstico de referência:</strong> ${escapeHtml(ref.diagnosis)}</p>
          <ul>
            ${(ref.justificationCriteria || []).map((c) => `<li>${escapeHtml(c)}</li>`).join('')}
          </ul>
          <p><strong>Diferenciais esperados:</strong> ${escapeHtml((ref.expectedDifferentials || []).join(', '))}</p>
        </article>
      </div>

      <div class="sim-compare-grid">
        <article class="sim-compare-box">
          <h3>O Seu Plano Terapêutico</h3>
          <p><strong>Conduta inicial:</strong> ${escapeHtml(responses.treatment?.condutaInicial || '—')}</p>
          <p><strong>Farmacológico:</strong> ${escapeHtml(responses.treatment?.farmacologico || '—')}</p>
          <p><strong>Monitorização / Encaminhamento:</strong> ${escapeHtml([responses.treatment?.monitorizacao, responses.treatment?.encaminhamento].filter(Boolean).join(' · ') || '—')}</p>
        </article>
        <article class="sim-compare-box sim-compare-box--ref">
          <h3>Conduta Terapêutica de Referência</h3>
          <p><strong>Conduta inicial:</strong> ${escapeHtml(ref.treatment.condutaInicial)}</p>
          <p><strong>Farmacológico:</strong> ${escapeHtml(ref.treatment.farmacologico)}</p>
          <p><strong>Não farmacológico:</strong> ${escapeHtml(ref.treatment.naoFarmacologico)}</p>
          <p><strong>Monitorização:</strong> ${escapeHtml(ref.treatment.monitorizacao)}</p>
          <p><strong>Encaminhamento / Seguimento:</strong> ${escapeHtml(ref.treatment.encaminhamento)} ${escapeHtml(ref.treatment.acompanhamento)}</p>
        </article>
      </div>

      <div class="sim-audit-grid">
        <article class="sim-audit-card">
          <h3>Decisões Corretas</h3>
          <ul>
            ${(evalData.correctDecisions || []).map((d) => `<li>${escapeHtml(d)}</li>`).join('') || '<li>Sem registos destacados.</li>'}
          </ul>
        </article>
        <article class="sim-audit-card">
          <h3>Omissões &amp; Pontos a Melhorar</h3>
          <ul>
            ${(evalData.incorrectDecisions || []).map((d) => `<li>${escapeHtml(d)}</li>`).join('') || '<li>Nenhuma omissão crítica identificada.</li>'}
          </ul>
        </article>
      </div>

      ${(evalData.missedEssentialExams?.length || evalData.unnecessaryExams?.length) ? `
        <div class="sim-audit-grid">
          ${evalData.missedEssentialExams?.length ? `
            <article class="sim-audit-card">
              <h3>Exames Pertinentes Omitidos</h3>
              <ul>
                ${evalData.missedEssentialExams.map((e) => `<li><strong>${escapeHtml(e.name)}</strong> — ${escapeHtml(e.purpose)}</li>`).join('')}
              </ul>
            </article>
          ` : ''}
          ${evalData.unnecessaryExams?.length ? `
            <article class="sim-audit-card">
              <h3>Exames Desnecessários Solicitados</h3>
              <ul>
                ${evalData.unnecessaryExams.map((e) => `<li><strong>${escapeHtml(e.name)} (${e.cost} u.c.)</strong> — ${escapeHtml(e.interpretation)}</li>`).join('')}
              </ul>
            </article>
          ` : ''}
        </div>
      ` : ''}

      <article class="sim-ai-feedback">
        <header class="sim-ai-feedback__head">
          <span class="sim-tag sim-tag--ai">Parecer Educativo Multiagente · ${escapeHtml(feedback?.agentDisplayName || 'Raciocínio Clínico')}</span>
          <small>${escapeHtml((feedback?.collaborators || []).join(' · '))}</small>
        </header>
        <div class="sim-ai-feedback__body">
          <p>${renderBasicMarkdown(feedback?.narrative || '')}</p>
        </div>
        ${feedback?.studyRecommendations?.length ? `
          <div class="sim-study-recs">
            <h4>Recomendações de Estudo</h4>
            <ul>
              ${feedback.studyRecommendations.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}
        ${ref.references?.length ? `
          <div class="sim-refs">
            <strong>Referências clínicas:</strong> ${escapeHtml(ref.references.join(' · '))}
          </div>
        ` : ''}
        <p class="sim-disclaimer">${escapeHtml(feedback?.disclaimer || 'Simulação educativa. Não substitui decisão clínica presencial.')}</p>
      </article>

      <footer class="sim-stage-actions">
        <button type="button" class="cc-btn cc-btn--ghost" data-sim-back>← Voltar aos Casos Clínicos</button>
        <div class="sim-stage-actions__group">
          <button type="button" class="cc-btn cc-btn--secondary" data-handoff-assistant>Aprofundar no Assistente</button>
          <button type="button" class="cc-btn cc-btn--secondary" data-handoff-lab>Ver Anatomia 3D</button>
          <button type="button" class="cc-btn cc-btn--primary" data-retry-case>Nova Tentativa</button>
        </div>
      </footer>
    </section>
  `;
}

export function renderSimulationWorkspace(sessionState, { tutorPending = false } = {}) {
  const { session, caseData } = sessionState;
  const revealedAnamnesis = (caseData.anamnesisCategories || []).filter((c) => c.revealed);
  const revealedPhysical = (caseData.physicalManeuvers || []).filter((m) => m.revealed);
  const orderedExams = (caseData.examsCatalog || []).filter((e) => e.ordered);
  const tutorMessages = session.tutorMessages || [];
  const isStudy = session.mode === 'study';
  const isCompleted = session.status === 'completed';

  return `
    <div class="sim-workspace">
      <header class="sim-topbar">
        <button type="button" class="cc-btn cc-btn--ghost" data-sim-back>← Catálogo</button>
        <div class="sim-topbar__title">
          <span class="sim-topbar__meta">${escapeHtml(caseData.code)} · ${escapeHtml(caseData.specialty)} · ${escapeHtml(caseData.difficulty)} · ${escapeHtml(MODE_LABELS[session.mode] || session.mode)}</span>
          <h1>${escapeHtml(caseData.title)}</h1>
        </div>
        ${session.mode === 'challenge' ? `
          <div class="sim-timer ${session.timerRemainingSeconds <= 180 ? 'is-urgent' : ''}">
            <span class="sim-timer__clock" data-timer-display>${formatTimerSeconds(session.timerRemainingSeconds)}</span>
            <button type="button" class="cc-btn cc-btn--ghost" data-timer-toggle>
              ${session.timerPaused ? 'Retomar' : 'Pausar'}
            </button>
          </div>
        ` : ''}
      </header>

      <div class="sim-disclaimer-banner">
        <span>Simulação académica estruturada · Os dados clínicos são pré-validados e separados das explicações geradas por IA.</span>
        <strong>${isCompleted ? 'Simulação Concluída' : `Etapa ${session.currentStage} de 8`}</strong>
      </div>

      <nav class="sim-stepper" aria-label="Etapas da simulação">
        ${STAGE_DEFS.map((st) => {
          const isCurrent = session.currentStage === st.num;
          const canJump = isStudy || isCompleted || st.num <= Math.max(session.unlockedStage || 1, session.currentStage);
          const isDone = st.num < session.currentStage || (st.num === 8 && isCompleted);
          return `
            <button
              type="button"
              class="sim-step ${isCurrent ? 'is-active' : ''} ${isDone ? 'is-done' : ''}"
              data-go-stage="${st.num}"
              ${canJump ? '' : 'disabled'}
            >
              <span class="sim-step__num">0${st.num}</span>
              <span class="sim-step__label">${escapeHtml(st.label)}</span>
            </button>
          `;
        }).join('')}
      </nav>

      <div class="sim-layout">
        <div class="sim-stage-col">
          ${renderStageContent(sessionState)}
        </div>

        <aside class="sim-rail-col">
          <section class="sim-rail-card">
            <header class="sim-rail-card__head">
              <h2>Prontuário Recolhido</h2>
              <span>${revealedAnamnesis.length} anam. · ${orderedExams.length} exames</span>
            </header>
            <div class="sim-dossier">
              <p><strong>Paciente:</strong> ${escapeHtml(formatAgeLabel(caseData.presentation.age))}, ${escapeHtml(caseData.presentation.sex)}</p>
              ${caseData.vitals ? `
                <div class="sim-dossier__vitals">
                  ${caseData.vitals.map((v) => `<span class="${v.altered ? 'is-altered' : ''}">${escapeHtml(v.label.split(' ')[0])}: <strong>${escapeHtml(v.value)}</strong></span>`).join('')}
                </div>
              ` : '<p class="sim-dossier__muted">Sinais vitais ainda não solicitados.</p>'}
              ${revealedAnamnesis.length ? `
                <details open>
                  <summary>Anamnese (${revealedAnamnesis.length})</summary>
                  <ul>${revealedAnamnesis.map((c) => `<li><strong>${escapeHtml(c.label)}:</strong> ${escapeHtml(c.finding)}</li>`).join('')}</ul>
                </details>
              ` : ''}
              ${revealedPhysical.length ? `
                <details>
                  <summary>Exame Físico (${revealedPhysical.length})</summary>
                  <ul>${revealedPhysical.map((m) => `<li><strong>${escapeHtml(m.label)}:</strong> ${escapeHtml(m.finding)}</li>`).join('')}</ul>
                </details>
              ` : ''}
              ${orderedExams.length ? `
                <details open>
                  <summary>Exames Pedidos (${orderedExams.length} · ${session.totalExamCost} u.c.)</summary>
                  <ul>${orderedExams.map((e) => `<li><strong>${escapeHtml(e.name)}:</strong> ${escapeHtml(e.result)}</li>`).join('')}</ul>
                </details>
              ` : ''}
            </div>
          </section>

          <section class="sim-rail-card sim-tutor-card">
            <header class="sim-rail-card__head">
              <div>
                <span class="sim-tag sim-tag--ai">Tutoria IA · Sem Fuga de Diagnóstico</span>
                <h2>Tutor Clínico Multiagente</h2>
              </div>
            </header>

            <div class="sim-tutor-messages" data-tutor-scroll>
              ${tutorMessages.length ? tutorMessages.map((msg) => `
                <article class="sim-tutor-msg sim-tutor-msg--${msg.role}">
                  <header>${msg.role === 'user' ? 'Estudante' : escapeHtml(msg.agentName || 'Tutor Médico')}</header>
                  <div>${msg.role === 'user' ? `<p>${escapeHtml(msg.content)}</p>` : `<p>${renderBasicMarkdown(msg.content)}</p>`}</div>
                </article>
              `).join('') : `
                <p class="sim-tutor-empty">Peça orientação ao Coordenador Clínico e especialistas sobre semiologia, escolha racional de exames ou diagnóstico diferencial sem comprometer o treino.</p>
              `}
              ${tutorPending ? '<p class="sim-tutor-pending">Especialista CRIZA a analisar o caso…</p>' : ''}
            </div>

            <div class="sim-tutor-prompts">
              <button type="button" class="sim-quick-btn" data-tutor-prompt="Que pistas semiológicas devo priorizar nesta etapa?">Orientar etapa</button>
              <button type="button" class="sim-quick-btn" data-tutor-prompt="Ajuda-me a estruturar o raciocínio diferencial com base nos dados já recolhidos.">Diferenciais</button>
            </div>

            <form class="sim-tutor-form" data-tutor-form>
              <select name="targetAgent" aria-label="Especialista">
                <option value="">Coordenador Clínico (Automático)</option>
                <option value="clinical_skills">Competências Clínicas</option>
                <option value="clinical_reasoning">Raciocínio Clínico</option>
                <option value="research">Investigação Científica</option>
                <option value="pharmacology">Farmacologia</option>
                <option value="tutor">Tutor Médico</option>
              </select>
              <div class="sim-tutor-input-row">
                <input type="text" name="message" placeholder="Coloque uma dúvida clínica sobre esta etapa…" autocomplete="off" ${tutorPending ? 'disabled' : ''} />
                <button type="submit" class="cc-btn cc-btn--primary" ${tutorPending ? 'disabled' : ''}>Enviar</button>
              </div>
            </form>
          </section>
        </aside>
      </div>
    </div>
  `;
}
