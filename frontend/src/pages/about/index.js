import './about.css';

const PILLARS = [
  {
    title: '12 Especialistas Médicos Coordenados',
    description: 'Um Coordenador Clínico integra 12 especialidades com rigor científico e linguagem natural.',
    art: `<svg viewBox="0 0 200 130" aria-hidden="true"><defs><radialGradient id="ab-ai-bg" cx="50%" cy="30%" r="72%"><stop offset="0" stop-color="#123c45"/><stop offset="1" stop-color="#071019"/></radialGradient><radialGradient id="ab-ai-core" cx="35%" cy="25%" r="75%"><stop offset="0" stop-color="#ecfeff"/><stop offset=".4" stop-color="#22d3ee"/><stop offset="1" stop-color="#0e7490"/></radialGradient></defs><rect width="200" height="130" fill="url(#ab-ai-bg)"/><circle cx="100" cy="64" r="40" fill="url(#ab-ai-core)"/><circle cx="88" cy="50" r="9" fill="#fff" opacity=".35"/><g fill="#5eead4"><circle cx="40" cy="40" r="5"/><circle cx="162" cy="44" r="5"/><circle cx="48" cy="98" r="5"/><circle cx="156" cy="96" r="5"/></g><g stroke="#5eead4" opacity=".55"><path d="M45 44 70 58M155 48 132 60M52 94 74 76M152 92 130 76"/></g></svg>`,
  },
  {
    title: 'Laboratório Anatómico 3D Interactivo',
    description: 'Nove sistemas do corpo humano em modelos 3D, com cortes anatómicos em tempo real.',
    art: `<svg viewBox="0 0 200 130" aria-hidden="true"><defs><radialGradient id="ab-lab-bg" cx="50%" cy="30%" r="72%"><stop offset="0" stop-color="#173a4a"/><stop offset="1" stop-color="#071019"/></radialGradient><linearGradient id="ab-lab-body" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5eead4"/><stop offset=".55" stop-color="#14b8a6"/><stop offset="1" stop-color="#0f766e"/></linearGradient></defs><rect width="200" height="130" fill="url(#ab-lab-bg)"/><ellipse cx="100" cy="112" rx="46" ry="7" fill="#020617" opacity=".5"/><path d="M100 26c-9 0-15 7-15 15s6 13 6 19c-10 5-16 14-16 26v10h50V86c0-12-6-21-16-26 0-6 6-11 6-19s-6-15-15-15Z" fill="url(#ab-lab-body)"/><path d="M100 45v52M78 80h44" stroke="#ecfeff" stroke-width="2" opacity=".55"/></svg>`,
  },
  {
    title: 'Simulador de Casos Clínicos',
    description: 'Investigue prontuários, formule hipóteses e receba preceptoria estruturada da equipa IA.',
    art: `<svg viewBox="0 0 200 130" aria-hidden="true"><defs><radialGradient id="ab-case-bg" cx="50%" cy="30%" r="72%"><stop offset="0" stop-color="#3b1d2b"/><stop offset="1" stop-color="#08111c"/></radialGradient><radialGradient id="ab-case-core" cx="34%" cy="24%" r="76%"><stop offset="0" stop-color="#fff1f2"/><stop offset=".3" stop-color="#fb7185"/><stop offset="1" stop-color="#9f1239"/></radialGradient></defs><rect width="200" height="130" fill="url(#ab-case-bg)"/><rect x="62" y="24" width="76" height="86" rx="10" fill="#0b1b2b" stroke="#fda4af" stroke-opacity=".5"/><path d="M78 44h44M78 58h44M78 72h28" stroke="#fda4af" stroke-width="3" opacity=".6"/><path d="M100 86c-9-7-13-12-8-17 3-3 8-2 10 2 2-4 7-5 10-2 5 5 1 10-12 17Z" fill="url(#ab-case-core)"/></svg>`,
  },
  {
    title: 'Aprendizagem Adaptativa Personalizada',
    description: 'O Perfil Inteligente ajusta profundidade, exemplos, tom e ritmo a cada estudante.',
    art: `<svg viewBox="0 0 200 130" aria-hidden="true"><defs><radialGradient id="ab-learn-bg" cx="50%" cy="30%" r="72%"><stop offset="0" stop-color="#142b2b"/><stop offset="1" stop-color="#071019"/></radialGradient><radialGradient id="ab-learn-orb" cx="34%" cy="24%" r="76%"><stop offset="0" stop-color="#ecfeff"/><stop offset=".4" stop-color="#34d399"/><stop offset="1" stop-color="#065f46"/></radialGradient></defs><rect width="200" height="130" fill="url(#ab-learn-bg)"/><circle cx="90" cy="60" r="36" fill="url(#ab-learn-orb)"/><circle cx="78" cy="48" r="8" fill="#fff" opacity=".35"/><g transform="translate(138 68)"><rect x="-22" y="-18" width="44" height="36" rx="8" fill="#0b1b2b" stroke="#5eead4"/><path d="M-10 0 0 10 14-8" fill="none" stroke="#5eead4" stroke-width="3"/></g></svg>`,
  },
];

