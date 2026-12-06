import './laboratory.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { sendChatMessage } from '../../services/api/chatService.js';
import { consumeLabFocus } from '../../stores/lab/labFocusStore.js';
import { voiceEngine } from '../../services/voice/voiceEngine.js';
import { voiceStore, VoiceStates } from '../../stores/voice/voiceStore.js';
import { renderMarkdown } from '../../utils/renderMarkdown.js';
import { classifyAnatomyStructure } from './anatomyCatalog.js';

const METADATA_URL = '/models/anatomy/metadata/z_anatomy_index.json';
const COMPLETE_MODEL_URL = '/models/z-anatomy-complete.glb';
const CYAN = 0x00d2ff;

const SUBSYSTEMS = [
  { id: 'skeletal', label: 'Esquelético', icon: '🦴', files: ['/models/anatomy/skeletal/skeleton_axial.glb', '/models/anatomy/skeletal/skeleton_appendicular.glb'] },
  { id: 'muscular', label: 'Muscular', icon: '💪', files: ['/models/anatomy/muscular/muscles_trunk.glb', '/models/anatomy/muscular/muscles_limbs.glb', '/models/anatomy/muscular/muscles_head_neck.glb'] },
  { id: 'nervous', label: 'Nervoso', icon: '🧠', files: ['/models/anatomy/nervous/brain_cortex.glb', '/models/anatomy/nervous/peripheral_nerves.glb'] },
  { id: 'cardiovascular', label: 'Cardiovascular', icon: '🫀', files: ['/models/anatomy/cardiovascular/heart_detailed.glb', '/models/anatomy/cardiovascular/systemic_vessels.glb'] },
  { id: 'visceral', label: 'Visceral / Órgãos', icon: '🫁', files: ['/models/anatomy/visceral/digestive_tract.glb', '/models/anatomy/visceral/respiratory_system.glb', '/models/anatomy/visceral/urogenital_system.glb'] },
];
const SUBSYSTEM_LABEL = Object.fromEntries(SUBSYSTEMS.map((s) => [s.id, s.label]));
const FILES_BY_GROUP = Object.fromEntries(SUBSYSTEMS.map((s) => [s.id, s.files]));

const SYSTEMS = [
  { id: 'skeletal', number: '1', label: 'Esquelético', color: '#e8dec8', icon: '<path d="M8 32a12 12 0 0 1 12-12h4l6-6 6 6h4a12 12 0 0 1 12 12v4H8z"/><path d="M8 36h48v10H8zM16 46l-4 8M48 46l4 8"/>', groups: ['skeletal'], match: null, description: 'O sistema esquelético dá suporte estrutural, protege órgãos e serve de alavanca para o movimento. Inclui ossos axiais e apendiculares.' },
  { id: 'insertions', number: '2', label: 'Inserções Musculares', color: '#f4c7a1', icon: '<path d="M10 52 38 24l8 8-28 28z"/><path d="M38 24l6-10 12 12-10 6"/><path d="m52 18 6-6"/>', groups: ['skeletal', 'muscular'], match: /tendon|insertion|aponeurosis|fascia|ligament|enthesis/i, description: 'Pontos de fixação dos tendões e ligamentos ao osso. São essenciais para transmitir força e estabilizar as articulações.' },
  { id: 'joints', number: '3', label: 'Articulações', color: '#7dd3fc', icon: '<circle cx="20" cy="32" r="12"/><circle cx="44" cy="32" r="12"/><path d="M30 26h4v12h-4z"/>', groups: ['skeletal'], match: /joint|articulation|condyle|synov|capsule/i, description: 'Estruturas que unem ossos e permitem movimento controlado, com cápsula, ligamentos e superfícies articulares.' },
  { id: 'muscular', number: '4', label: 'Muscular', color: '#f87171', icon: '<path d="M10 38c8-14 18-18 24-12s8 18 20 12"/><path d="M12 48c10-10 18-8 24-2s12 4 18-2"/>', groups: ['muscular'], match: null, description: 'O sistema muscular permite o movimento, mantém a postura e participa na termogénese e na circulação de retorno.' },
  { id: 'cardiovascular', number: '5', label: 'Cardiovascular', color: '#ef4444', icon: '<path d="M32 54S10 42 10 25a12 12 0 0 1 22-6 12 12 0 0 1 22 6c0 17-22 29-22 29z"/><path d="M14 28h10l5-8 7 16 5-9h9"/>', groups: ['cardiovascular'], match: null, description: 'Coração e vasos responsáveis pelo transporte de sangue, oxigénio e nutrientes para todos os tecidos.' },
  { id: 'lymphatic', number: '6', label: 'Linfático', color: '#a78bfa', icon: '<circle cx="22" cy="22" r="7"/><circle cx="42" cy="34" r="9"/><circle cx="20" cy="44" r="6"/><path d="M28 26 36 31M26 40l9-4"/>', groups: ['cardiovascular', 'visceral'], match: /lymph|linfa|node|nodule|thymus|spleen|baço/i, description: 'Rede de vasos e nódulos linfáticos que drena fluido intersticial, filtra agentes patogénicos e apoia a imunidade.' },
  { id: 'nervous', number: '7', label: 'Nervoso e Sentidos', color: '#facc15', icon: '<path d="M32 8a10 10 0 0 0-10 10 9 9 0 0 0-4 17 9 9 0 0 0 6 13 9 9 0 0 0 16 0 9 9 0 0 0 6-13 9 9 0 0 0-4-17A10 10 0 0 0 32 8z"/><path d="M32 18v28M22 26l8 6M42 26l-8 6"/>', groups: ['nervous'], match: null, description: 'Cérebro, medula e nervos periféricos: coordenação, percepção sensorial e controlo motor integrado.' },
  { id: 'visceral', number: '8', label: 'Visceral', color: '#34d399', icon: '<path d="M18 20h28a8 8 0 0 1 8 8v20a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8V28a8 8 0 0 1 8-8z"/><path d="M20 28c6 6 18 6 24 0M20 44c6-6 18-6 24 0"/>', groups: ['visceral'], match: null, description: 'Órgãos internos dos sistemas digestivo, respiratório e urogenital, incluindo fígado, pulmões, estômago e rins.' },
  { id: 'regions', number: '9', label: 'Regiões do Corpo', color: '#38bdf8', icon: '<path d="M32 8a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"/><path d="M24 22h16l6 14-6 4 4 16H26l4-16-6-4z"/>', groups: [], match: /region|região|cavity|cavidade/i, description: 'Divisões topográficas do corpo e referências anatómicas de superfície usadas para localizar estruturas.' },
  { id: 'digestive', number: '10', label: 'Digestivo', color: '#e9a36b', icon: '<path d="M18 12c-4 8-4 28 4 38 6 7 17 2 16-7-1-6-7-7-8-13-1-5 3-8 8-8 6 0 10 4 10 10"/>', groups: ['visceral'], match: /liver|hepat|gall.?bladder|stomach|gaster|intestin|duodenum|jejunum|ileum|colon|rectum|pancreas|esophag|appendix|cecum|biliary/i, description: 'Órgãos e estruturas do tubo digestivo e órgãos anexos, responsáveis pela ingestão, digestão, absorção e eliminação.' },
  { id: 'respiratory', number: '11', label: 'Respiratório', color: '#f28b9b', icon: '<path d="M31 12v18M31 30c-7-14-17-13-20 2-4 18 5 24 18 18M33 30c7-14 17-13 20 2 4 18-5 24-18 18"/>', groups: ['visceral'], match: /lung|pulmon|bronch|trache|laryn|pharyn|respiratory|pleura|alveol|diaphragm/i, description: 'Vias aéreas, pulmões e estruturas associadas às trocas gasosas e ventilação pulmonar.' },
  { id: 'urinary', number: '12', label: 'Urinário', color: '#c084fc', icon: '<path d="M18 14c-8 0-10 12-7 22 3 9 12 10 17 2V18c-3-3-6-4-10-4zM46 14c8 0 10 12 7 22-3 9-12 10-17 2V18c3-3 6-4 10-4zM25 38h14M32 38v16"/>', groups: ['visceral'], match: /kidney|renal|ureter|urinary|urinary bladder|urethra|nephro/i, description: 'Rins, vias urinárias e estruturas responsáveis pela filtração sanguínea, formação e excreção da urina.' },
  { id: 'reproductive', number: '13', label: 'Reprodutor', color: '#ec8ac4', icon: '<path d="M32 10v14M22 20c-10 0-13 12-6 19 5 5 11 3 16-3 5 6 11 8 16 3 7-7 4-19-6-19"/>', groups: ['visceral'], match: /testis|testicle|epididym|prostat|seminal|penis|scrot|ovary|ovarian|uter|vagin|vulva|clitoris|fallopian|uterine tube|reproductive|labium|labia/i, description: 'Órgãos e vias reprodutoras femininas e masculinas, associados à reprodução humana.' },
  { id: 'endocrine', number: '14', label: 'Endócrino', color: '#fbbf24', icon: '<path d="M32 8v48M17 18c8-6 22-6 30 0M17 46c8 6 22 6 30 0M22 32h20"/>', groups: ['visceral', 'nervous'], match: /thyroid|parathyroid|adrenal|suprarenal|pituitary|hypophysis|pineal|endocrine|islet of langerhans|pancreatic islet/i, description: 'Glândulas e tecidos endócrinos que regulam metabolismo, crescimento, reprodução e homeostase por meio de hormonas.' },
  { id: 'sensory', number: '15', label: 'Sensorial e Tegumentar', color: '#67c7d4', icon: '<path d="M5 32s10-16 27-16 27 16 27 16-10 16-27 16S5 32 5 32z"/><circle cx="32" cy="32" r="7"/>', groups: ['nervous', 'visceral', 'skeletal'], match: /eyeball|eye|retina|cornea|iris|lens|ear|cochlea|auricle|tympan|vestibul|olfactory|taste bud|skin|epiderm|dermis|hair follicle|nail|integument|sensory/i, description: 'Estruturas dos órgãos dos sentidos e do sistema tegumentar, incluindo visão, audição, equilíbrio, olfação, gustação e proteção cutânea.' },
];

const SYSTEM_BY_ID = Object.fromEntries(SYSTEMS.map((system) => [system.id, system]));
const SYSTEM_LABEL = Object.fromEntries(SYSTEMS.map((system) => [system.id, system.label]));

const ESSENTIAL = [
  '/models/anatomy/cardiovascular/heart_detailed.glb',
  '/models/anatomy/visceral/digestive_tract.glb',
  '/models/anatomy/visceral/respiratory_system.glb',
  '/models/anatomy/visceral/urogenital_system.glb',
  '/models/anatomy/nervous/brain_cortex.glb',
  '/models/anatomy/muscular/muscles_trunk.glb',
];
const FALLBACK_URLS = [...new Set([...ESSENTIAL, ...FILES_BY_GROUP.skeletal])];

// Dicionário anatómico para limpeza e tradução dos nomes técnicos Z-Anatomy (apenas para exibição na UI)
const ORDINAL_MASC_PT = {
  first: 'primeiro',
  second: 'segundo',
  third: 'terceiro',
  fourth: 'quarto',
  fifth: 'quinto',
  sixth: 'sexto',
  seventh: 'sétimo',
  eighth: 'oitavo',
  ninth: 'nono',
  tenth: 'décimo',
  eleventh: 'décimo primeiro',
  twelfth: 'décimo segundo',
};

const ORDINAL_FEM_PT = {
  first: 'primeira',
  second: 'segunda',
  third: 'terceira',
  fourth: 'quarta',
  fifth: 'quinta',
  sixth: 'sexta',
  seventh: 'sétima',
  eighth: 'oitava',
  ninth: 'nona',
  tenth: 'décima',
  eleventh: 'décima primeira',
  twelfth: 'décima segunda',
};

