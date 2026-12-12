import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import {
  Camera,
  ScanBarcode,
  Upload,
  Search,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Sparkles,
  Trash2,
  FileText,
} from 'lucide-react';
import { MealType } from '@/types/lifeos';
import { useModalDismiss } from '@/hooks/useModalDismiss';
import {
  BarcodeProductResult,
  calculateFromPer100g,
  calculateFromServing,
  lookupBarcodeOnline,
  saveCustomBarcodeProduct,
} from '@/services/nutritionService';
import {
  analyzeFoodPhotos,
  fileToCompressedDataUrl,
  RecognizedFoodItem,
} from '@/services/foodVisionService';
import {
  analyzeNutritionLabelImage,
  NutritionLabelAnalysis,
} from '@/services/nutritionLabelParser';

interface FoodScannerModalProps {
  isOpen: boolean;
  initialMode: 'PHOTO' | 'BARCODE' | 'LABEL';
  defaultMealType: MealType;
  onClose: () => void;
  onSaveMeals: (
    meals: Array<{
      mealType: MealType;
      name: string;
      calories: number;
      proteinGrams: number;
      carbsGrams: number;
      fatGrams: number;
      fiberGrams?: number;
      quantity?: number;
      unit?: 'g' | 'ml' | 'serving' | 'piece';
      portionDescription?: string;
      sourceType: 'PHOTO_AI' | 'BARCODE' | 'MANUAL';
      nutritionSource: string;
      verificationStatus: 'ESTIMATED' | 'VERIFIED';
      barcode?: string;
      brand?: string;
    }>
  ) => void;
}

