import assert from 'node:assert/strict';
import { parseNutritionLabelText } from '../node_modules/.tmp-label-parser.mjs';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test('A2B Special Mixture: full Per 100g & Per Serving label', () => {
  const sample = `
    A2B SPECIAL MIXTURE 200g
    Nutritional Information
    8 Servings per pack
    Serving size 25g
    Per 100g | Per Serving | %RDA* per serving
    Energy 555kcal 139kcal 6.9%
    Protein 15g 3.75g
    Carbohydrate 45g 11.25g
    -total sugars 0g 0g
    -added sugars 0g 0g 0%
    Total fat 35g 8.75g 13.1%
    -saturated fat 12.25g 3.1g 13.9%
    Sodium 186mg 46.5mg 2.3%
  `;
  const parsed = parseNutritionLabelText(sample);
  assert.equal(parsed.servingSizeGrams, 25);
  assert.equal(parsed.servingsPerPack, 8);
  assert.equal(parsed.per100g.calories, 555);
  assert.equal(parsed.per100g.proteinGrams, 15);
  assert.equal(parsed.per100g.carbsGrams, 45);
  assert.equal(parsed.per100g.fatGrams, 35);
  assert.equal(parsed.perServing.calories, 139);
  assert.equal(parsed.perServing.proteinGrams, 3.75);
  assert.equal(parsed.perServing.carbsGrams, 11.25);
  assert.equal(parsed.perServing.fatGrams, 8.75);
  assert.equal(parsed.confidence, 'HIGH');
});

test('Per 100g only + Serving size 30g: deterministically computes Per Serving', () => {
  const sample = `
    Nutritional Information
    Serving size: 30g
    Per 100g
    Energy 400 kcal
    Protein 10g
    Carbohydrate 60g
    Total Fat 12g
    Dietary Fiber 5g
  `;
  const parsed = parseNutritionLabelText(sample);
  assert.equal(parsed.servingSizeGrams, 30);
  assert.equal(parsed.per100g.calories, 400);
  assert.equal(parsed.perServing.calories, 120);
  assert.equal(parsed.perServing.proteinGrams, 3);
  assert.equal(parsed.perServing.carbsGrams, 18);
  assert.equal(parsed.perServing.fatGrams, 3.6);
  assert.equal(parsed.perServing.fiberGrams, 1.5);
});

test('Per Serving only + Serving size 40g: deterministically computes Per 100g', () => {
  const sample = `
    Nutrition Facts
    Serving size 40g
    Per Serving
    Calories 160 kcal
    Protein 8g
    Carbohydrate 20g
    Total fat 4g
  `;
  const parsed = parseNutritionLabelText(sample);
  assert.equal(parsed.servingSizeGrams, 40);
  assert.equal(parsed.perServing.calories, 160);
  assert.equal(parsed.per100g.calories, 400);
  assert.equal(parsed.per100g.proteinGrams, 20);
  assert.equal(parsed.per100g.carbsGrams, 50);
  assert.equal(parsed.per100g.fatGrams, 10);
});

test('Noisy OCR artifacts: recovers trailing 9->g and estimates Energy from macros', () => {
  const noisy = `
    ~utritional Information
    8 Servings per pack
    Serving size 259
    Per 100g
    proten 15g 3.75
    Cabohycrate 459 11.259
    fowift 35g 8.75g
    saturated fat 12.25g 3.1g
  `;
  const parsed = parseNutritionLabelText(noisy);
  assert.equal(parsed.servingSizeGrams, 25);
  assert.equal(parsed.servingsPerPack, 8);
  assert.equal(parsed.per100g.proteinGrams, 15);
  assert.equal(parsed.per100g.carbsGrams, 45);
  assert.equal(parsed.per100g.fatGrams, 35);
  // 15*4 + 45*4 + 35*9 = 555 kcal
  assert.equal(parsed.per100g.calories, 555);
  assert.equal(parsed.perServing.calories, 139);
  assert.equal(parsed.perServing.proteinGrams, 3.75);
  assert.equal(parsed.perServing.carbsGrams, 11.25);
  assert.equal(parsed.perServing.fatGrams, 8.75);
});

console.log(`\nAll ${passed} nutrition label parser tests passed.`);
