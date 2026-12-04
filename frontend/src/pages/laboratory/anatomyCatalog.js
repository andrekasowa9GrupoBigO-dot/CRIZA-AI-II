/**
 * Name-based classification for modular Z-Anatomy GLB exports.
 * Export groups are broader than the anatomical systems exposed to students.
 */
const RULES = [
  { id: 'insertions', groups: ['skeletal', 'muscular'], pattern: /tendon|insertion|aponeurosis|fascia|ligament|enthesis|retinaculum/i },
  { id: 'joints', groups: ['skeletal'], pattern: /joint|articulation|condyle|synov|capsule|meniscus|bursa/i },
  { id: 'lymphatic', groups: ['cardiovascular', 'visceral'], pattern: /lymph|lymphatic|node|nodule|thymus|spleen|splenic|baço/i },
  { id: 'endocrine', groups: ['visceral', 'nervous'], pattern: /thyroid|parathyroid|adrenal|suprarenal|pituitary|hypophysis|pineal|endocrine|islet of langerhans|pancreatic islet/i },
  { id: 'reproductive', groups: ['visceral'], pattern: /testis|testicle|epididym|prostat|seminal|penis|scrot|ovary|ovarian|uter|cervix|endometrium|myometrium|vagin|vulva|clitoris|fallopian|reproductive|labium|labia/i },
  { id: 'urinary', groups: ['visceral'], pattern: /kidney|renal|ureter|urinary|urethra|nephro/i },
  { id: 'respiratory', groups: ['visceral'], pattern: /lung|pulmon|bronch|trache|laryn|pharyn|respiratory|pleura|alveol|diaphragm/i },
  { id: 'digestive', groups: ['visceral'], pattern: /liver|hepat|gall.?bladder|stomach|gaster|intestin|duodenum|jejunum|ileum|colon|rectum|pancreas|esophag|appendix|cecum|biliary/i },
  { id: 'sensory', groups: ['nervous', 'visceral', 'skeletal'], pattern: /eyeball|eye|retina|cornea|iris|lens|ear|cochlea|auricle|tympan|vestibul|olfactory|taste bud|skin|epiderm|dermis|hair follicle|nail|integument|sensory/i },
  { id: 'regions', groups: ['skeletal', 'muscular', 'nervous', 'cardiovascular', 'visceral'], pattern: /region|cavity|cavitas|triangle of|fossa of/i },
];

export function classifyAnatomyStructure(subsystem, rawName) {
  const group = String(subsystem || '').toLowerCase();
  const name = String(rawName || '');
  const rule = RULES.find((item) => item.groups.includes(group) && item.pattern.test(name));
  return rule?.id || null;
}

export const ANATOMY_CLASSIFICATION_RULES = RULES.map(({ id, groups, pattern }) => ({
  id, groups: [...groups], pattern: pattern.source,
}));