export default function renderAbout(rootElement) {
  rootElement.innerHTML = `
    <div class="page about-page criza-about">
      <header class="about-hero">
        <svg class="about-hero__ecg" viewBox="0 0 420 44" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24h48l8-2 6-12 8 24 7-17 6 7h52l8-2 6-10 8 22 7-11 6 5h72l8-2 6-13 8 25 7-17 6 7h50" fill="none" stroke="#14b8a6" stroke-width="1.8" stroke-linejoin="round"/></svg>
        <div class="about-hero__content">
          <p class="about-hero__pill">● Plataforma Médica &amp; Científica</p>
          <h1>Sobre o CRIZA AI</h1>
          <p>Tecnologia inteligente ao serviço da formação médica, investigação científica e raciocínio clínico.</p>
        </div>
        <div class="about-hero__visual">
          <div class="criza-brand-lockup"><img class="criza-brand-lockup__img" src="/criza-logo.png" alt="Logótipo CRIZA AI" /><span class="criza-brand-lockup__name">CRIZA <span>AI</span></span></div>
          <p>ESTUDE <span>•</span> APRENDA <span>•</span> EVOLUA COM CRIZA</p>
        </div>
      </header>

      <section class="about-mission card">
        <span class="about-mission__mark">✦</span>
        <div>
          <h2>Missão &amp; Propósito</h2>
          <p>O CRIZA AI existe para apoiar estudantes e profissionais de saúde com aprendizagem personalizada, visualização anatómica em 3D e prática clínica segura. Reunimos inteligência artificial, rigor médico e uma experiência simples para transformar conhecimento em confiança clínica.</p>
        </div>
      </section>

      <section class="about-section">
        <div class="about-section__head"><h2>Pilares do Ecossistema</h2><p>Quatro dimensões que sustentam a experiência CRIZA.</p></div>
        <div class="about-pillars">
          ${PILLARS.map((pillar) => `
            <article class="about-pillar card">
              <div class="about-pillar__art">${pillar.art}</div>
              <h3>${pillar.title}</h3>
              <p>${pillar.description}</p>
            </article>`).join('')}
        </div>
      </section>

      <section class="about-ethics card">
        <span class="about-ethics__icon">✓</span>
        <div>
          <h2>Ética, Privacidade &amp; Responsabilidade Clínica</h2>
          <p>Os dados de perfil e progresso são guardados no navegador do utilizador e usados apenas para personalizar o estudo. O CRIZA AI é uma ferramenta de apoio à formação e à investigação: não substitui avaliação, diagnóstico ou tratamento médico presencial.</p>
        </div>
      </section>
    </div>`;
}
