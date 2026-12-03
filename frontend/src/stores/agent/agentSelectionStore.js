const STORAGE_KEY = 'criza.selectedAgent';

export const MASTER_AGENT_LABEL = 'Coordenador Clínico (Equipa Completa)';
export const MASTER_AGENT_SHORT = 'Coordenador Clínico';

export const AGENT_OPTIONS = Object.freeze([
  { value: 'tutor', label: 'Tutor Médico' },
  { value: 'research', label: 'Investigação Científica' },
  { value: 'anatomy', label: 'Anatomia e Fisiologia' },
  { value: 'clinical_skills', label: 'Competências Clínicas' },
  { value: 'pharmacology', label: 'Farmacologia' },
  { value: 'obstetrics', label: 'Obstetrícia' },
  { value: 'pathology', label: 'Patologia' },
  { value: 'clinical_reasoning', label: 'Raciocínio Clínico' },
  { value: 'visualization_3d', label: 'Visualização 3D' },
  { value: 'vision', label: 'Visão e Gestos' },
  { value: 'voice', label: 'Assistente de Voz' },
  { value: 'automation_memory', label: 'Memória e Automação' },
]);

const VALID_AGENTS = AGENT_OPTIONS.map((option) => option.value);

export function setSelectedAgent(agent) {
  if (!VALID_AGENTS.includes(agent)) return;
  try {
    sessionStorage.setItem(STORAGE_KEY, agent);
  } catch (_) {
    /* sessionStorage indisponível */
  }
}

export function getSelectedAgent() {
  try {
    const value = sessionStorage.getItem(STORAGE_KEY);
    return VALID_AGENTS.includes(value) ? value : null;
  } catch (_) {
    return null;
  }
}

export function clearSelectedAgent() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch (_) {
    /* sessionStorage indisponível */
  }
}

export function agentLabel(agent) {
  if (!agent) return MASTER_AGENT_SHORT;
  return AGENT_OPTIONS.find((option) => option.value === agent)?.label || agent;
}