const ANATOMY_PHRASE_PT = [
  [/\bspinal cord\b/gi, 'medula espinhal'],
  [/\bvertebral column\b/gi, 'coluna vertebral'],
  [/\bthoracic cage\b/gi, 'caixa torácica'],
  [/\bpelvic girdle\b/gi, 'cintura pélvica'],
  [/\bshoulder girdle\b/gi, 'cintura escapular'],
  [/\bvena cava\b/gi, 'veia cava'],
  [/\bpulmonary trunk\b/gi, 'tronco pulmonar'],
  [/\baortic arch\b/gi, 'arco aórtico'],
  [/\bgall\s*bladder\b/gi, 'vesícula biliar'],
  [/\blymph node\b/gi, 'linfonodo'],
  [/\blymph nodes\b/gi, 'linfonodos'],
  [/\burinary bladder\b/gi, 'bexiga urinária'],
  [/\bsmall intestine\b/gi, 'intestino delgado'],
  [/\blarge intestine\b/gi, 'intestino grosso'],
  [/\bintervertebral disc\b/gi, 'disco intervertebral'],
  [/\bcranial nerve\b/gi, 'nervo craniano'],
  [/\bbrachial plexus\b/gi, 'plexo braquial'],
  [/\blumbar plexus\b/gi, 'plexo lombar'],
  [/\bsacral plexus\b/gi, 'plexo sagrado'],
  [/\bsciatic nerve\b/gi, 'nervo ciático'],
  [/\bvagus nerve\b/gi, 'nervo vago'],
  [/\bphrenic nerve\b/gi, 'nervo frénico'],
  [/\bfemoral nerve\b/gi, 'nervo femoral'],
  [/\broof of\b/gi, 'teto de'],
  [/\bhead of\b/gi, 'cabeça do'],
  [/\bneck of\b/gi, 'colo do'],
  [/\bbody of\b/gi, 'corpo do'],
  [/\bbase of\b/gi, 'base do'],
  [/\bshaft of\b/gi, 'diáfise do'],
  [/\bof foot\b/gi, 'do pé'],
  [/\bof hand\b/gi, 'da mão'],
  [/\bof the\b/gi, 'do'],
  [/\bof\b/gi, 'do'],
];

const ANATOMY_WORD_PT = {
  bone: 'osso',
  bones: 'ossos',
  metatarsal: 'metatarso',
  metacarpal: 'metacarpo',
  phalanx: 'falange',
  phalanges: 'falanges',
  proximal: 'proximal',
  middle: 'média',
  distal: 'distal',
  clavicle: 'clavícula',
  scapula: 'escápula',
  humerus: 'úmero',
  radius: 'rádio',
  ulna: 'ulna',
  femur: 'fémur',
  tibia: 'tíbia',
  fibula: 'fíbula',
  patella: 'rótula',
  sternum: 'esterno',
  manubrium: 'manúbrio',
  xiphoid: 'xifóide',
  rib: 'costela',
  ribs: 'costelas',
  vertebra: 'vértebra',
  vertebrae: 'vértebras',
  atlas: 'atlas',
  axis: 'áxis',
  cervical: 'cervical',
  thoracic: 'torácica',
  lumbar: 'lombar',
  sacrum: 'sacro',
  sacral: 'sagrada',
  coccyx: 'cóccix',
  pelvis: 'pelve',
  ilium: 'ílio',
  ischium: 'ísquio',
  pubis: 'púbis',
  hip: 'anca',
  skull: 'crânio',
  cranium: 'crânio',
  frontal: 'frontal',
  parietal: 'parietal',
  temporal: 'temporal',
  occipital: 'occipital',
  sphenoid: 'esfenóide',
  ethmoid: 'etmóide',
  mandible: 'mandíbula',
  maxilla: 'maxila',
  nasal: 'nasal',
  zygomatic: 'zigomático',
  lacrimal: 'lacrimal',
  palatine: 'palatino',
  vomer: 'vómer',
  hyoid: 'hióide',
  calcaneus: 'calcâneo',
  talus: 'tálus',
  navicular: 'navicular',
  cuboid: 'cubóide',
  cuneiform: 'cuneiforme',
  scaphoid: 'escafóide',
  lunate: 'semilunar',
  triquetrum: 'piramidal',
  pisiform: 'pisiforme',
  trapezium: 'trapézio',
  trapezoid: 'trapezóide',
  capitate: 'capitato',
  hamate: 'hamato',
  carpal: 'cárpico',
  tarsal: 'társico',
  muscle: 'músculo',
  muscles: 'músculos',
  tendon: 'tendão',
  ligament: 'ligamento',
  cartilage: 'cartilagem',
  joint: 'articulação',
  articulation: 'articulação',
  fascia: 'fáscia',
  aponeurosis: 'aponevrose',
  retinaculum: 'retináculo',
  capsule: 'cápsula',
  membrane: 'membrana',
  bursa: 'bolsa sinovial',
  artery: 'artéria',
  vein: 'veia',
  vessel: 'vaso',
  nerve: 'nervo',
  plexus: 'plexo',
  ganglion: 'gânglio',
  branch: 'ramo',
  trunk: 'tronco',
  heart: 'coração',
  atrium: 'átrio',
  ventricle: 'ventrículo',
  valve: 'válvula',
  aorta: 'aorta',
  coronary: 'coronária',
  carotid: 'carótida',
  jugular: 'jugular',
  subclavian: 'subclávia',
  brachial: 'braquial',
  radial: 'radial',
  ulnar: 'ulnar',
  iliac: 'ilíaca',
  femoral: 'femoral',
  popliteal: 'poplítea',
  tibial: 'tibial',
  lung: 'pulmão',
  trachea: 'traqueia',
  bronchus: 'brônquio',
  larynx: 'laringe',
  pharynx: 'faringe',
  diaphragm: 'diafragma',
  esophagus: 'esófago',
  stomach: 'estômago',
  liver: 'fígado',
  pancreas: 'pâncreas',
  spleen: 'baço',
  kidney: 'rim',
  renal: 'renal',
  ureter: 'uréter',
  urethra: 'uretra',
  bladder: 'bexiga',
  duodenum: 'duodeno',
  jejunum: 'jejuno',
  ileum: 'íleo',
  cecum: 'cego',
  colon: 'cólon',
  rectum: 'recto',
  brain: 'cérebro',
  cerebrum: 'cérebro',
  cerebellum: 'cerebelo',
  brainstem: 'tronco encefálico',
  pons: 'ponte',
  medulla: 'bulbo',
  thalamus: 'tálamo',
  hypothalamus: 'hipotálamo',
  hippocampus: 'hipocampo',
  amygdala: 'amígdala',
  cortex: 'córtex',
  lobe: 'lobo',
  gyrus: 'giro',
  sulcus: 'sulco',
  ventricles: 'ventrículos',
  thyroid: 'tiróide',
  adrenal: 'suprarrenal',
  thymus: 'timo',
  gland: 'glândula',
  eye: 'olho',
  ear: 'ouvido',
  tooth: 'dente',
  teeth: 'dentes',
  tongue: 'língua',
  left: 'esquerdo',
  right: 'direito',
  superior: 'superior',
  inferior: 'inferior',
  anterior: 'anterior',
  posterior: 'posterior',
  medial: 'medial',
  lateral: 'lateral',
  internal: 'interno',
  external: 'externo',
  superficial: 'superficial',
  deep: 'profundo',
  greater: 'maior',
  lesser: 'menor',
  major: 'maior',
  minor: 'menor',
  longus: 'longo',
  long: 'longo',
  brevis: 'curto',
  short: 'curto',
  dorsal: 'dorsal',
  palmar: 'palmar',
  plantar: 'plantar',
  flexor: 'flexor',
  extensor: 'extensor',
  abductor: 'abdutor',
  adductor: 'adutor',
  interosseous: 'interósseo',
  process: 'processo',
  tuberosity: 'tuberosidade',
  tubercle: 'tubérculo',
  condyle: 'côndilo',
  epicondyle: 'epicôndilo',
  crest: 'crista',
  spine: 'espinha',
  fossa: 'fossa',
  foramen: 'forame',
  canal: 'canal',
  arch: 'arco',
  sinus: 'seio',
  head: 'cabeça',
  neck: 'pescoço',
  body: 'corpo',
  ascending: 'ascendente',
  descending: 'descendente',
  transverse: 'transverso',
  oblique: 'oblíquo',
  rectus: 'recto',
  deltoid: 'deltóide',
  biceps: 'bicípite',
  triceps: 'tricípite',
  quadriceps: 'quadricípite',
  pectoralis: 'peitoral',
  pectoral: 'peitoral',
  gluteus: 'glúteo',
  gluteal: 'glúteo',
  trapezius: 'trapézio',
  latissimus: 'grande dorsal',
  sternocleidomastoid: 'esternocleidomastóideo',
  gastrocnemius: 'gastrocnémio',
  soleus: 'sóleo',
  sartorius: 'costureiro',
  gracilis: 'grácil',
};

function _stripTechnicalSuffixes(raw) {
  let s = String(raw || '').trim();
  let prev = '';
  while (s && s !== prev) {
    prev = s;
    s = s
      .replace(/(?:_\d+|\.\d+)$/i, '')
      .replace(/(?:\.(r|l|j|o|i|t|g|or|ol|ir|il|er|el|s)|_(r|l))$/i, '')
      .trim();
  }
  return s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}

function _capitalizeFirst(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function _translateTokens(phrase) {
  let out = String(phrase || '').trim();
  for (const [pattern, replacement] of ANATOMY_PHRASE_PT) {
    out = out.replace(pattern, replacement);
  }
  return out
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const clean = token.toLowerCase().replace(/[^a-z-]/g, '');
      if (!clean) return token;
      if (ORDINAL_MASC_PT[clean]) return ORDINAL_MASC_PT[clean];
      if (ANATOMY_WORD_PT[clean]) return ANATOMY_WORD_PT[clean];
      return token.toLowerCase();
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function _translateAnatomyNameToPT(cleanedEnglish) {
  const clean = _stripTechnicalSuffixes(cleanedEnglish);
  if (!clean) return 'Estrutura anatómica';

  // Padrão "<ordinal> <adjetivo> bone" (ex: "Fifth metatarsal bone" -> "Quinto osso metatarso")
  const ordBoneMatch = clean.match(/^(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)\s+(.+?)\s+bone$/i);
  if (ordBoneMatch) {
    const ord = ORDINAL_MASC_PT[ordBoneMatch[1].toLowerCase()] || ordBoneMatch[1];
    const qualifier = _translateTokens(ordBoneMatch[2]);
    return _capitalizeFirst(`${ord} osso ${qualifier}`);
  }

  // Padrão "<ordinal> rib" (ex: "First rib" -> "Primeira costela")
  const ordRibMatch = clean.match(/^(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)\s+rib$/i);
  if (ordRibMatch) {
    const ord = ORDINAL_FEM_PT[ordRibMatch[1].toLowerCase()] || ordRibMatch[1];
    return _capitalizeFirst(`${ord} costela`);
  }

  // Padrão "<adjetivo> bone" (ex: "Zygomatic bone" -> "Osso zigomático")
  const boneMatch = clean.match(/^(.+?)\s+bone$/i);
  if (boneMatch) {
    return _capitalizeFirst(`osso ${_translateTokens(boneMatch[1])}`);
  }

  // Padrão "<nome> <tipo estrutural>" (muscle, artery, vein, nerve, ligament, tendon, joint, cartilage, gland, plexus)
  const headNounMap = {
    muscle: 'músculo',
    artery: 'artéria',
    vein: 'veia',
    nerve: 'nervo',
    ligament: 'ligamento',
    tendon: 'tendão',
    joint: 'articulação',
    articulation: 'articulação',
    cartilage: 'cartilagem',
    gland: 'glândula',
    plexus: 'plexo',
    fascia: 'fáscia',
  };
  const tailMatch = clean.match(/^(.+?)\s+(muscle|artery|vein|nerve|ligament|tendon|joint|articulation|cartilage|gland|plexus|fascia)$/i);
  if (tailMatch) {
    const noun = headNounMap[tailMatch[2].toLowerCase()];
    const rest = _translateTokens(tailMatch[1]);
    return _capitalizeFirst(`${noun} ${rest}`);
  }

  return _capitalizeFirst(_translateTokens(clean));
}

function _systemsForMesh(mesh) {
  if (mesh?.userData?.systemId) return [mesh.userData.systemId];
  const group = String(mesh?.userData?.subsystem || '');
  const name = String(mesh?.name || '');
  const classified = classifyAnatomyStructure(group, name);
  if (classified && SYSTEM_BY_ID[classified]) return [classified];
  const base = SYSTEMS
    .filter((system) => !system.match && system.groups.includes(group))
    .map((system) => system.id);
  return base.length ? base : ['uncategorized'];
}

function _filesForSystem(id) {
  const system = SYSTEM_BY_ID[id];
  if (!system) return [];
  return [...new Set(system.groups.flatMap((group) => FILES_BY_GROUP[group] || []))];
}

const MATERIALS = new Map();
function _material(sub, name) {
  const n = String(name || '').toLowerCase();
  let key = 'default';
  let color = 0xbfc7d1;
  if (sub === 'muscular') {
    key = /(fascia|tendon|aponeurosis|retinaculum)/.test(n) ? 'fascia' : 'muscle';
    color = key === 'fascia' ? 0xe6d8c3 : 0xb8322a;
  } else if (sub === 'skeletal') { key = 'bone'; color = 0xe8dec8; }
  else if (sub === 'insertions') { key = 'insertion'; color = 0xf4c7a1; }
  else if (sub === 'joints') { key = 'joint'; color = 0x7dd3fc; }
  else if (sub === 'lymphatic') { key = 'lymph'; color = 0xa78bfa; }
  else if (sub === 'regions') { key = 'region'; color = 0x38bdf8; }
  else if (sub === 'cardiovascular') {
    key = /(vein|vena|venous)/.test(n) ? 'vein' : 'artery';
    color = key === 'vein' ? 0x1d4ed8 : 0xc1121f;
  } else if (sub === 'nervous') {
    key = /(cortex|cerebr|cerebell|brain|lobe|encephal)/.test(n) ? 'cortex' : 'nerve';
    color = key === 'cortex' ? 0xd8b4a0 : 0xeab308;
  } else if (sub === 'digestive') { key = 'digestive'; color = 0xe9a36b; }
  else if (sub === 'respiratory') { key = 'respiratory'; color = 0xf28b9b; }
  else if (sub === 'urinary') { key = 'urinary'; color = 0xc084fc; }
  else if (sub === 'reproductive') { key = 'reproductive'; color = 0xec8ac4; }
  else if (sub === 'endocrine') { key = 'endocrine'; color = 0xfbbf24; }
  else if (sub === 'sensory') { key = 'sensory'; color = 0x67c7d4; }
  else if (sub === 'visceral') {
    if (/(liver|hepat)/.test(n)) { key = 'liver'; color = 0x7f1d1d; }
    else if (/(kidney|renal|adrenal)/.test(n)) { key = 'kidney'; color = 0x8b3a3a; }
    else if (/(lung|bronch|trachea)/.test(n)) { key = 'lung'; color = 0xd9777f; }
    else if (/(stomach|gaster|intestin|colon|rectum)/.test(n)) { key = 'gut'; color = 0xc97a72; }
    else { key = 'organ'; color = 0xc06a5a; }
  }
  if (!MATERIALS.has(key)) {
    MATERIALS.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }));
  }
  return { key, material: MATERIALS.get(key) };
}