export const FoodScannerModal: React.FC<FoodScannerModalProps> = ({
  isOpen,
  initialMode,
  defaultMealType,
  onClose,
  onSaveMeals,
}) => {
  const dragControls = useDragControls();
  const [mode, setMode] = useState<'PHOTO' | 'BARCODE' | 'LABEL'>(initialMode);
  const [mealType, setMealType] = useState<MealType>(defaultMealType);

  // Barcode state
  const [barcodeInput, setBarcodeInput] = useState('');
  const [isLookingUpBarcode, setIsLookingUpBarcode] = useState(false);
  const [barcodeResult, setBarcodeResult] = useState<BarcodeProductResult | null>(null);
  const [consumedGrams, setConsumedGrams] = useState<number>(100);
  const [servingCount, setServingCount] = useState<number>(1);
  const [useServingMode, setUseServingMode] = useState<boolean>(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Manual package fallback when product is not found
  const [manualPkgName, setManualPkgName] = useState('');
  const [manualPkgCal, setManualPkgCal] = useState(0);
  const [manualPkgProt, setManualPkgProt] = useState(0);
  const [manualPkgCarb, setManualPkgCarb] = useState(0);
  const [manualPkgFat, setManualPkgFat] = useState(0);

  // Photo AI state
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [mealHint, setMealHint] = useState('');
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [visionError, setVisionError] = useState<string | null>(null);
  const [recognizedItems, setRecognizedItems] = useState<RecognizedFoodItem[]>([]);

  // Nutrition Label OCR state
  const [labelPreview, setLabelPreview] = useState<string | null>(null);
  const [isAnalyzingLabel, setIsAnalyzingLabel] = useState(false);
  const [labelProgress, setLabelProgress] = useState<string>('');
  const [labelError, setLabelError] = useState<string | null>(null);
  const [labelAnalysis, setLabelAnalysis] = useState<NutritionLabelAnalysis | null>(null);
  const [labelProductName, setLabelProductName] = useState('');
  const [labelBarcode, setLabelBarcode] = useState('');
  const [labelServingSizeG, setLabelServingSizeG] = useState<number>(25);
  const [labelServingsConsumed, setLabelServingsConsumed] = useState<number>(1);
  const [labelPer100g, setLabelPer100g] = useState({
    calories: 0,
    proteinGrams: 0,
    carbsGrams: 0,
    fatGrams: 0,
    fiberGrams: 0,
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanIntervalRef = useRef<number | null>(null);

  useModalDismiss(
    isOpen,
    () => {
      if (scanIntervalRef.current !== null) {
        window.clearInterval(scanIntervalRef.current);
        scanIntervalRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraActive(false);
      onClose();
    },
    'food-scanner'
  );

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setMealType(defaultMealType);
  }, [defaultMealType]);

  const stopCamera = () => {
    if (scanIntervalRef.current !== null) {
      window.clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) stopCamera();
    return () => stopCamera();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleLookupBarcode = async (codeOverride?: string) => {
    const code = (codeOverride ?? barcodeInput).trim();
    if (!code) return;
    setIsLookingUpBarcode(true);
    setCameraError(null);
    const res = await lookupBarcodeOnline(code);
    setBarcodeResult(res);
    if (res.found) {
      if (res.incompleteNutrition) {
        setManualPkgName(res.productName || '');
        setManualPkgCal(0);
        setManualPkgProt(0);
        setManualPkgCarb(0);
        setManualPkgFat(0);
      }
      if (res.perServing && res.servingSizeGrams) {
        setUseServingMode(false);
        setConsumedGrams(res.servingSizeGrams);
      } else if (res.perServing && !res.per100g) {
        setUseServingMode(true);
        setServingCount(1);
      } else {
        setUseServingMode(false);
        setConsumedGrams(res.servingSizeGrams || 100);
      }
    }
    setIsLookingUpBarcode(false);
  };

  const handleStartBarcodeCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not available in this browser. Enter the barcode manually below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      streamRef.current = stream;
      setCameraActive(true);

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);

      const BarcodeDetectorCtor = (window as any).BarcodeDetector;
      if (!BarcodeDetectorCtor) {
        setCameraError(
          'Live BarcodeDetector is unavailable in this browser; camera preview is open—type the barcode digits below to look it up.'
        );
        return;
      }

      const detector = new BarcodeDetectorCtor({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
      });

      scanIntervalRef.current = window.setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            const detected = String(codes[0].rawValue);
            setBarcodeInput(detected);
            stopCamera();
            handleLookupBarcode(detected);
          }
        } catch {
          // ignore transient frame error
        }
      }, 450);
    } catch {
      setCameraError('Camera permission denied or unavailable. Enter the barcode digits manually below.');
      stopCamera();
    }
  };

  const computedBarcodeMacros = (() => {
    if (!barcodeResult?.found) return null;
    if (useServingMode && barcodeResult.perServing) {
      return calculateFromServing(barcodeResult.perServing, servingCount);
    }
    if (barcodeResult.per100g) {
      return calculateFromPer100g(barcodeResult.per100g, consumedGrams);
    }
    if (barcodeResult.perServing) {
      return calculateFromServing(barcodeResult.perServing, servingCount);
    }
    return null;
  })();

  const handlePhotoFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setVisionError(null);
    const urls: string[] = [];
    for (const f of Array.from(files).slice(0, 3)) {
      const dataUrl = await fileToCompressedDataUrl(f);
      urls.push(dataUrl);
    }
    setPhotoPreviews((prev) => [...prev, ...urls].slice(0, 3));
  };

  const handleAnalyzePhotos = async () => {
    if (photoPreviews.length === 0) return;
    setIsAnalyzingPhoto(true);
    setVisionError(null);
    const result = await analyzeFoodPhotos({ images: photoPreviews, mealHint });
    setIsAnalyzingPhoto(false);
    if (!result.success) {
      setVisionError(result.errorMessage || result.disclaimer);
      return;
    }
    setRecognizedItems(result.items);
  };

  const handleScaleVisionItemGrams = (id: string, nextGrams: number) => {
    setRecognizedItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const safeNew = Math.max(1, Number(nextGrams) || 1);
        const ratio = safeNew / Math.max(1, item.estimatedGrams);
        return {
          ...item,
          estimatedGrams: safeNew,
          calories: Math.round(item.calories * ratio),
          proteinGrams: Math.round(item.proteinGrams * ratio * 10) / 10,
          carbsGrams: Math.round(item.carbsGrams * ratio * 10) / 10,
          fatGrams: Math.round(item.fatGrams * ratio * 10) / 10,
        };
      })
    );
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Scan Food Photo or Barcode"
        onClick={() => {
          stopCamera();
          onClose();
        }}
      >
        <motion.div
          drag="y"
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0.04, bottom: 0.55 }}
          onDragEnd={(_e, info) => {
            if (info.offset.y > 110 || info.velocity.y > 480) {
              stopCamera();
              onClose();
            }
          }}
          initial={{ opacity: 0, y: 72, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: '100%', scale: 0.98 }}
          transition={{ type: 'spring', damping: 28, stiffness: 320 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white w-full sm:max-w-2xl h-[96dvh] sm:h-auto sm:min-h-[80vh] sm:max-h-[92vh] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        >
          <div
            onPointerDown={(e) => dragControls.start(e)}
            title="Pull down to close"
            className="shrink-0 pt-3 pb-1.5 flex justify-center cursor-grab active:cursor-grabbing touch-none select-none"
          >
            <div className="w-12 h-1.5 bg-slate-300 hover:bg-slate-400 rounded-full transition-colors" />
          </div>
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 pb-safe-bottom">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setMode('PHOTO');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                mode === 'PHOTO' ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Scan Food Photo</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('BARCODE')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                mode === 'BARCODE' ? 'bg-[#17365d] text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <ScanBarcode className="w-3.5 h-3.5" />
              <span>Scan Barcode</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setMode('LABEL');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                mode === 'LABEL' ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Nutrition Label</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close scanner"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 text-xs">
          <label className="font-bold text-slate-700">Log into Meal:</label>
          <select
            value={mealType}
            onChange={(e) => setMealType(e.target.value as MealType)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
          >
            <option value="BREAKFAST">Breakfast</option>
            <option value="LUNCH">Lunch</option>
            <option value="DINNER">Dinner</option>
            <option value="SNACK">Snack</option>
          </select>
        </div>

        {/* BARCODE SCANNER MODE */}
        {mode === 'BARCODE' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={cameraActive ? stopCamera : handleStartBarcodeCamera}
                className="px-3.5 py-2 rounded-xl bg-[#17365d] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{cameraActive ? 'Stop Camera' : 'Open Camera Scanner'}</span>
              </button>
              <div className="flex-1 flex gap-1.5 min-w-[200px]">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Enter barcode (e.g. 8901058852429)"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                />
                <button
                  type="button"
                  disabled={isLookingUpBarcode}
                  onClick={() => handleLookupBarcode()}
                  className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {isLookingUpBarcode ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  <span>Lookup</span>
                </button>
              </div>
            </div>

            {cameraActive && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="rounded-2xl overflow-hidden bg-black aspect-video relative border border-slate-800"
              >
                <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
                <motion.div
                  animate={{ y: [-32, 32, -32] }}
                  transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
                  className="absolute inset-x-8 top-1/2 h-0.5 bg-emerald-400 shadow-[0_0_12px_#34d399]"
                />
              </motion.div>
            )}

            {cameraError && (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                {cameraError}
              </p>
            )}

            {barcodeResult && barcodeResult.found && (
              <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-extrabold text-[#243047]">
                      {barcodeResult.productName}
                    </div>
                    {barcodeResult.brand && (
                      <div className="text-[11px] text-slate-500">{barcodeResult.brand}</div>
                    )}
                    <div className="text-[10px] font-bold text-emerald-700 mt-0.5">
                      Verified via {barcodeResult.nutritionSource} · Barcode {barcodeResult.barcode}
                    </div>
                  </div>
                  {barcodeResult.imageUrl && (
                    <img
                      src={barcodeResult.imageUrl}
                      alt={barcodeResult.productName}
                      className="w-12 h-12 rounded-xl object-cover border border-slate-200"
                    />
                  )}
                </div>

                {barcodeResult.incompleteNutrition ? (
                  <div className="space-y-2.5 text-xs">
                    <p className="text-amber-800 font-semibold">
                      Product identified via {barcodeResult.nutritionSource}, but nutrition label numbers are missing. Enter the package calories &amp; macros below:
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Product Name"
                        value={manualPkgName}
                        onChange={(e) => setManualPkgName(e.target.value)}
                        className="col-span-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                      />
                      <input
                        type="number"
                        placeholder="Calories (kcal)"
                        value={manualPkgCal || ''}
                        onChange={(e) => setManualPkgCal(Number(e.target.value))}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                      />
                      <input
                        type="number"
                        placeholder="Protein (g)"
                        value={manualPkgProt || ''}
                        onChange={(e) => setManualPkgProt(Number(e.target.value))}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                      />
                      <input
                        type="number"
                        placeholder="Carbs (g)"
                        value={manualPkgCarb || ''}
                        onChange={(e) => setManualPkgCarb(Number(e.target.value))}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                      />
                      <input
                        type="number"
                        placeholder="Fat (g)"
                        value={manualPkgFat || ''}
                        onChange={(e) => setManualPkgFat(Number(e.target.value))}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!manualPkgName.trim()) return;
                        const calories = Math.max(0, manualPkgCal);
                        const proteinGrams = Math.max(0, manualPkgProt);
                        const carbsGrams = Math.max(0, manualPkgCarb);
                        const fatGrams = Math.max(0, manualPkgFat);
                        saveCustomBarcodeProduct({
                          found: true,
                          barcode: barcodeResult.barcode,
                          productName: manualPkgName.trim(),
                          brand: barcodeResult.brand,
                          perServing: { calories, proteinGrams, carbsGrams, fatGrams },
                          servingSizeLabel: '1 serving',
                          nutritionSource: 'Saved Local Barcode',
                        });
                        onSaveMeals([
                          {
                            mealType,
                            name: manualPkgName.trim(),
                            calories,
                            proteinGrams,
                            carbsGrams,
                            fatGrams,
                            sourceType: 'BARCODE',
                            nutritionSource: `${barcodeResult.nutritionSource || 'Barcode'} + Package Label`,
                            verificationStatus: 'VERIFIED',
                            barcode: barcodeResult.barcode,
                            brand: barcodeResult.brand,
                          },
                        ]);
                        onClose();
                      }}
                      className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                    >
                      Save {manualPkgName || 'Product'} to {mealType}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {barcodeResult.per100g && (
                        <button
                          type="button"
                          onClick={() => setUseServingMode(false)}
                          className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                            !useServingMode ? 'bg-[#17365d] text-white' : 'bg-white border border-slate-200'
                          }`}
                        >
                          By Grams (per 100g)
                        </button>
                      )}
                      {barcodeResult.perServing && (
                        <button
                          type="button"
                          onClick={() => setUseServingMode(true)}
                          className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                            useServingMode ? 'bg-[#17365d] text-white' : 'bg-white border border-slate-200'
                          }`}
                        >
                          By Serving ({barcodeResult.servingSizeLabel || '1 serving'})
                        </button>
                      )}

                      {!useServingMode ? (
                        <div className="flex items-center gap-1.5 ml-auto">
                          <label className="font-bold text-slate-600">Grams:</label>
                          <input
                            type="number"
                            min={1}
                            value={consumedGrams}
                            onChange={(e) => setConsumedGrams(Math.max(1, Number(e.target.value)))}
                            className="w-20 px-2 py-1 rounded-lg border border-slate-200 bg-white font-bold"
                          />
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 ml-auto">
                          <label className="font-bold text-slate-600">Servings:</label>
                          <input
                            type="number"
                            min={0.25}
                            step={0.25}
                            value={servingCount}
                            onChange={(e) => setServingCount(Math.max(0.25, Number(e.target.value)))}
                            className="w-20 px-2 py-1 rounded-lg border border-slate-200 bg-white font-bold"
                          />
                        </div>
                      )}
                    </div>

                    {computedBarcodeMacros && (
                      <div className="grid grid-cols-4 gap-2 text-center text-xs bg-white rounded-xl p-2.5 border border-slate-200">
                        <div>
                          <div className="text-[10px] text-slate-500">Calories</div>
                          <div className="font-extrabold text-orange-600">{computedBarcodeMacros.calories} kcal</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">Protein</div>
                          <div className="font-extrabold text-emerald-700">{computedBarcodeMacros.proteinGrams}g</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">Carbs</div>
                          <div className="font-extrabold text-amber-700">{computedBarcodeMacros.carbsGrams}g</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">Fat</div>
                          <div className="font-extrabold text-indigo-700">{computedBarcodeMacros.fatGrams}g</div>
                        </div>
                      </div>
                    )}

                    {computedBarcodeMacros && (
                      <button
                        type="button"
                        onClick={() => {
                          onSaveMeals([
                            {
                              mealType,
                              name: barcodeResult.productName || `Product #${barcodeResult.barcode}`,
                              calories: computedBarcodeMacros.calories,
                              proteinGrams: computedBarcodeMacros.proteinGrams,
                              carbsGrams: computedBarcodeMacros.carbsGrams,
                              fatGrams: computedBarcodeMacros.fatGrams,
                              fiberGrams: computedBarcodeMacros.fiberGrams,
                              quantity: useServingMode ? servingCount : consumedGrams,
                              unit: useServingMode ? 'serving' : 'g',
                              portionDescription: useServingMode
                                ? `${servingCount} × ${barcodeResult.servingSizeLabel || 'serving'}`
                                : `${consumedGrams}g`,
                              sourceType: 'BARCODE',
                              nutritionSource: barcodeResult.nutritionSource || 'Open Food Facts',
                              verificationStatus: 'VERIFIED',
                              barcode: barcodeResult.barcode,
                              brand: barcodeResult.brand,
                            },
                          ]);
                          onClose();
                        }}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Confirm &amp; Add to {mealType}</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {barcodeResult && !barcodeResult.found && (
              <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/50 space-y-3 text-xs">
                <div className="flex items-center gap-2 font-bold text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{barcodeResult.errorMessage}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Product Name"
                    value={manualPkgName}
                    onChange={(e) => setManualPkgName(e.target.value)}
                    className="col-span-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                  />
                  <input
                    type="number"
                    placeholder="Calories (kcal)"
                    value={manualPkgCal || ''}
                    onChange={(e) => setManualPkgCal(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                  />
                  <input
                    type="number"
                    placeholder="Protein (g)"
                    value={manualPkgProt || ''}
                    onChange={(e) => setManualPkgProt(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                  />
                  <input
                    type="number"
                    placeholder="Carbs (g)"
                    value={manualPkgCarb || ''}
                    onChange={(e) => setManualPkgCarb(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                  />
                  <input
                    type="number"
                    placeholder="Fat (g)"
                    value={manualPkgFat || ''}
                    onChange={(e) => setManualPkgFat(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!manualPkgName.trim()) return;
                    const calories = Math.max(0, manualPkgCal);
                    const proteinGrams = Math.max(0, manualPkgProt);
                    const carbsGrams = Math.max(0, manualPkgCarb);
                    const fatGrams = Math.max(0, manualPkgFat);
                    saveCustomBarcodeProduct({
                      found: true,
                      barcode: barcodeResult.barcode,
                      productName: manualPkgName.trim(),
                      perServing: { calories, proteinGrams, carbsGrams, fatGrams },
                      servingSizeLabel: '1 serving',
                      nutritionSource: 'Saved Local Barcode',
                    });
                    onSaveMeals([
                      {
                        mealType,
                        name: manualPkgName.trim(),
                        calories,
                        proteinGrams,
                        carbsGrams,
                        fatGrams,
                        sourceType: 'BARCODE',
                        nutritionSource: 'Package Label (Saved to Barcode Cache)',
                        verificationStatus: 'VERIFIED',
                        barcode: barcodeResult.barcode,
                      },
                    ]);
                    onClose();
                  }}
                  className="w-full py-2 rounded-xl bg-[#17365d] text-white font-bold cursor-pointer"
                >
                  Save Package Nutrition Manually
                </button>
              </div>
            )}
          </div>
        )}

        {/* PHOTO AI RECOGNITION MODE */}
        {mode === 'PHOTO' && (
          <div className="space-y-4">
            <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <strong>100% On-Device AI Vision:</strong> Runs locally inside the app (no API key or external AI server needed; photos never leave your device). Photo nutrition values are <strong>estimates</strong>—verify portions before saving.
            </p>

            <div className="flex flex-wrap gap-2">
              <label className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload / Capture Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  className="hidden"
                  onChange={(e) => handlePhotoFiles(e.target.files)}
                />
              </label>
              <input
                type="text"
                placeholder="Optional hint (e.g., 2 idlis with sambar)"
                value={mealHint}
                onChange={(e) => setMealHint(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs min-w-[180px]"
              />
            </div>

            {photoPreviews.length > 0 && (
              <div className="space-y-3">
                <div className="flex gap-2 overflow-x-auto">
                  {photoPreviews.map((src, idx) => (
                    <div key={idx} className="relative shrink-0">
                      <img
                        src={src}
                        alt={`Food preview ${idx + 1}`}
                        className="w-24 h-24 rounded-xl object-cover border border-slate-200"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoPreviews((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center text-[10px] cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={isAnalyzingPhoto}
                  onClick={handleAnalyzePhotos}
                  className="w-full py-2.5 rounded-xl bg-[#17365d] hover:bg-[#1e4679] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isAnalyzingPhoto ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-amber-300" />
                  )}
                  <span>{isAnalyzingPhoto ? 'Analyzing Food Photo...' : 'Analyze Food Photo'}</span>
                </button>
              </div>
            )}

            {visionError && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                {visionError}
              </div>
            )}

            {recognizedItems.length > 0 && (
              <div className="space-y-3">
                <div className="text-xs font-extrabold text-[#243047]">
                  Verify Estimated Items Before Saving
                </div>
                {recognizedItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-2xl border border-slate-200 bg-slate-50 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={item.foodName}
                        onChange={(e) =>
                          setRecognizedItems((prev) =>
                            prev.map((x) =>
                              x.id === item.id ? { ...x, foodName: e.target.value } : x
                            )
                          )
                        }
                        className="font-bold text-slate-800 bg-white px-2 py-1 rounded-lg border border-slate-200 flex-1"
                      />
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        Estimated ({item.confidence})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRecognizedItems((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                      <label className="flex items-center gap-1">
                        <span>Portion (g):</span>
                        <input
                          type="number"
                          min={1}
                          value={item.estimatedGrams}
                          onChange={(e) =>
                            handleScaleVisionItemGrams(item.id, Number(e.target.value))
                          }
                          className="w-16 px-1.5 py-0.5 rounded border border-slate-200 bg-white font-bold"
                        />
                      </label>
                      <span className="font-bold text-orange-600">{item.calories} kcal</span>
                      <span>P: {item.proteinGrams}g</span>
                      <span>C: {item.carbsGrams}g</span>
                      <span>F: {item.fatGrams}g</span>
                    </div>
                    <p className="text-[10px] text-slate-500 italic">{item.estimationNotes}</p>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    onSaveMeals(
                      recognizedItems.map((item) => ({
                        mealType,
                        name: item.foodName,
                        calories: item.calories,
                        proteinGrams: item.proteinGrams,
                        carbsGrams: item.carbsGrams,
                        fatGrams: item.fatGrams,
                        fiberGrams: item.fiberGrams,
                        quantity: item.estimatedGrams,
                        unit: 'g',
                        portionDescription: `${item.estimatedQuantity} (~${item.estimatedGrams}g, ${item.preparationMethod})`,
                        sourceType: 'PHOTO_AI',
                        nutritionSource: 'AI Photo Estimate',
                        verificationStatus: 'ESTIMATED',
                      }))
                    );
                    onClose();
                  }}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirm &amp; Save {recognizedItems.length} Item(s) to {mealType}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {mode === 'LABEL' && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-[11px] text-emerald-900">
              <strong>100% On-Device Nutrition Label Analyzer:</strong> Upload or photograph the{' '}
              <em>Nutritional Information</em> table on any packet. Quantra extracts Per 100g &amp;
              Per Serving macros locally and calculates your exact serving calories.
            </div>

            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload / Capture Nutrition Label</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setLabelError(null);
                    setLabelAnalysis(null);
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') {
                        setLabelPreview(reader.result);
                      }
                    };
                    reader.readAsDataURL(file);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            {labelPreview && (
              <div className="flex items-start gap-3">
                <img
                  src={labelPreview}
                  alt="Nutrition label preview"
                  className="w-28 h-36 rounded-xl object-cover border border-slate-200 shrink-0"
                />
                <div className="flex-1 space-y-2">
                  <p className="text-[11px] text-slate-600">
                    Tip: For curved or glossy packets, frame closely around the{' '}
                    <strong>Nutritional Information</strong> table for cleanest OCR.
                  </p>
                  <button
                    type="button"
                    disabled={isAnalyzingLabel}
                    onClick={async () => {
                      if (!labelPreview) return;
                      setIsAnalyzingLabel(true);
                      setLabelError(null);
                      try {
                        const result = await analyzeNutritionLabelImage(labelPreview, (status) =>
                          setLabelProgress(status)
                        );
                        setLabelAnalysis(result);
                        setLabelProductName(result.productName || 'Packaged Food');
                        setLabelServingSizeG(result.servingSizeGrams || 25);
                        setLabelServingsConsumed(1);
                        setLabelPer100g({
                          calories: result.per100g.calories || 0,
                          proteinGrams: result.per100g.proteinGrams || 0,
                          carbsGrams: result.per100g.carbsGrams || 0,
                          fatGrams: result.per100g.fatGrams || 0,
                          fiberGrams: result.per100g.fiberGrams || 0,
                        });
                      } catch (err) {
                        setLabelError(
                          err instanceof Error ? err.message : 'Failed to analyze nutrition label'
                        );
                      } finally {
                        setIsAnalyzingLabel(false);
                        setLabelProgress('');
                      }
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#17365d] hover:bg-[#1f477a] disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-2"
                  >
                    {isAnalyzingLabel ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{labelProgress || 'Analyzing Label...'}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Analyze Nutrition Label</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {labelError && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{labelError}</span>
              </div>
            )}

            {labelAnalysis && (
              <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/35 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-[#243047]">
                    Extracted Label Values (Verify &amp; Edit)
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      labelAnalysis.confidence === 'HIGH'
                        ? 'bg-emerald-100 text-emerald-800'
                        : labelAnalysis.confidence === 'MEDIUM'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    Confidence: {labelAnalysis.confidence}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500">Product Name</label>
                    <input
                      type="text"
                      value={labelProductName}
                      onChange={(e) => setLabelProductName(e.target.value)}
                      placeholder="e.g., A2B Special Mixture"
                      className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500">
                      Barcode (optional, caches for future scans)
                    </label>
                    <input
                      type="text"
                      value={labelBarcode}
                      onChange={(e) => setLabelBarcode(e.target.value)}
                      placeholder="e.g., 8907003503588"
                      className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                </div>

                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Per 100g Values
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500">Calories / 100g</label>
                    <input
                      type="number"
                      value={labelPer100g.calories}
                      onChange={(e) =>
                        setLabelPer100g((p) => ({ ...p, calories: Math.max(0, Number(e.target.value)) }))
                      }
                      className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500">Protein / 100g (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={labelPer100g.proteinGrams}
                      onChange={(e) =>
                        setLabelPer100g((p) => ({
                          ...p,
                          proteinGrams: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500">Carbs / 100g (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={labelPer100g.carbsGrams}
                      onChange={(e) =>
                        setLabelPer100g((p) => ({
                          ...p,
                          carbsGrams: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500">Fat / 100g (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={labelPer100g.fatGrams}
                      onChange={(e) =>
                        setLabelPer100g((p) => ({
                          ...p,
                          fatGrams: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500">
                      Serving Size (grams)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={labelServingSizeG}
                      onChange={(e) => setLabelServingSizeG(Math.max(1, Number(e.target.value)))}
                      className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500">
                      Servings Consumed
                    </label>
                    <input
                      type="number"
                      min={0.25}
                      step={0.25}
                      value={labelServingsConsumed}
                      onChange={(e) =>
                        setLabelServingsConsumed(Math.max(0.25, Number(e.target.value)))
                      }
                      className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold"
                    />
                  </div>
                </div>

                {(() => {
                  const perServingCalc = calculateFromPer100g(labelPer100g, labelServingSizeG);
                  const totalConsumedCalc = calculateFromServing(
                    perServingCalc,
                    labelServingsConsumed
                  );
                  return (
                    <>
                      <div className="p-3 rounded-xl bg-white border border-emerald-200 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-600">
                          <span>Per 1 Serving ({labelServingSizeG}g):</span>
                          <span className="font-bold text-[#243047]">
                            {perServingCalc.calories} kcal · P {perServingCalc.proteinGrams}g · C{' '}
                            {perServingCalc.carbsGrams}g · F {perServingCalc.fatGrams}g
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs font-extrabold text-emerald-800 pt-1 border-t border-slate-100">
                          <span>
                            Total for {labelServingsConsumed} serving(s) (
                            {Math.round(labelServingSizeG * labelServingsConsumed)}g):
                          </span>
                          <span>
                            {totalConsumedCalc.calories} kcal · P {totalConsumedCalc.proteinGrams}g ·
                            C {totalConsumedCalc.carbsGrams}g · F {totalConsumedCalc.fatGrams}g
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const cleanBarcode = labelBarcode.replace(/[^\d]/g, '');
                          if (cleanBarcode.length >= 8) {
                            saveCustomBarcodeProduct({
                              found: true,
                              barcode: cleanBarcode,
                              productName: labelProductName.trim() || 'Packaged Food',
                              servingSizeLabel: `${labelServingSizeG}g`,
                              servingSizeGrams: labelServingSizeG,
                              per100g: labelPer100g,
                              perServing: perServingCalc,
                              nutritionSource: 'Nutrition Label OCR (User Verified)',
                              incompleteNutrition: false,
                            });
                          }
                          onSaveMeals([
                            {
                              mealType,
                              name: labelProductName.trim() || 'Packaged Food',
                              calories: totalConsumedCalc.calories,
                              proteinGrams: totalConsumedCalc.proteinGrams,
                              carbsGrams: totalConsumedCalc.carbsGrams,
                              fatGrams: totalConsumedCalc.fatGrams,
                              fiberGrams: totalConsumedCalc.fiberGrams,
                              quantity: labelServingsConsumed,
                              unit: 'serving',
                              portionDescription: `${labelServingsConsumed} serving(s) × ${labelServingSizeG}g`,
                              sourceType: cleanBarcode.length >= 8 ? 'BARCODE' : 'MANUAL',
                              nutritionSource: 'Nutrition Label OCR (On-Device)',
                              verificationStatus: 'VERIFIED',
                              barcode: cleanBarcode.length >= 8 ? cleanBarcode : undefined,
                            },
                          ]);
                          onClose();
                        }}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          Confirm &amp; Save ({totalConsumedCalc.calories} kcal) to {mealType}
                        </span>
                      </button>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
