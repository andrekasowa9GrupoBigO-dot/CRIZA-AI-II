import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyAnatomyStructure } from '../src/pages/laboratory/anatomyCatalog.js';

test('classifies visceral structures into dedicated organ systems', () => {
  assert.equal(classifyAnatomyStructure('visceral', 'Lung.r'), 'respiratory');
  assert.equal(classifyAnatomyStructure('visceral', 'Ascending colon'), 'digestive');
  assert.equal(classifyAnatomyStructure('visceral', 'Kidney.l'), 'urinary');
  assert.equal(classifyAnatomyStructure('visceral', 'Prostate'), 'reproductive');
  assert.equal(classifyAnatomyStructure('visceral', 'Thyroid gland'), 'endocrine');
});

test('separates lymphatic structures from cardiovascular structures', () => {
  assert.equal(classifyAnatomyStructure('cardiovascular', 'Thoracic lymph nodes'), 'lymphatic');
  assert.equal(classifyAnatomyStructure('cardiovascular', 'Aorta'), null);
});

test('classifies connective and articular structures without swallowing bone meshes', () => {
  assert.equal(classifyAnatomyStructure('skeletal', 'Annular ligament of radius'), 'insertions');
  assert.equal(classifyAnatomyStructure('skeletal', 'Knee joint'), 'joints');
  assert.equal(classifyAnatomyStructure('skeletal', 'Femur'), null);
});

test('keeps unrelated module objects unclassified for their module fallback', () => {
  assert.equal(classifyAnatomyStructure('muscular', 'Biceps brachii muscle'), null);
  assert.equal(classifyAnatomyStructure('visceral', 'Unknown anatomical object'), null);
});