function _cloneMaterial(m) {
  if (Array.isArray(m)) return m.map((x) => (x && typeof x.clone === 'function' ? x.clone() : x));
  return m && typeof m.clone === 'function' ? m.clone() : m;
}

function _normalizeName(raw) {
  return _stripTechnicalSuffixes(raw)
    .replace(/\s+/g, '_')
    .replace(/[\[\].:/]/g, '')
    .toLowerCase();
}

function _sanitizeName(raw) {
  return String(raw || '').replace(/\s+/g, '_').replace(/[\[\].:/]/g, '').toLowerCase();
}

function _candidateKeys(raw) {
  const s = String(raw || '');
  const out = new Set();
  const push = (v) => { if (v) out.add(v); };
  push(_normalizeName(s));
  push(_sanitizeName(s));
  const stripped = _stripTechnicalSuffixes(s);
  push(_normalizeName(stripped));
  push(_sanitizeName(stripped));
  const noSide = s.replace(/[._](r|l|j|g|s)$/i, '');
  push(_normalizeName(noSide));
  push(_sanitizeName(noSide));
  const noNum = s.replace(/(?:_\d+|\.\d+)$/, '');
  push(_normalizeName(noNum));
  push(_sanitizeName(noNum));
  return out;
}

const DOM_ATTR_KEYS = new Set([
  'id', 'type', 'title', 'placeholder', 'value', 'name', 'role',
  'hidden', 'disabled', 'checked', 'min', 'max', 'step', 'tabIndex',
]);

function _el(tag, styles = {}, html = '') {
  const e = document.createElement(tag);
  const { class: className, className: altClassName, ...rest } = styles || {};
  const resolved = className || altClassName;
  if (resolved) e.className = resolved;
  const css = {};
  for (const [k, v] of Object.entries(rest)) {
    if (v === undefined) continue;
    if (k.startsWith('aria-') || k.startsWith('data-') || DOM_ATTR_KEYS.has(k)) {
      if (typeof v === 'boolean') {
        if (v) e.setAttribute(k, '');
        if (k in e) e[k] = v;
      } else {
        e.setAttribute(k, String(v));
      }
    } else {
      css[k] = v;
    }
  }
  Object.assign(e.style, css);
  if (html) e.innerHTML = html;
  return e;
}

function _button(label, styles = {}) {
  return _el('button', {
    type: 'button',
    padding: '0.5rem 0.65rem',
    border: '1px solid #24445e',
    borderRadius: '6px',
    background: 'rgba(0,210,255,0.06)',
    color: '#cfe6f5',
    fontSize: '0.8rem',
    cursor: 'pointer',
    transition: 'all 0.15s',
    ...styles,
  }, label);
}

function _sectionTitle(text) {
  return _el('h3', { margin: '0 0 0.5rem', fontSize: '0.72rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#7ea8bf' }, text);
}

