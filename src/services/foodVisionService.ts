import { getApiBaseCandidates } from './apiClient';

export interface RecognizedFoodItem {
  id: string;
  foodName: string;
  category: string;
  estimatedQuantity: string;
  estimatedGrams: number;
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fiberGrams?: number;
  preparationMethod: string;
  confidence: 'low' | 'medium' | 'high';
  estimationNotes: string;
}

export interface FoodVisionAnalysisResult {
  success: boolean;
  provider?: string;
  items: RecognizedFoodItem[];
  disclaimer: string;
  errorMessage?: string;
}

export async function fileToCompressedDataUrl(file: File, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function analyzeFoodPhotos(params: {
  images: string[];
  mealHint?: string;
}): Promise<FoodVisionAnalysisResult> {
  const candidates = [...getApiBaseCandidates(), '/api'];
  let lastError = 'AI vision service is not reachable. Please verify or search foods manually.';

  for (const base of candidates) {
    try {
      const url = `${base.replace(/\/$/, '')}/ai/food-vision`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          images: params.images.slice(0, 3),
          mealHint: params.mealHint || '',
        }),
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (json?.success && Array.isArray(json.data?.items)) {
        return {
          success: true,
          provider: json.data.provider,
          items: json.data.items.map((item: any, idx: number) => ({
            id: `vision_${Date.now()}_${idx}`,
            foodName: String(item.foodName || 'Unidentified Food'),
            category: String(item.category || 'Mixed Meal'),
            estimatedQuantity: String(item.estimatedQuantity || '1 serving'),
            estimatedGrams: Math.max(1, Number(item.estimatedGrams) || 100),
            calories: Math.max(0, Math.round(Number(item.calories) || 0)),
            proteinGrams: Math.max(0, Math.round((Number(item.proteinGrams) || 0) * 10) / 10),
            carbsGrams: Math.max(0, Math.round((Number(item.carbsGrams) || 0) * 10) / 10),
            fatGrams: Math.max(0, Math.round((Number(item.fatGrams) || 0) * 10) / 10),
            fiberGrams:
              item.fiberGrams != null
                ? Math.max(0, Math.round(Number(item.fiberGrams) * 10) / 10)
                : undefined,
            preparationMethod: String(item.preparationMethod || 'Unknown'),
            confidence:
              item.confidence === 'high' || item.confidence === 'medium' ? item.confidence : 'low',
            estimationNotes: String(
              item.estimationNotes || 'Visual estimate — please confirm portion size before saving.'
            ),
          })),
          disclaimer:
            'Photo-derived nutrition is an estimate. Review food names and portion grams before saving.',
        };
      }
      if (json?.message) lastError = json.message;
    } catch {
      // try next candidate
    }
  }

  return {
    success: false,
    items: [],
    disclaimer:
      'Photo-derived nutrition is an estimate. Configure GEMINI_API_KEY / OPENAI_API_KEY on the backend or a local Ollama vision model, or use Search Food / Barcode Scan.',
    errorMessage: lastError,
  };
}
