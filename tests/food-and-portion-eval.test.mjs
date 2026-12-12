import assert from 'node:assert/strict';
import fs from 'node:fs';
import { estimatePortionAndNutrition } from '../src/intelligence/engines/nutrition/PortionAndNutritionEstimator.ts';
import { AdaptiveProfileService } from '../src/intelligence/adaptive/AdaptiveProfileService.ts';
import { TRAINED_FOOD_NUTRITION } from '../src/services/foodVisionService.ts';

// 1. Verify all 39 food classes in quantra-food-labels.json have nutrition profiles
const labelsMeta = JSON.parse(fs.readFileSync('public/models/quantra-food-labels.json', 'utf8'));
for (const raw of labelsMeta.rawLabels) {
  assert.ok(TRAINED_FOOD_NUTRITION[raw], `Missing nutrition profile for ${raw}`);
}
console.log(`PASS: All ${labelsMeta.rawLabels.length} FoodVision classes map to verified nutrition profiles`);

// 2. Verify portion uncertainty & explicit isEstimated flag
AdaptiveProfileService.resetProfile();
const est = estimatePortionAndNutrition({ predictedLabel: 'masala_dosa', visionConfidence: 0.85 });
assert.ok(est);
assert.equal(est.isEstimated, true);
assert.ok(est.portionRangeGrams[0] < est.portionGrams && est.portionGrams < est.portionRangeGrams[1]);
assert.ok(est.calorieRange[0] < est.calories && est.calories < est.calorieRange[1]);

// 3. Verify custom grams tightens uncertainty
const customEst = estimatePortionAndNutrition({ predictedLabel: 'idli', customGrams: 150 });
assert.ok(customEst);
assert.equal(customEst.portionGrams, 150);
assert.ok((customEst.portionRangeGrams[1] - customEst.portionRangeGrams[0]) / 150 <= 0.21);

// 4. Verify user correction personalization
AdaptiveProfileService.recordFoodCorrection('pizza', 'uttapam');
const correctedEst = estimatePortionAndNutrition({ predictedLabel: 'pizza' });
assert.ok(correctedEst);
assert.equal(correctedEst.resolvedLabel, 'uttapam');
assert.equal(correctedEst.usedUserCorrection, true);
console.log('PASS: Portion & nutrition estimator separates identity, portion uncertainty, and user corrections');