function _safeText(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export default function render(root) {
  const state = {
    metadata: null,
    indexByName: new Map(),
    entries: [],
    meshes: [],
    meshByName: new Map(),
    loaded: new Set(),
    loadingModels: new Map(),
    subsystems: {},
    selectedMesh: null,
    selectedInfo: null,
    mode: 'normal',
    expansion: 0,
    clipAxis: 'axial',
    running: false,
    disposed: false,
    recognition: null,
    listening: false,
    activeSystem: 'skeletal',
    outlinerExpanded: new Set(['skeletal']),
    labelsEnabled: true,
    transparency: false,
    dynamicLighting: true,
    clipBounds: null,
    showAllSubstructures: false,
    visibleSystems: new Set(['skeletal']),
    completeModel: false,
    rightView: 'inspector',
    chatMessages: [],
    chatLoading: false,
    chatMessageSequence: 0,
    chatSpeakingMessageId: null,
    labConversationId: `criza-lab-${Date.now()}`,
  };

  root.className = 'page criza-lab';
  document.body.classList.add('criza-lab-active');
  root.removeAttribute('style');
  root.innerHTML = '';

  const canvasStage = _el('div', { class: 'lab-canvas-stage' });
  const overlay = _el('div', { class: 'lab-loading-overlay' });
  const loadingText = _el('div', {}, 'A inicializar laboratório 3D...');
  const loadingBar = _el('div', { class: 'lab-loading-bar' });
  const loadingFill = _el('div', { class: 'lab-loading-fill' });
  loadingBar.appendChild(loadingFill);
  overlay.append(loadingText, loadingBar);

  try {
    const canvas = _el('canvas');
    const label = _el('div', { class: 'lab-hover-label' });
    canvasStage.append(canvas, overlay, label);

    const hudLayer = _el('div', { class: 'lab-hud-layer' });

    const topCorridor = _el('div', { class: 'lab-top-corridor' });
    const topbar = _el('header', { class: 'lab-topbar' }, `
      <div class="lab-topbar__title">
        <span class="lab-topbar__mark" aria-hidden="true">◇</span>
        <h1>Laboratório 3D</h1>
        <small data-topbar-structures>0 estruturas</small>
      </div>
      <div class="lab-topbar__actions">
        <button type="button" class="is-active" data-toggle-panel="left">◧ Corpo</button>
        <button type="button" class="is-active" data-toggle-panel="right">◨ Inspetor</button>
      </div>`);
    topCorridor.appendChild(topbar);

    const left = _el('aside', { class: 'lab-left' });
    const right = _el('aside', { class: 'lab-right' });

    const dpad = _el('div', { class: 'lab-dpad' }, `
      <button type="button" data-orbit="up" aria-label="Rodar para cima">^</button>
      <button type="button" data-orbit="left" aria-label="Rodar para a esquerda">&lt;</button>
      <button type="button" data-orbit="home" aria-label="Vista inicial" title="Vista inicial / Repor">⌂</button>
      <button type="button" data-orbit="right" aria-label="Rodar para a direita">&gt;</button>
      <button type="button" data-orbit="down" aria-label="Rodar para baixo">v</button>`);

    const quickViewport = _el('div', { class: 'lab-quick' }, `
      <button type="button" data-quick="fullscreen" title="Ecrã Inteiro">⛶</button>
      <button type="button" data-quick="focus" title="Focar Estrutura">◎</button>
      <button type="button" data-quick="xray" title="Modo Raio-X">◉</button>
      <button type="button" data-quick="center" title="Centralizar">⊕</button>`);

    const bottomCorridor = _el('div', { class: 'lab-bottom-corridor' });
    const modeBar = _el('div', { class: 'lab-modebar' }, `
      <button type="button" class="is-active" data-tool="rotate">Girar</button>
      <button type="button" data-tool="zoom">Zoom</button>
      <button type="button" data-tool="pan">Mover</button>
      <button type="button" data-tool="reset">Repor</button>`);

    const voiceHint = _el('div', { class: 'lab-voice-hint' });
    const centerPromptSlot = _el('div', { class: 'lab-center-prompt-slot' });

    const MIC_ICON_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/><line x1="8" x2="16" y1="22" y2="22"/></svg>';
    const MIC_STOP_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="3"/></svg>';

    const promptBar = _el('div', { class: 'lab-prompt-bar' });
    const chatInput = _el('input', { class: 'lab-prompt-input' });
    chatInput.type = 'text';
    chatInput.placeholder = 'Pergunte sobre a estrutura selecionada...';
    const sendBtn = _el('button', { type: 'button', class: 'lab-prompt-send' }, 'Enviar');
    const micBtn = _el('button', { type: 'button', class: 'lab-prompt-mic', 'aria-label': 'Perguntar por voz' }, MIC_ICON_SVG);
    promptBar.append(chatInput, sendBtn, micBtn);
    centerPromptSlot.appendChild(promptBar);

    bottomCorridor.append(modeBar, voiceHint, centerPromptSlot);

    hudLayer.append(topCorridor, left, right, dpad, quickViewport, bottomCorridor);
    root.append(canvasStage, hudLayer);

    const isCompactViewport = () => window.matchMedia('(max-width: 767px)').matches;

    function setPanelCollapsed(side, collapsed) {
      if (!collapsed && isCompactViewport()) {
        const other = side === 'left' ? 'right' : 'left';
        root.classList.add(`is-${other}-collapsed`);
        topbar.querySelector(`[data-toggle-panel="${other}"]`)?.classList.remove('is-active');
      }
      root.classList.toggle(`is-${side}-collapsed`, collapsed);
      topbar.querySelector(`[data-toggle-panel="${side}"]`)?.classList.toggle('is-active', !collapsed);
    }

    if (isCompactViewport()) {
      setPanelCollapsed('left', true);
      setPanelCollapsed('right', true);
    }

    topbar.querySelectorAll('[data-toggle-panel]').forEach((button) => {
      button.addEventListener('click', () => {
        const side = button.dataset.togglePanel;
        setPanelCollapsed(side, !root.classList.contains(`is-${side}-collapsed`));
      });
    });

    /* ── Esquerda: pesquisa e constituição do corpo ───────────────────── */
    left.appendChild(_sectionTitle('Pesquisa'));
    const searchInput = _el('input', { class: 'lab-search-input' });
    searchInput.type = 'search';
    searchInput.placeholder = 'Pesquisar estruturas...';
    searchInput.setAttribute('list', 'criza-lab-structures');
    const datalist = _el('datalist');
    datalist.id = 'criza-lab-structures';
    const searchResults = _el('div', { class: 'lab-search-results' });
    left.append(searchInput, datalist, searchResults);

    const bodyTitle = _sectionTitle('Constituição do Corpo');
    bodyTitle.style.marginTop = '0.85rem';
    left.appendChild(bodyTitle);

    const assembly = _el('div', { class: 'lab-assembly' });
    const assemblyHead = _el('div', { class: 'lab-assembly__head' }, `
      <span class="lab-assembly__count" data-assembly-count>1 / 15</span>
      <span class="lab-assembly__label" data-assembly-label>sistema visível</span>`);
    const assemblyBar = _el('div', { class: 'lab-assembly__bar' }, '<span data-assembly-fill style="width:11.1%"></span>');
    const assemblyActions = _el('div', { class: 'lab-assembly__actions' });
    const btnSkeleton = _button('Só esqueleto', { flex: '1', padding: '0.38rem 0.4rem', fontSize: '0.68rem' });
    const btnAll = _button('Montar tudo', { flex: '1', padding: '0.38rem 0.4rem', fontSize: '0.68rem' });
    assemblyActions.append(btnSkeleton, btnAll);
    assembly.append(assemblyHead, assemblyBar, assemblyActions);
    assembly.appendChild(_el('p', { class: 'lab-assembly__hint' }, 'Clique no nome ou no + para adicionar/remover; use a seta para expandir.'));
    left.appendChild(assembly);

    const systemsBox = _el('div', { display: 'flex', flexDirection: 'column', gap: '0.3rem' });
    left.appendChild(systemsBox);

    const clipDetails = _el('details', { class: 'lab-clip-details' });
    clipDetails.appendChild(_el('summary', {}, 'Corte Anatómico · Axial / Sagital / Coronal'));
    clipDetails.appendChild(_el('div', { class: 'lab-clip-axes' }, `
      <button type="button" class="is-active" data-clip-axis="axial">Axial <small>Y</small></button>
      <button type="button" data-clip-axis="sagital">Sagital <small>X</small></button>
      <button type="button" data-clip-axis="coronal">Coronal <small>Z</small></button>`));
    const sliderRow = _el('div', { display: 'flex', alignItems: 'center', gap: '0.5rem' });
    const slider = _el('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = '0';
    slider.style.cssText = 'flex:1;accent-color:#14b8a6;';
    const sliderValue = _el('span', { fontSize: '0.75rem', color: '#5eead4', minWidth: '38px', textAlign: 'right' }, '0%');
    sliderRow.append(slider, sliderValue);
    clipDetails.append(_el('label', { fontSize: '0.75rem', color: '#8fa9bd' }, 'Profundidade do corte (0%–100%)'), sliderRow);

    const modes = _el('div', { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.3rem' });
    const btnNormal = _button('Normal');
    const btnXray = _button('Raio-X');
    const btnIsolate = _button('Isolar');
    const btnHome = _button('Vista Inicial');
    modes.append(btnNormal, btnXray, btnIsolate, btnHome);
    clipDetails.appendChild(modes);
    left.appendChild(clipDetails);

    /* ── Direita: Inspetor + Chat Tutor Médico ────────────────────────── */
    const inspectorView = _el('div', { class: 'lab-inspector-view' }, `
      <div class="lab-inspector-head">
        <span class="lab-inspector-icon" data-insp-icon>◎</span>
        <div class="lab-inspector-title-wrap">
          <h2 data-insp-name>Nenhuma estrutura selecionada</h2>
          <p class="lab-inspector-latin" data-insp-latin></p>
        </div>
        <span class="lab-inspector-badge" data-insp-badge>● Inativo</span>
      </div>
      <p class="lab-inspector-desc" data-insp-description>Selecione uma estrutura no modelo 3D, numa das coleções ou use a pesquisa para começar.</p>
      <div class="lab-inspector-section">
        <h3>Controlos Rápidos</h3>
        <label class="lab-switch"><span>Mostrar Nomes Anatómicos</span><input type="checkbox" data-toggle-labels checked /></label>
        <label class="lab-switch"><span>Modo de Transparência</span><input type="checkbox" data-toggle-transparency /></label>
        <label class="lab-switch"><span>Iluminação Dinâmica</span><input type="checkbox" data-toggle-lighting checked /></label>
      </div>
      <div class="lab-inspector-section lab-ai-section">
        <h3>Análise Clínica</h3>
        <div class="lab-ai-actions">
          <button type="button" data-ai="explain">Explicar Estrutura</button>
          <button type="button" data-ai="function">Função Principal</button>
          <button type="button" data-ai="quiz">Quiz Prático 3D</button>
        </div>
      </div>
      <button type="button" class="lab-resume-chat" data-resume-chat hidden>💬 Continuar conversa com Tutor Médico →</button>`);

    const chatView = _el('div', { class: 'lab-chat-view' }, `
      <div class="lab-chat-header">
        <button type="button" class="lab-chat-back" data-chat-back>← Inspetor</button>
        <div class="lab-chat-title-wrap">
          <h2 class="lab-chat-title">Tutor Médico</h2>
          <p class="lab-chat-subtitle" data-chat-context>Laboratório 3D</p>
        </div>
      </div>
      <div class="lab-chat-messages" data-chat-messages></div>
      <div class="lab-chat-dock" data-chat-dock></div>`);
    chatView.hidden = true;

    right.append(inspectorView, chatView);

    const inspName = inspectorView.querySelector('[data-insp-name]');
    const inspLatin = inspectorView.querySelector('[data-insp-latin]');
    const inspBadge = inspectorView.querySelector('[data-insp-badge]');
    const inspIcon = inspectorView.querySelector('[data-insp-icon]');
    const inspDescription = inspectorView.querySelector('[data-insp-description]');
    const btnExplain = inspectorView.querySelector('[data-ai="explain"]');
    const btnFunction = inspectorView.querySelector('[data-ai="function"]');
    const btnQuiz = inspectorView.querySelector('[data-ai="quiz"]');
    const btnResumeChat = inspectorView.querySelector('[data-resume-chat]');

    const btnChatBack = chatView.querySelector('[data-chat-back]');
    const chatContextLabel = chatView.querySelector('[data-chat-context]');
    const chatMessagesBox = chatView.querySelector('[data-chat-messages]');
    const chatDock = chatView.querySelector('[data-chat-dock]');

    function _activeContextTitle() {
      if (state.selectedInfo?.name_pt) return state.selectedInfo.name_pt;
      if (state.selectedMesh?.name) return _formatMeshName(state.selectedMesh.name);
      if (state.activeSystem && SYSTEM_LABEL[state.activeSystem]) return `Sistema ${SYSTEM_LABEL[state.activeSystem]}`;
      return 'Laboratório 3D';
    }

    function setRightView(view) {
      const isChat = view === 'chat';
      state.rightView = isChat ? 'chat' : 'inspector';
      inspectorView.hidden = isChat;
      chatView.hidden = !isChat;
      right.classList.toggle('is-chat-mode', isChat);

      if (isChat) {
        setPanelCollapsed('right', false);
        centerPromptSlot.hidden = true;
        promptBar.classList.add('is-docked');
        chatDock.appendChild(promptBar);
        chatContextLabel.textContent = _activeContextTitle();
        chatMessagesBox.scrollTop = chatMessagesBox.scrollHeight;
      } else {
        promptBar.classList.remove('is-docked');
        centerPromptSlot.appendChild(promptBar);
        centerPromptSlot.hidden = false;
        const count = state.chatMessages.length;
        btnResumeChat.hidden = count === 0;
        if (count > 0) {
          btnResumeChat.textContent = `💬 Voltar ao Tutor Médico (${Math.ceil(count / 2)}) →`;
        }
      }
    }

    btnChatBack.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      setRightView('inspector');
    });
    btnResumeChat.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      setRightView('chat');
    });

    function renderChatMessages() {
      chatMessagesBox.innerHTML = '';
      state.chatMessages.forEach((msg) => {
        const wrapper = _el('div', { class: `lab-chat-msg lab-chat-msg--${msg.role}` });
        if (msg.role === 'assistant') {
          wrapper.appendChild(_el('span', { class: 'lab-chat-role' }, _safeText(msg.agentName || 'Tutor Médico')));
          const bubble = _el('div', { class: `lab-chat-bubble${msg.isError ? ' is-error' : ''}` });
          bubble.innerHTML = msg.isError ? _safeText(msg.content) : renderMarkdown(msg.content);
          wrapper.appendChild(bubble);
          if (!msg.isError && msg.id) {
            const audioActions = _el('div', { class: 'lab-chat-audio-actions' });
            const audioButton = _el('button', {
              type: 'button',
              class: 'lab-chat-audio-button',
              'aria-label': 'Reproduzir áudio da resposta',
            });
            const stopButton = _el('button', {
              type: 'button',
              class: 'lab-chat-audio-button lab-chat-audio-button--stop',
              'aria-label': 'Parar reprodução de áudio',
              hidden: true,
            }, '■ Parar');
            audioButton.dataset.messageId = msg.id;
            stopButton.dataset.messageId = msg.id;
            const active = state.chatSpeakingMessageId === msg.id;
            const paused = active && voiceStore.getState().status === VoiceStates.PAUSED;
            audioButton.textContent = active ? (paused ? '▶ Continuar' : 'Ⅱ Pausar') : '▶ Ouvir resposta';
            audioButton.classList.toggle('is-playing', active && !paused);
            stopButton.hidden = !active;
            audioButton.addEventListener('click', async () => {
              const sameMessage = state.chatSpeakingMessageId === msg.id;
              const status = voiceStore.getState().status;
              if (sameMessage && status === VoiceStates.SPEAKING) {
                voiceEngine.pauseSpeaking();
                return;
              }
              if (sameMessage && status === VoiceStates.PAUSED) {
                voiceEngine.resumeSpeaking();
                return;
              }
              voiceEngine.stopSpeaking();
              state.chatSpeakingMessageId = msg.id;
              try {
                await voiceEngine.speak(msg.content);
              } catch (error) {
                console.error('[Lab] Erro ao reproduzir resposta:', error);
                state.chatSpeakingMessageId = null;
                renderChatMessages();
              }
            });
            stopButton.addEventListener('click', () => {
              if (state.chatSpeakingMessageId !== msg.id) return;
              voiceEngine.stopSpeaking();
              state.chatSpeakingMessageId = null;
              renderChatMessages();
            });
            audioActions.append(audioButton, stopButton);
            wrapper.appendChild(audioActions);
          }
        } else {
          const bubble = _el('div', { class: 'lab-chat-bubble' }, _safeText(msg.content));
          wrapper.appendChild(bubble);
        }
        chatMessagesBox.appendChild(wrapper);
      });

      if (state.chatLoading) {
        const loadingMsg = _el('div', { class: 'lab-chat-msg lab-chat-msg--assistant' });
        loadingMsg.appendChild(_el('span', { class: 'lab-chat-role' }, 'Tutor Médico'));
        loadingMsg.appendChild(_el('div', { class: 'lab-chat-bubble' }, '<em style="color:#94a3b8">A analisar e preparar resposta...</em>'));
        chatMessagesBox.appendChild(loadingMsg);
      }
      chatMessagesBox.scrollTop = chatMessagesBox.scrollHeight;
    }

    const syncLabAudioControls = (voiceState) => {
      const speaking = voiceState.status === VoiceStates.SPEAKING;
      const paused = voiceState.status === VoiceStates.PAUSED;
      if (!speaking && !paused) state.chatSpeakingMessageId = null;
      chatMessagesBox.querySelectorAll('.lab-chat-audio-button').forEach((button) => {
        const active = state.chatSpeakingMessageId === button.dataset.messageId && (speaking || paused);
        const isStop = button.classList.contains('lab-chat-audio-button--stop');
        if (isStop) {
          button.hidden = !active;
          return;
        }
        button.textContent = active ? (paused ? '▶ Continuar' : 'Ⅱ Pausar') : '▶ Ouvir resposta';
        button.classList.toggle('is-playing', active && !paused);
        button.setAttribute('aria-label', active ? (paused ? 'Continuar reprodução de áudio' : 'Pausar reprodução de áudio') : 'Reproduzir áudio da resposta');
      });
    };
    const unsubscribeLabVoice = voiceStore.subscribe(syncLabAudioControls);

    /* ── Three.js ─────────────────────────────────────────────────────── */
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.localClippingEnabled = true;

    const clipPlanes = {
      axial: new THREE.Plane(new THREE.Vector3(0, -1, 0), 100),
      sagital: new THREE.Plane(new THREE.Vector3(-1, 0, 0), 100),
      coronal: new THREE.Plane(new THREE.Vector3(0, 0, -1), 100),
    };

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030b17);
    scene.fog = new THREE.FogExp2(0x030b17, 0.012);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 100);
    camera.position.set(0, 1.0, 2.7);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.1;
    controls.minDistance = 0.3;
    controls.maxDistance = 9;
    controls.target.set(0, 1.0, 0);
    controls.update();

    let needsRender = true;
    let animationFrameId = 0;
    function invalidate() {
      needsRender = true;
      if (state.running && !state.disposed && !animationFrameId) {
        animationFrameId = requestAnimationFrame(animate);
      }
    }
    const cameraTransition = {
      active: false,
      startTime: 0,
      duration: 450,
      startPos: new THREE.Vector3(),
      targetPos: new THREE.Vector3(),
      startLookAt: new THREE.Vector3(),
      targetLookAt: new THREE.Vector3(),
    };
    controls.addEventListener('start', () => {
      cameraTransition.active = false;
      controls.enableDamping = true;
      invalidate();
    });
    controls.addEventListener('change', () => { invalidate(); });

    scene.add(new THREE.HemisphereLight(0xf2f8ff, 0x14283a, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(2.5, 4, 3.5);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xc7e6ff, 0.65);
    fill.position.set(-3.5, 2, 1.5);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(CYAN, 1.1);
    rim.position.set(-2, 2.5, -3.5);
    scene.add(rim);

    const platform = new THREE.Group();
    platform.name = 'holographic-platform';
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 1.32, 96), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    platform.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.32, 96), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    platform.add(disc);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.42, 64), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.002;
    platform.add(inner);
    scene.add(platform);

    const bodyGroup = new THREE.Group();
    bodyGroup.name = 'z-anatomy-body';
    bodyGroup.rotation.set(0, 0, -Math.PI / 2);
    scene.add(bodyGroup);
    for (const s of SUBSYSTEMS) {
      const g = new THREE.Group();
      g.name = `subsystem-${s.id}`;
      state.subsystems[s.id] = g;
      bodyGroup.add(g);
    }

    const draco = new DRACOLoader();
    draco.setDecoderPath('/draco/');
    draco.setWorkerLimit(Math.max(1, Math.min(2, Math.floor((navigator.hardwareConcurrency || 4) / 2))));
    draco.preload();
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);

    function _setProgress(pct, text) {
      loadingFill.style.width = `${Math.min(100, Math.max(4, pct))}%`;
      if (text) loadingText.textContent = text;
    }

    function _subsystemForUrl(url) {
      return SUBSYSTEMS.find((s) => String(url).includes(`/${s.id}/`))?.id || 'visceral';
    }

    function _formatMeshName(rawName) {
      const raw = String(rawName || '').trim();
      if (!raw) return 'Estrutura anatómica';
      for (const k of _candidateKeys(raw)) {
        const found = state.indexByName.get(k);
        if (found?.name_pt) return found.name_pt;
      }
      return _translateAnatomyNameToPT(raw);
    }

    function _registerMesh(mesh, url) {
      if (!mesh || !mesh.isMesh) return;
      const extras = mesh.userData || {};
      const rawName = String(extras.source_name || extras.name_en || extras.anatomy_name || mesh.name || 'Estrutura').trim();
      const indexedEntry = [..._candidateKeys(rawName), ..._candidateKeys(mesh.name)]
        .map((key) => state.indexByName.get(key))
        .find(Boolean);
      const sourceName = String(
        extras.source_name || extras.name_en || extras.anatomy_name || indexedEntry?.name_en || rawName
      ).trim();
      const moduleGroup = String(indexedEntry?.module || '').split('/')[0].toLowerCase();
      const declaredGroup = String(extras.system_subsystem || extras.subsystem || moduleGroup || '').toLowerCase();
      const sub = FILES_BY_GROUP[declaredGroup] ? declaredGroup : _subsystemForUrl(url);
      mesh.name = sourceName;
      mesh.userData.subsystem = sub;
      mesh.userData.sourceName = sourceName;
      mesh.userData.isFascia = /fascia|tendon|aponeurosis|retinaculum/i.test(sourceName);
      if (!mesh.userData.originalMaterial) mesh.userData.originalMaterial = _cloneMaterial(mesh.material);
      const systemId = classifyAnatomyStructure(sub, sourceName) || sub;
      mesh.userData.systemId = systemId;
      const spec = _material(systemId, sourceName);
      mesh.material = spec.material.clone();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => { if (m && m.emissive) m.emissiveIntensity = 0; });
      mesh.visible = true;
      state.meshes.push(mesh);
      _candidateKeys(sourceName).forEach((k) => { if (!state.meshByName.has(k)) state.meshByName.set(k, mesh); });
    }

    function _registerCompleteMesh(mesh) {
      if (!mesh || !mesh.isMesh) return;
      const extras = mesh.userData || {};
      const systemIndex = Number(extras.system_index || 0);
      const system = SYSTEMS.find((item) => Number(item.number) === systemIndex);
      const legacySystemId = system?.id || 'uncategorized';
      const subsystem = extras.system_subsystem || system?.groups?.[0] || 'visceral';
      const sourceName = String(extras.source_name || mesh.name || 'Estrutura').trim();
      const classifiedSystemId = classifyAnatomyStructure(subsystem, sourceName);
      const systemId = classifiedSystemId || legacySystemId;
      mesh.userData.systemId = systemId;
      mesh.userData.systemIndex = systemIndex;
      mesh.userData.subsystem = subsystem;
      mesh.userData.sourceName = sourceName;
      mesh.userData.isFascia = /fascia|tendon|aponeurosis|retinaculum/i.test(sourceName);
      mesh.name = sourceName;
      const spec = _material(systemId === 'uncategorized' ? subsystem : systemId, sourceName);
      mesh.material = spec.material.clone();
      mesh.userData.originalMaterial = spec.material;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => { if (m && m.emissive) m.emissiveIntensity = 0; });
      mesh.visible = state.visibleSystems.has(systemId);
      state.meshes.push(mesh);
      _candidateKeys(sourceName).forEach((k) => { if (!state.meshByName.has(k)) state.meshByName.set(k, mesh); });
    }

    async function _isValidBinaryAsset(url) {
      try {
        const resp = await fetch(url, { method: 'HEAD' });
        if (!resp.ok) return false;
        const ct = String(resp.headers.get('content-type') || '').toLowerCase();
        return !ct.includes('text/html');
      } catch {
        return false;
      }
    }

    async function loadCompleteModel() {
      if (state.loaded.has(COMPLETE_MODEL_URL)) return true;
      try {
        let completeAvailable = null;
        try {
          const manifestResp = await fetch('/api/anatomy/manifest');
          if (manifestResp.ok) {
            const ct = String(manifestResp.headers.get('content-type') || '').toLowerCase();
            if (ct.includes('application/json')) {
              const manifest = await manifestResp.json();
              completeAvailable = Boolean(manifest?.completeModel);
            }
          }
        } catch {
          completeAvailable = null;
        }

        if (completeAvailable === false) return false;
        if (completeAvailable === null && !(await _isValidBinaryAsset(COMPLETE_MODEL_URL))) {
          return false;
        }

        const gltf = await new Promise((resolve, reject) => {
          loader.load(COMPLETE_MODEL_URL, resolve, (xhr) => {
            if (xhr.total) _setProgress(Math.round((xhr.loaded / xhr.total) * 100), 'A carregar corpo anatómico completo...');
          }, reject);
        });
        const sceneObj = gltf?.scene || gltf;
        if (!sceneObj || typeof sceneObj.traverse !== 'function') return false;
        bodyGroup.add(sceneObj);
        sceneObj.updateMatrixWorld(true);
        sceneObj.traverse((node) => {
          node.visible = true;
          if (node.isMesh) {
            _registerCompleteMesh(node);
          }
        });
        state.loaded.add(COMPLETE_MODEL_URL);
        state.completeModel = true;
        return true;
      } catch (err) {
        console.warn('[Lab] Modelo completo indisponível; a usar módulos anatómicos:', err?.message || err);
        return false;
      }
    }

    async function addModel(url) {
      if (state.loaded.has(url)) return true;
      if (state.loadingModels.has(url)) return state.loadingModels.get(url);

      const loadingTask = (async () => {
        try {
          const gltf = await new Promise((resolve, reject) => {
            loader.load(url, resolve, (xhr) => {
              if (xhr.total) _setProgress(Math.round((xhr.loaded / xhr.total) * 100), 'A carregar anatomia...');
            }, reject);
          });
          const sceneObj = gltf?.scene || gltf;
          if (!sceneObj || typeof sceneObj.traverse !== 'function') return false;
          bodyGroup.add(sceneObj);
          sceneObj.updateMatrixWorld(true);
          sceneObj.traverse((node) => {
            node.visible = true;
            if (node.isMesh) _registerMesh(node, url);
          });
          state.subsystems[_subsystemForUrl(url)].add(sceneObj);
          state.loaded.add(url);
          return true;
        } catch (err) {
          console.warn('[Lab] Falha ao carregar módulo anatómico:', url, err);
          return false;
        } finally {
          state.loadingModels.delete(url);
        }
      })();
      state.loadingModels.set(url, loadingTask);
      return loadingTask;
    }

    function fitBodyGroupToPlatform() {
      const angles = [0, Math.PI / 2, -Math.PI / 2, Math.PI];
      const markers = state.metadata?.markers || {};
      const isHead = /^(root of nose|upper lip|upper eyelid|zygomatic process of frontal bone|squamous part of frontal bone|superior temporal line)/i;
      const isFoot = /^(tuberosity of distal phalanx of foot|tuberosity of navicular bone|tuberosity of cuboid bone|talar sulcus|sustentaculum tali|tarsal sinus)/i;
      const isFront = /^(root of nose|upper lip|upper eyelid|sternal angle|xiphoid process)/i;
      const isBack = /^(spinous process|supreme nuchal line|superior nuchal line|posterior surface of)/i;
      const refs = { head: [], foot: [], front: [], back: [] };
      Object.entries(markers).forEach(([name, m]) => {
        const p = m?.position;
        if (!Array.isArray(p) || p.length < 3) return;
        if (Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2]) < 0.01) return;
        const v = new THREE.Vector3(p[0], p[1], p[2]);
        if (isHead.test(name)) refs.head.push(v);
        if (isFoot.test(name)) refs.foot.push(v);
        if (isFront.test(name)) refs.front.push(v);
        if (isBack.test(name)) refs.back.push(v);
      });
      const axis = (arr, euler, component) => {
        if (!arr.length) return null;
        let sum = 0;
        arr.forEach((v) => { sum += v.clone().applyEuler(euler)[component]; });
        return sum / arr.length;
      };

      let best = null;
      for (const rx of angles) {
        for (const ry of angles) {
          for (const rz of angles) {
            bodyGroup.rotation.set(rx, ry, rz);
            bodyGroup.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(bodyGroup);
            if (box.isEmpty()) continue;
            const candidate = box.getSize(new THREE.Vector3());
            if (!(candidate.y > candidate.x && candidate.y > candidate.z)) continue;
            const euler = new THREE.Euler(rx, ry, rz);
            const headY = axis(refs.head, euler, 'y');
            const footY = axis(refs.foot, euler, 'y');
            const frontZ = axis(refs.front, euler, 'z');
            const backZ = axis(refs.back, euler, 'z');
            let score = candidate.y;
            if (headY != null && footY != null) score += headY > footY ? 100 : -100;
            if (frontZ != null && backZ != null) score += frontZ > backZ ? 10 : -10;
            if (!best || score > best.score) best = { rx, ry, rz, score };
          }
        }
      }
      if (!best) best = { rx: -Math.PI / 2, ry: 0, rz: 0 };

      bodyGroup.rotation.set(best.rx, best.ry, best.rz);
      bodyGroup.rotation.z += Math.PI;
      bodyGroup.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(bodyGroup);
      if (box.isEmpty()) return;
      const rawSize = box.getSize(new THREE.Vector3());
      const scale = 2.0 / Math.max(rawSize.x, rawSize.y, rawSize.z);
      bodyGroup.scale.setScalar(scale);
      bodyGroup.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(bodyGroup);
      const center = scaledBox.getCenter(new THREE.Vector3());
      bodyGroup.position.set(-center.x, -scaledBox.min.y, -center.z);
      bodyGroup.updateMatrixWorld(true);
      state.clipBounds = new THREE.Box3().setFromObject(bodyGroup).clone();
      camera.position.set(0, 1.0, 2.7);
      controls.target.set(0, 1.0, 0);
      controls.update();
    }

    function fitCompleteModel() {
      bodyGroup.rotation.set(0, 0, 0);
      bodyGroup.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(bodyGroup);
      if (box.isEmpty()) return;
      const rawSize = box.getSize(new THREE.Vector3());
      const scale = 2.0 / Math.max(rawSize.x, rawSize.y, rawSize.z);
      bodyGroup.scale.setScalar(scale);
      bodyGroup.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(bodyGroup);
      const center = scaledBox.getCenter(new THREE.Vector3());
      bodyGroup.position.set(-center.x, -scaledBox.min.y, -center.z);
      bodyGroup.updateMatrixWorld(true);
      state.clipBounds = new THREE.Box3().setFromObject(bodyGroup).clone();
      camera.position.set(0, 1.0, 2.7);
      controls.target.set(0, 1.0, 0);
      controls.update();
    }

    function _meshesForSystem(id) {
      return state.meshes.filter((mesh) => _systemsForMesh(mesh).includes(id));
    }

    function _collectionMeshes(id) {
      const system = SYSTEM_BY_ID[id];
      const direct = _meshesForSystem(id);
      if (direct.length || !system?.groups.length || system?.match) return direct;
      return state.meshes.filter((mesh) => system.groups.includes(mesh.userData.subsystem));
    }

    function _expectedStructureCount(id) {
      const system = SYSTEM_BY_ID[id];
      if (!system?.groups?.length || !state.entries.length) return 0;
      return state.entries.filter((entry) => {
        const group = String(entry.module || '').split('/')[0].toLowerCase();
        if (!system.groups.includes(group)) return false;
        const classified = classifyAnatomyStructure(group, entry.name_en || '');
        return classified === id || (!classified && group === id);
      }).length;
    }

    function _isMeshRenderedVisible(mesh) {
      if (!mesh || !mesh.visible) return false;
      let node = mesh.parent;
      while (node) {
        if (node.visible === false) return false;
        node = node.parent;
      }
      return true;
    }

    function _isSystemCurrentlyVisible(id) {
      if (!state.visibleSystems.has(id)) return false;
      return _collectionMeshes(id).some((mesh) => _isMeshRenderedVisible(mesh));
    }

    function _getVisibleSystemCount() {
      return SYSTEMS.filter((system) => _isSystemCurrentlyVisible(system.id)).length;
    }

    function updateAssembly() {
      const visible = _getVisibleSystemCount();
      const count = root.querySelector('[data-assembly-count]');
      const labelEl = root.querySelector('[data-assembly-label]');
      const fillEl = root.querySelector('[data-assembly-fill]');
      if (count) count.textContent = `${visible} / ${SYSTEMS.length}`;
      if (labelEl) labelEl.textContent = visible === 1 ? 'sistema visível' : 'sistemas visíveis';
      if (fillEl) fillEl.style.width = `${(visible / SYSTEMS.length) * 100}%`;
    }

    function _applyVisibility() {
      if (state.mode === 'isolated' && state.selectedMesh) {
        state.meshes.forEach((mesh) => { mesh.visible = mesh === state.selectedMesh; });
        invalidate();
        return;
      }
      SUBSYSTEMS.forEach((item) => {
        const group = state.subsystems[item.id];
        if (!group) return;
        group.visible = SYSTEMS.some((system) => state.visibleSystems.has(system.id) && system.groups.includes(item.id));
      });
      state.meshes.forEach((mesh) => {
        const systemId = mesh.userData.systemId;
        if (systemId) {
          mesh.visible = state.visibleSystems.has(systemId);
        } else {
          const ids = _systemsForMesh(mesh);
          mesh.visible = ids.some((id) => state.visibleSystems.has(id));
        }
      });
      invalidate();
    }

    function setSystemVisible(id, visible) {
      if (!SYSTEM_BY_ID[id]) return;
      if (visible) {
        if (id === 'muscular') state.visibleSystems.delete('regions');
        state.visibleSystems.add(id);
      } else {
        state.visibleSystems.delete(id);
      }
      if (!visible && state.activeSystem === id) {
        state.activeSystem = SYSTEMS.find((system) => _isSystemCurrentlyVisible(system.id))?.id || 'all';
      }
      if (!visible && state.selectedMesh && _systemsForMesh(state.selectedMesh).includes(id)) {
        const cleared = state.selectedMesh;
        state.selectedMesh = null;
        state.selectedInfo = null;
        label.style.display = 'none';
        const mats = Array.isArray(cleared.material) ? cleared.material : [cleared.material];
        mats.forEach((m) => { if (m?.emissive) m.emissive.setHex(0x000000); });
      }
      _applyVisibility();
      renderOutliner();
      updateAssembly();
      updateFooter();
    }

    async function showOnlySkeleton() {
      if (state.mode === 'isolated') _setMode('normal');
      state.visibleSystems = new Set(['skeletal']);
      state.outlinerExpanded = new Set(['skeletal']);
      state.selectedMesh = null;
      state.selectedInfo = null;
      label.style.display = 'none';
      await selectSystem('skeletal');
    }

    async function showAllSystems() {
      if (state.mode === 'isolated') _setMode('normal');
      if (!state.completeModel) {
        const missing = SYSTEMS
          .filter((s) => s.id !== 'regions')
          .flatMap((s) => _filesForSystem(s.id))
          .filter((file) => !state.loaded.has(file));
        const uniqueMissing = [...new Set(missing)];
        for (let index = 0; index < uniqueMissing.length; index += 1) {
          const file = uniqueMissing[index];
          _setProgress(15 + Math.round(((index + 1) / uniqueMissing.length) * 80), `A carregar ${index + 1}/${uniqueMissing.length}: ${SUBSYSTEM_LABEL[_subsystemForUrl(file)] || 'anatomia'}...`);
          await addModel(file);
        }
      }
      state.visibleSystems = new Set(
        SYSTEMS
          .filter((system) => system.id !== 'regions' && _collectionMeshes(system.id).length > 0)
          .map((system) => system.id)
      );
      state.outlinerExpanded = new Set(SYSTEMS.map((system) => system.id));
      _applyVisibility();
      _applyMaterials();
      renderOutliner();
      updateAssembly();
      updateFooter();
    }

    btnSkeleton.addEventListener('click', () => { showOnlySkeleton(); });
    btnAll.addEventListener('click', () => { showAllSystems(); });

    function _activeClippingPlanes() {
      return state.expansion > 0 && state.clipBounds ? [clipPlanes[state.clipAxis]] : [];
    }

    function _updateClipping(forceApply = false) {
      const box = state.clipBounds;
      if (!box) return;
      const amount = state.expansion / 100;
      clipPlanes.axial.constant = box.max.y - (box.max.y - box.min.y) * amount;
      clipPlanes.sagital.constant = box.max.x - (box.max.x - box.min.x) * amount;
      clipPlanes.coronal.constant = box.max.z - (box.max.z - box.min.z) * amount;
      const planes = _activeClippingPlanes();
      const sample = state.meshes.find((mesh) => mesh.material);
      const sampleMat = sample ? (Array.isArray(sample.material) ? sample.material[0] : sample.material) : null;
      const hasPlanes = Boolean(sampleMat?.clippingPlanes?.length);
      if (forceApply || (planes.length > 0) !== hasPlanes) _applyMaterials();
      invalidate();
    }

    function _applyMaterials() {
      const clippingPlanes = _activeClippingPlanes();
      state.meshes.forEach((mesh) => {
        const base = mesh.userData.originalMaterial;
        if (!base) return;
        const src = Array.isArray(base) ? base : [base];
        let mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        if (mats.length !== src.length) {
          mesh.material = _cloneMaterial(base);
          mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        }
        mats.forEach((m, i) => {
          const original = src[i] || src[0];
          if (!m || !original) return;
          if ('color' in m && 'color' in original) m.color.copy(original.color);
          if (m.emissive) m.emissive.setHex(0x000000);
          m.transparent = state.transparency;
          m.opacity = state.transparency ? 0.32 : 1;
          m.depthWrite = !state.transparency;
          m.clippingPlanes = clippingPlanes;
          m.clipShadows = true;
          m.needsUpdate = true;
        });
      });
      _applyVisibility();
      if (state.mode === 'xray' || state.transparency) {
        state.meshes.forEach((m) => {
          if (m === state.selectedMesh || !m.visible) return;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((x) => {
            if (!x) return;
            x.transparent = true;
            x.opacity = state.mode === 'xray' ? 0.12 : 0.32;
            x.depthWrite = false;
            x.needsUpdate = true;
          });
        });
        if (state.selectedMesh) {
          const mats = Array.isArray(state.selectedMesh.material) ? state.selectedMesh.material : [state.selectedMesh.material];
          mats.forEach((m) => {
            if (!m || !m.emissive) return;
            m.emissive.setHex(CYAN);
            m.emissiveIntensity = 0.5;
          });
        }
      }
    }

    function _resolveInfo(mesh) {
      const raw = mesh?.name || '';
      const keys = [..._candidateKeys(raw)];
      for (const k of keys) {
        const found = state.indexByName.get(k);
        if (found) return found;
      }
      for (const k of keys) {
        if (k.length < 5) continue;
        for (const [idxKey, entry] of state.indexByName) {
          if (idxKey === k || idxKey.startsWith(k) || k.startsWith(idxKey)) return entry;
        }
      }
      const cleanEn = _stripTechnicalSuffixes(raw);
      const translatedPt = _translateAnatomyNameToPT(cleanEn);
      return {
        name_pt: translatedPt,
        name_la: cleanEn,
        name_en: raw,
        ta2_id: '—',
        subsystem: mesh?.userData?.subsystem || 'visceral',
        module: '',
      };
    }

    function _showInfo(info, mesh) {
      const previous = state.selectedMesh;
      state.selectedInfo = info;
      state.selectedMesh = mesh || null;
      const displayName = info?.name_pt || (mesh ? _formatMeshName(mesh.name) : 'Nenhuma estrutura selecionada');
      inspName.textContent = displayName;
      inspLatin.textContent = info?.name_la && info.name_la !== displayName ? info.name_la : '';
      inspBadge.textContent = mesh ? '● Ativo' : '● Inativo';
      inspBadge.classList.toggle('is-active', Boolean(mesh));
      inspIcon.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2">${SYSTEM_BY_ID[mesh?.userData?.subsystem]?.icon || SYSTEMS[0].icon}</svg>`;
      const systemId = mesh ? _systemsForMesh(mesh)[0] : null;
      const system = systemId ? SYSTEM_BY_ID[systemId] : null;
      inspDescription.textContent = mesh
        ? `${displayName} — ${system?.description || 'Estrutura anatómica do corpo humano.'}`
        : 'Selecione uma estrutura no modelo 3D, numa das 9 coleções ou use a pesquisa para começar.';
      if (state.rightView === 'chat') {
        chatContextLabel.textContent = _activeContextTitle();
      }
      if (previous !== state.selectedMesh && (state.mode === 'xray' || state.mode === 'isolated' || state.transparency)) {
        _applyMaterials();
      }
    }

    function focusOnObject(mesh) {
      if (!mesh) return;
      const box = new THREE.Box3().setFromObject(mesh);
      if (box.isEmpty()) return;
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.08);
      const distance = Math.min(Math.max(maxDim * 2.8, 0.35), 2.2);

      const dir = new THREE.Vector3().subVectors(camera.position, controls.target).normalize();
      if (dir.lengthSq() < 0.001) dir.set(0, 0, 1);

      cameraTransition.startTime = performance.now();
      cameraTransition.startPos.copy(camera.position);
      cameraTransition.startLookAt.copy(controls.target);
      cameraTransition.targetLookAt.copy(center);
      cameraTransition.targetPos.copy(center).addScaledVector(dir, distance);
      cameraTransition.active = true;
      controls.enableDamping = false;
      invalidate();
    }

    function _setMode(mode) {
      state.mode = state.mode === mode ? 'normal' : mode;
      const active = { background: 'rgba(0,210,255,0.2)', borderColor: '#00d2ff', color: '#ffffff' };
      [btnNormal, btnXray, btnIsolate].forEach((b) => Object.assign(b.style, { background: 'rgba(0,210,255,0.06)', borderColor: '#24445e', color: '#cfe6f5' }));
      if (state.mode === 'xray') Object.assign(btnXray.style, active);
      if (state.mode === 'isolated') Object.assign(btnIsolate.style, active);
      if (state.mode === 'normal') Object.assign(btnNormal.style, active);
      _applyMaterials();
      invalidate();
    }

    /* ── Pesquisa TA2 ─────────────────────────────────────────────────── */
    state.metadataReady = (async () => {
      try {
        const resp = await fetch(METADATA_URL);
        const contentType = String(resp.headers.get('content-type') || '').toLowerCase();
        if (resp.ok && !contentType.includes('text/html')) {
          state.metadata = await resp.json();
          const registerIndex = (name, entry) => {
            _candidateKeys(name).forEach((k) => { if (!state.indexByName.has(k)) state.indexByName.set(k, entry); });
          };
          const organs = state.metadata.organs || {};
          Object.entries(organs).forEach(([name, info]) => {
            const entry = { ...info, name_en: info.name_en || name };
            state.entries.push(entry);
            registerIndex(name, entry);
            registerIndex(info.name_en || name, entry);
          });
          const markers = state.metadata.markers || {};
          Object.entries(markers).forEach(([name, m]) => {
            const entry = { name_pt: m.label_pt, name_la: m.label_la, name_en: m.target || name, ta2_id: '—', subsystem: 'visceral', module: '' };
            registerIndex(name, entry);
            registerIndex(m.target, entry);
          });
          state.entries.slice(0, 4000).forEach((e) => {
            const opt = document.createElement('option');
            opt.value = `${e.name_pt} — ${e.name_la}`;
            datalist.appendChild(opt);
          });
        }
      } catch (err) {
        console.warn('[Lab] Índice TA2 indisponível:', err);
      }
    })();

    function _runSearch(query) {
      const q = String(query || '').trim().toLowerCase();
      searchResults.innerHTML = '';
      if (!q || q.length < 2) return;
      const hits = state.entries.filter((e) => `${e.name_pt} ${e.name_la} ${e.name_en}`.toLowerCase().includes(q)).slice(0, 12);
      hits.forEach((entry) => {
        const item = _el('button', { type: 'button', class: 'lab-search-hit' }, `${_safeText(entry.name_pt)} · ${_safeText(entry.name_la)}`);
        item.addEventListener('click', async () => {
          if (!state.completeModel) {
            const sub = SUBSYSTEMS.find((s) => entry.module?.includes(`/${s.id}/`));
            if (sub && (!state.loaded.has(sub.files[0]) || !state.subsystems[sub.id].visible)) {
              for (const f of sub.files) await addModel(f);
              const primarySys = SYSTEMS.find((system) => !system.match && system.groups.includes(sub.id));
              if (primarySys) state.visibleSystems.add(primarySys.id);
              _applyVisibility();
              _applyMaterials();
              renderOutliner();
              updateAssembly();
              updateFooter();
            }
          }
          let mesh = null;
          for (const k of _candidateKeys(entry.name_en || entry.name_pt)) {
            mesh = state.meshByName.get(k);
            if (mesh) break;
          }
          if (!mesh) mesh = state.meshes.find((m) => _sanitizeName(m.name).startsWith(_sanitizeName(entry.name_en || '').slice(0, 8)));
          if (mesh) {
            const sysId = mesh.userData?.systemId || _systemsForMesh(mesh)[0];
            if (sysId && SYSTEM_BY_ID[sysId] && !state.visibleSystems.has(sysId)) {
              state.visibleSystems.add(sysId);
              state.activeSystem = sysId;
              state.outlinerExpanded.add(sysId);
              _applyVisibility();
              _applyMaterials();
              renderOutliner();
              updateAssembly();
              updateFooter();
            }
          }
          _showInfo(entry, mesh);
          if (mesh) focusOnObject(mesh);
          searchResults.innerHTML = '';
          searchInput.value = '';
        });
        searchResults.appendChild(item);
      });
    }
    searchInput.addEventListener('input', (e) => _runSearch(e.target.value));

    async function _focusFromAction() {
      const action = consumeLabFocus();
      if (!action) return false;
      const wanted = String(action.label || action.target || '').trim();
      const target = String(action.target || '').trim();
      if (!wanted) return false;
      const exact = _sanitizeName(wanted);
      let entry = state.entries.find((item) => (
        [item.name_pt, item.name_la, item.name_en, target]
          .some((value) => _sanitizeName(value) === exact)
      ));
      if (!entry && wanted.length > 2) {
        entry = state.entries.find((item) => (
          `${item.name_pt} ${item.name_la} ${item.name_en}`.toLowerCase().includes(wanted.toLowerCase())
        )) || null;
      }
      if (!state.completeModel && entry?.module) {
        const sub = SUBSYSTEMS.find((s) => entry.module.includes(`/${s.id}/`));
        if (sub) {
          for (const file of sub.files) await addModel(file);
          const primarySys = SYSTEMS.find((system) => !system.match && system.groups.includes(sub.id));
          if (primarySys) state.visibleSystems.add(primarySys.id);
          _applyVisibility();
          _applyMaterials();
          renderOutliner();
          updateAssembly();
          updateFooter();
        }
      }
      const keys = entry
        ? [..._candidateKeys(entry.name_en || ''), ..._candidateKeys(entry.name_pt || ''), ..._candidateKeys(target)]
        : _candidateKeys(target);
      let mesh = null;
      for (const key of keys) {
        if (state.meshByName.has(key)) { mesh = state.meshByName.get(key); break; }
      }
      if (!mesh && target) {
        const stub = _sanitizeName(target).slice(0, 6);
        mesh = state.meshes.find((item) => _sanitizeName(item.name).includes(stub)) || null;
      }
      if (mesh) {
        const systemId = mesh.userData?.systemId || _systemsForMesh(mesh)[0];
        if (systemId && SYSTEM_BY_ID[systemId] && !state.visibleSystems.has(systemId)) {
          state.visibleSystems.add(systemId);
          state.activeSystem = systemId;
          state.outlinerExpanded.add(systemId);
          _applyVisibility();
          _applyMaterials();
          renderOutliner();
          updateAssembly();
          updateFooter();
        }
      }
      const info = entry || { name_pt: wanted, name_la: '', name_en: target, ta2_id: '—', subsystem: '' };
      _showInfo(info, mesh);
      searchInput.value = info.name_pt || wanted;
      if (mesh) focusOnObject(mesh);
      return true;
    }

    /* ── Outliner por sistema anatómico ────────────────────────────── */
    function renderOutliner() {
      systemsBox.innerHTML = '';
      const ids = [...SYSTEMS.map((system) => system.id), 'uncategorized'];
      ids.forEach((id) => {
        const system = SYSTEM_BY_ID[id];
        const meshes = _collectionMeshes(id);
        if (id === 'uncategorized' && !meshes.length) return;
        const files = system ? _filesForSystem(id) : [];
        const allFilesLoaded = files.length > 0 && files.every((file) => state.loaded.has(file));
        const displayedCount = allFilesLoaded ? meshes.length : Math.max(meshes.length, _expectedStructureCount(id));
        const visible = _isSystemCurrentlyVisible(id);
        const rowLabel = system ? `${system.number}. ${system.label}` : 'Outras / Não classificadas';
        const color = system?.color || '#94a3b8';
        const group = _el('div', { class: 'lab-outliner-group' });
        group.dataset.system = id;
        group.classList.toggle('is-selected', state.activeSystem === id);
        group.classList.toggle('is-visible', visible);
        group.classList.toggle('is-hidden', !visible);
        const head = _el('button', { type: 'button', class: 'lab-outliner-head' }, `
          <span class="lab-outliner-caret">${state.outlinerExpanded.has(id) ? '▾' : '▸'}</span>
          <span class="lab-outliner-dot" style="background:${color}"></span>
          <span class="lab-outliner-label" title="${system ? 'Adicionar ou remover do corpo' : 'Mostrar ou ocultar'}">${_safeText(rowLabel)}</span>
          <span class="lab-outliner-count">${displayedCount}</span>`);
        const eye = _el('button', { type: 'button', class: `lab-outliner-eye${visible ? ' is-on' : ''}` }, visible ? '✓' : '＋');
        eye.title = visible ? 'Remover do corpo' : 'Adicionar ao corpo';
        eye.setAttribute('aria-pressed', visible ? 'true' : 'false');
        const bar = _el('div', { class: 'lab-outliner-bar' });
        if (system) {
          const select = _el('button', { type: 'button', class: 'lab-outliner-select' }, '◎');
          select.title = 'Destacar sistema no modelo';
          select.addEventListener('click', (event) => {
            event.stopPropagation();
            selectSystem(id);
          });
          bar.append(head, select, eye);
        } else {
          bar.append(head, eye);
        }
        group.appendChild(bar);

        if (state.outlinerExpanded.has(id)) {
          const list = _el('div', { class: 'lab-outliner-list' });
          const shown = state.showAllSubstructures ? meshes : meshes.slice(0, 10);
          shown.forEach((mesh) => {
            const row = _el('div', { class: 'lab-outliner-item' });
            const displayLabel = _formatMeshName(mesh.name || 'Estrutura');
            const nameBtn = _el('button', { type: 'button', class: 'lab-outliner-item__name' }, _safeText(displayLabel));
            nameBtn.title = displayLabel;
            nameBtn.addEventListener('click', () => {
              _showInfo(_resolveInfo(mesh), mesh);
              focusOnObject(mesh);
            });
            const itemEye = _el('button', { type: 'button', class: 'lab-outliner-item__eye' }, mesh.visible ? '👁' : '🚫');
            itemEye.title = 'Visibilidade';
            itemEye.addEventListener('click', (event) => {
              event.stopPropagation();
              mesh.visible = !mesh.visible;
              itemEye.textContent = mesh.visible ? '👁' : '🚫';
              invalidate();
              updateAssembly();
              updateFooter();
            });
            row.append(nameBtn, itemEye);
            list.appendChild(row);
          });
          if (!meshes.length) {
            list.appendChild(_el('p', { class: 'lab-substructures-empty' }, 'Sem malhas carregadas para este sistema.'));
          }
          if (meshes.length > shown.length) {
            const more = _el('button', { type: 'button', class: 'lab-link' }, `Ver mais (${meshes.length - shown.length})`);
            more.addEventListener('click', () => { state.showAllSubstructures = true; renderOutliner(); });
            list.appendChild(more);
          }
          group.appendChild(list);
        }

        head.addEventListener('click', () => {
          if (state.outlinerExpanded.has(id)) state.outlinerExpanded.delete(id);
          else state.outlinerExpanded.add(id);
          renderOutliner();
        });
        const labelButton = head.querySelector('.lab-outliner-label');
        if (labelButton) {
          labelButton.addEventListener('click', (event) => {
            event.stopPropagation();
            eye.click();
          });
        }
        eye.addEventListener('click', async (event) => {
          event.stopPropagation();
          if (id === 'uncategorized') {
            const shouldShow = !state.visibleSystems.has(id);
            if (shouldShow) state.visibleSystems.add(id);
            else state.visibleSystems.delete(id);
            _applyVisibility();
            renderOutliner();
            updateAssembly();
            updateFooter();
            return;
          }
          const shouldShow = !state.visibleSystems.has(id);
          let loadedMissing = false;
          if (!state.completeModel && shouldShow) {
            const missing = _filesForSystem(id).filter((file) => !state.loaded.has(file));
            if (missing.length) {
              for (const file of missing) await addModel(file);
              loadedMissing = true;
            }
          }
          setSystemVisible(id, shouldShow);
          if (loadedMissing) {
            _applyMaterials();
            updateAssembly();
            updateFooter();
          }
        });
        systemsBox.appendChild(group);
      });
    }

    async function selectSystem(id) {
      const system = SYSTEM_BY_ID[id];
      if (!system) return;
      if (state.mode === 'isolated') _setMode('normal');
      state.activeSystem = id;
      state.outlinerExpanded.add(id);
      state.visibleSystems.add(id);
      if (!state.completeModel) {
        for (const file of _filesForSystem(id)) await addModel(file);
      }
      if (state.completeModel) _applyVisibility();
      else _applyMaterials();
      renderOutliner();
      updateAssembly();
      updateFooter();
      inspName.textContent = `${system.number}. ${system.label}`;
      inspLatin.textContent = '';
      inspBadge.textContent = '● Ativo';
      inspBadge.classList.add('is-active');
      inspIcon.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2">${system.icon}</svg>`;
      inspDescription.textContent = system.description;
      if (state.rightView === 'chat') {
        chatContextLabel.textContent = _activeContextTitle();
      }
      invalidate();
    }

    root.querySelectorAll('[data-clip-axis]').forEach((button) => {
      button.addEventListener('click', () => {
        state.clipAxis = button.dataset.clipAxis;
        root.querySelectorAll('[data-clip-axis]').forEach((item) => {
          item.classList.toggle('is-active', item === button);
        });
        _updateClipping(true);
      });
    });

    slider.addEventListener('input', (e) => {
      state.expansion = Number(e.target.value);
      sliderValue.textContent = `${state.expansion}%`;
      _updateClipping();
    });
    btnNormal.addEventListener('click', () => _setMode('normal'));
    btnXray.addEventListener('click', () => _setMode('xray'));
    btnIsolate.addEventListener('click', () => _setMode('isolated'));
    btnHome.addEventListener('click', () => { resetView(); });

    function resetView() {
      cameraTransition.startTime = performance.now();
      cameraTransition.startPos.copy(camera.position);
      cameraTransition.startLookAt.copy(controls.target);
      cameraTransition.targetLookAt.set(0, 1.0, 0);
      cameraTransition.targetPos.set(0, 1.0, 2.7);
      cameraTransition.active = true;
      controls.enableDamping = false;
      invalidate();
    }

    function orbitBy(dTheta, dPhi) {
      const offset = camera.position.clone().sub(controls.target);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta += dTheta;
      spherical.phi = Math.max(0.08, Math.min(Math.PI - 0.08, spherical.phi + dPhi));
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical));
      controls.update();
      invalidate();
    }

    root.querySelectorAll('[data-orbit]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.orbit;
        if (action === 'home') { resetView(); return; }
        if (action === 'up') orbitBy(0, -0.16);
        if (action === 'down') orbitBy(0, 0.16);
        if (action === 'left') orbitBy(-0.16, 0);
        if (action === 'right') orbitBy(0.16, 0);
      });
    });

    root.querySelectorAll('[data-quick]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.quick;
        if (action === 'fullscreen') {
          if (document.fullscreenElement) document.exitFullscreen?.();
          else root.requestFullscreen?.();
        } else if (action === 'focus') {
          if (state.selectedMesh) focusOnObject(state.selectedMesh);
        } else if (action === 'xray') {
          _setMode('xray');
        } else if (action === 'center') {
          resetView();
        }
      });
    });

    root.querySelectorAll('[data-tool]').forEach((button) => {
      button.addEventListener('click', () => {
        const tool = button.dataset.tool;
        if (tool === 'reset') {
          controls.mouseButtons = {
            LEFT: THREE.MOUSE.ROTATE,
            MIDDLE: THREE.MOUSE.DOLLY,
            RIGHT: THREE.MOUSE.PAN,
          };
          resetView();
        } else {
          const mode = tool === 'zoom' ? THREE.MOUSE.DOLLY : tool === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
          controls.mouseButtons = { LEFT: mode, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
        }
        root.querySelectorAll('[data-tool]').forEach((item) => item.classList.toggle('is-active', item === button));
      });
    });

    root.querySelector('[data-toggle-labels]').addEventListener('change', (event) => {
      state.labelsEnabled = event.target.checked;
      if (!state.labelsEnabled) label.style.display = 'none';
    });
    root.querySelector('[data-toggle-transparency]').addEventListener('change', (event) => {
      state.transparency = event.target.checked;
      _applyMaterials();
      invalidate();
    });
    root.querySelector('[data-toggle-lighting]').addEventListener('change', (event) => {
      state.dynamicLighting = event.target.checked;
      key.intensity = state.dynamicLighting ? 1.6 : 0.6;
      rim.intensity = state.dynamicLighting ? 1.1 : 0.25;
      invalidate();
    });

    function updateFooter() {
      const visibleTotal = state.meshes.filter((mesh) => _isMeshRenderedVisible(mesh)).length;
      const total = visibleTotal.toLocaleString('pt-PT');
      const topbarCount = root.querySelector('[data-topbar-structures]');
      if (topbarCount) topbarCount.textContent = `${total} estruturas`;
    }

    /* ── Raycaster + etiqueta flutuante ───────────────────────────────── */
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downAt = null;

    function _pick() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(state.meshes.filter((m) => _isMeshRenderedVisible(m)), true);
      return hits.find((h) => _isMeshRenderedVisible(h.object)) || null;
    }

    function _positionLabel(mesh) {
      if (!mesh || !state.labelsEnabled) { label.style.display = 'none'; return; }
      const box = new THREE.Box3().setFromObject(mesh);
      const c = new THREE.Vector3();
      box.getCenter(c);
      const v = c.project(camera);
      const rect = canvas.getBoundingClientRect();
      label.style.display = 'block';
      label.style.left = `${(v.x * 0.5 + 0.5) * rect.width}px`;
      label.style.top = `${(-v.y * 0.5 + 0.5) * rect.height}px`;
      const info = state.selectedInfo;
      const displayPt = info?.name_pt || _formatMeshName(mesh.name);
      const displayLa = info?.name_la && info.name_la !== displayPt ? info.name_la : '';
      label.innerHTML = `<strong style="color:#5eead4">${_safeText(displayPt)}</strong>${displayLa ? `<br><span style="font-size:0.72rem;font-style:italic;color:#94a3b8">${_safeText(displayLa)}</span>` : ''}`;
    }

    let lastHoverAt = 0;
    canvas.addEventListener('pointermove', (event) => {
      canvas.style.cursor = 'grab';
      // Não executar raycasting enquanto o utilizador arrasta/roda o corpo:
      // a interacção 3D deve ter prioridade sobre as etiquetas de hover.
      if (downAt || event.buttons) { label.style.display = 'none'; return; }
      if (!state.labelsEnabled || performance.now() - lastHoverAt < 90) return;
      lastHoverAt = performance.now();
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      const hit = _pick();
      if (!hit) { label.style.display = 'none'; return; }
      const info = _resolveInfo(hit.object);
      const displayPt = info?.name_pt || _formatMeshName(hit.object.name);
      const displayLa = info?.name_la && info.name_la !== displayPt ? info.name_la : '';
      label.innerHTML = `<strong style="color:#5eead4">${_safeText(displayPt)}</strong>${displayLa ? `<br><span style="font-size:0.72rem;font-style:italic;color:#94a3b8">${_safeText(displayLa)}</span>` : ''}`;
      label.style.display = 'block';
      label.style.left = `${event.clientX - rect.left + 12}px`;
      label.style.top = `${event.clientY - rect.top + 12}px`;
    });
    canvas.addEventListener('pointerleave', () => { label.style.display = 'none'; });
    canvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('pointerup', (e) => {
      if (!downAt) return;
      const wasDrag = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5;
      downAt = null;
      if (wasDrag) return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const hit = _pick();
      if (!hit) return;
      state.selectedMesh = hit.object;
      const info = _resolveInfo(hit.object);
      _showInfo(info, hit.object);
      _positionLabel(hit.object);
      focusOnObject(hit.object);
    });

    /* ── Chat Tutor Médico (isolado no Laboratório 3D, sem fallbacks falsos) */
    async function ask(rawPrompt, { displayLabel } = {}) {
      const question = String(rawPrompt || '').trim();
      if (!question || state.chatLoading) return;

      const userVisibleText = String(displayLabel || question).trim();
      const historyForApi = state.chatMessages
        .filter((item) => !item.isError && item.content)
        .slice(-10)
        .map((item) => ({ role: item.role, content: item.content }));

      state.chatMessages.push({ role: 'user', content: userVisibleText });
      state.chatLoading = true;
      setRightView('chat');
      renderChatMessages();

      const info = state.selectedInfo;
      const activeSysLabel = SYSTEM_LABEL[state.selectedMesh ? _systemsForMesh(state.selectedMesh)[0] : state.activeSystem] || '';
      const anatomyContext = info || activeSysLabel
        ? {
            structure_pt: info?.name_pt || '',
            structure_la: info?.name_la || '',
            ta2_id: info?.ta2_id || '',
            subsystem: info?.subsystem ? (SUBSYSTEM_LABEL[info.subsystem] || info.subsystem) : '',
            system_label: activeSysLabel,
          }
        : null;

      const systemInstruction =
        'És o Coordenador Clínico e Tutor Médico do CRIZA AI no Laboratório Anatómico 3D. ' +
        'Comunica exclusivamente em Português de Portugal de forma natural, empática e com rigor clínico e anatómico. ' +
        'Responde naturalmente a qualquer pergunta do estudante (incluindo saudações, dúvidas sobre quem és ou pedidos de orientação de estudo), ' +
        'utilizando o contexto da estrutura 3D selecionada quando for relevante para a pergunta. ' +
        'Formata respostas técnicas em Markdown limpo, sem frases enlatadas e sem repetir instruções do sistema.';

      try {
        const result = await sendChatMessage(question, state.labConversationId, historyForApi, 120000, {
          systemInstruction,
          anatomyContext,
          agentName: 'Tutor Médico',
        });
        const text = String(result?.response || result?.message || (typeof result === 'string' ? result : '') || '').trim();
        if (!text) {
          throw new Error('O servidor não devolveu uma resposta válida do modelo Gemini.');
        }
        const agentName = result?.metadata?.agent_name || 'Tutor Médico';
        state.chatMessages.push({ role: 'assistant', id: `lab-assistant-${++state.chatMessageSequence}`, agentName, content: text });
      } catch (err) {
        console.error('[Lab] Erro ao consultar Tutor Médico:', err);
        state.chatMessages.push({
          role: 'assistant',
          agentName: 'Tutor Médico',
          isError: true,
          content: err?.message || 'Erro de ligação ao contactar o Tutor Médico.',
        });
      } finally {
        state.chatLoading = false;
        renderChatMessages();
      }
    }

    function submitPrompt() {
      const value = chatInput.value.trim();
      if (!value) return;
      chatInput.value = '';
      ask(value);
    }

    sendBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      submitPrompt();
    });
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        submitPrompt();
      }
    });

    btnExplain.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const target = _activeContextTitle();
      ask(
        `Explica detalhadamente a anatomia e as relações principais de: ${target}.`,
        { displayLabel: `Explicar estrutura: ${target}` }
      );
    });
    btnFunction.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const target = _activeContextTitle();
      ask(
        `Qual é a função principal e a relevância clínica de: ${target}?`,
        { displayLabel: `Função principal: ${target}` }
      );
    });
    btnQuiz.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const target = _activeContextTitle();
      ask(
        `Cria um quiz prático de 3 perguntas com respostas comentadas sobre: ${target}.`,
        { displayLabel: `Quiz prático 3D: ${target}` }
      );
    });

    /* ── Voz (Web Speech API, pt-PT) ──────────────────────────────────── */
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      micBtn.title = 'Perguntar por voz (pt-PT)';
      micBtn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (state.listening) { state.recognition?.stop(); return; }
        voiceEngine.stopListening();
        voiceEngine.stopSpeaking();
        try {
          const rec = new SR();
          rec.lang = 'pt-PT';
          rec.interimResults = true;
          rec.continuous = false;
          state.recognition = rec;
          rec.onstart = () => {
            state.listening = true;
            micBtn.innerHTML = MIC_STOP_SVG;
            micBtn.classList.add('is-listening');
            micBtn.title = 'Parar gravação';
            voiceHint.style.display = 'block';
            voiceHint.textContent = 'A ouvir...';
          };
          rec.onresult = (ev) => {
            let txt = '';
            for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
            voiceHint.textContent = txt;
            if (ev.results[ev.results.length - 1].isFinal) ask(txt);
          };
          rec.onerror = (ev) => { voiceHint.textContent = `Erro de voz: ${ev.error}`; };
          rec.onend = () => {
            state.listening = false;
            micBtn.innerHTML = MIC_ICON_SVG;
            micBtn.classList.remove('is-listening');
            micBtn.title = 'Perguntar por voz (pt-PT)';
            setTimeout(() => { voiceHint.style.display = 'none'; }, 1400);
          };
          rec.start();
        } catch (err) {
          console.warn('[Lab] Reconhecimento de voz indisponível:', err);
        }
      });
    } else {
      micBtn.disabled = true;
      micBtn.title = 'Voz não suportada neste navegador';
    }

    /* ── Resize + loop ────────────────────────────────────────────────── */
    function _resize() {
      const rect = canvasStage.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || root.clientWidth || window.innerWidth || 800));
      const h = Math.max(1, Math.round(rect.height || root.clientHeight || window.innerHeight || 600));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      invalidate();
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(_resize) : null;
    ro?.observe(canvasStage);
    window.addEventListener('resize', _resize);
    _resize();

    function animate() {
      animationFrameId = 0;
      if (state.disposed) return;
      if (cameraTransition.active) {
        const elapsed = performance.now() - cameraTransition.startTime;
        const t = Math.min(elapsed / cameraTransition.duration, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        camera.position.lerpVectors(cameraTransition.startPos, cameraTransition.targetPos, ease);
        controls.target.lerpVectors(cameraTransition.startLookAt, cameraTransition.targetLookAt, ease);
        invalidate();
        if (t >= 1) {
          cameraTransition.active = false;
          controls.enableDamping = true;
        }
      }
      controls.update();
      if (needsRender) {
        needsRender = false;
        renderer.render(scene, camera);
      }
      if (cameraTransition.active) invalidate();
    }

    /* ── Arranque ─────────────────────────────────────────────────────── */
    (async () => {
      _setProgress(10, 'A preparar o laboratório anatómico...');
      await state.metadataReady;
      const focused = await _focusFromAction();
      if (!focused) await selectSystem('skeletal');
      fitBodyGroupToPlatform();
      _applyVisibility();
      _setProgress(100, 'Laboratório pronto');
      _updateClipping();
      _applyMaterials();
      renderOutliner();
      updateAssembly();
      updateFooter();
      invalidate();
      overlay.style.display = 'none';
      if (!state.running) state.running = true;
      invalidate();
    })();

    return () => {
      state.disposed = true;
      document.body.classList.remove('criza-lab-active');
      unsubscribeLabVoice();
      if (state.chatSpeakingMessageId) voiceEngine.stopSpeaking();
      state.chatSpeakingMessageId = null;
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      state.recognition?.stop?.();
      ro?.disconnect();
      window.removeEventListener('resize', _resize);
      controls.dispose();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        mats.forEach((m) => m?.dispose?.());
        const orig = o.userData?.originalMaterial;
        if (!state.completeModel && orig) (Array.isArray(orig) ? orig : [orig]).forEach((m) => m?.dispose?.());
      });
      renderer.dispose();
      renderer.forceContextLoss?.();
    };
  } catch (err) {
    console.error('[Lab] Falha crítica na inicialização:', err);
    loadingText.textContent = `Erro ao inicializar o laboratório: ${err?.message || err}`;
    return () => {};
  }
}
