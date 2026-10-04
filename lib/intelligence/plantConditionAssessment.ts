// ============================================================
// HydroSmart — Real-Time Plant Condition Assessment Engine
// Multimodal Synthesis: Camera Visual Evidence + ESP32 Ultrasonic Telemetry
// ============================================================

import { PlantDetectionResult } from '@/lib/vision/plantDetector';
import { VisualHealthAnalysisResult } from '@/lib/vision/plantHealthAnalyzer';
import { SensorReading } from '@/lib/esp32/ESP32SerialContext';
import { SupportedLanguageCode, AssistantMode } from '@/lib/assistant/assistantConfig';

export type PlantConditionState =
  | 'HEALTHY'
  | 'YELLOWING_DETECTED'
  | 'WATER_STRESS_LIKELY'
  | 'LOW_WATER_ENVIRONMENT'
  | 'SEVERE_VISUAL_DECLINE'
  | 'POTENTIALLY_DEAD_OR_SEVERELY_DECLINED'
  | 'INSUFFICIENT_INFORMATION';

export interface VisualEvidenceMetrics {
  healthyGreenPercent: number;
  yellowChlorosisPercent: number;
  brownNecrosisPercent: number;
  viableFoliagePercent: number;
  wiltingDetected: boolean;
  canopyCoveragePercent: number;
  canopyDensity: number;
  aspectRatio: number;
}

export interface EnvironmentalEvidenceMetrics {
  waterLevelPercent: number | null;
  waterLevelSource: 'esp32_serial' | 'simulation' | 'none';
  ph: number | null;
  tdsPpm: number | null;
  ultrasonicDistanceCm: number | null;
  isStale: boolean;
}

export interface PlantConditionAssessment {
  state: PlantConditionState;
  stateLabel: string;
  title: string;
  summary: string;
  actionGuidance: string;
  badgeVariant: 'nominal' | 'warning' | 'critical' | 'neutral';
  visualEvidence: VisualEvidenceMetrics;
  environmentalEvidence: EnvironmentalEvidenceMetrics;
  isCameraActive: boolean;
  hasPlantDetected: boolean;
  evaluationTimestamp: number;
  technicalDiagnostics: {
    ruleTriggered: string;
    chlorophyllState: string;
    turgorEstimation: string;
    environmentalCorrelation: string;
    sensorMode: string;
  };
}

export interface EvaluateConditionParams {
  detection: PlantDetectionResult | null;
  visualHealth: VisualHealthAnalysisResult | null;
  telemetry: SensorReading | null;
  esp32Mode: 'real' | 'simulation';
  isTelemetryStale: boolean;
  isCameraActive: boolean;
  language: SupportedLanguageCode;
  userMode: AssistantMode;
}

export function evaluatePlantCondition(params: EvaluateConditionParams): PlantConditionAssessment {
  const {
    detection,
    visualHealth,
    telemetry,
    esp32Mode,
    isTelemetryStale,
    isCameraActive,
    language,
    userMode,
  } = params;

  const isKn = language === 'kn';
  const now = Date.now();

  // 1. Extract visual metrics with safe defaults
  const healthyGreen = visualHealth?.vibrantGreenPercent ?? 0;
  const yellowChlorosis = visualHealth?.chlorosisYellowPercent ?? 0;
  const brownNecrosis = visualHealth?.necroticBrownPercent ?? 0;
  const canopyCoverage = detection?.canopyCoveragePercent ?? visualHealth?.canopyCoveragePercent ?? 0;
  const canopyDensity = visualHealth?.canopyDensity ?? 0;
  const aspectRatio = visualHealth?.aspectRatio ?? 1.0;
  const wilting = visualHealth?.wiltingDetected ?? (aspectRatio < 0.55 || canopyDensity < 0.30);
  const viableFoliage = visualHealth?.viableFoliagePercent ?? Math.max(0, Math.min(100, Math.round((100 - brownNecrosis - (yellowChlorosis * 0.75)) * 10) / 10));

  const visualEvidence: VisualEvidenceMetrics = {
    healthyGreenPercent: healthyGreen,
    yellowChlorosisPercent: yellowChlorosis,
    brownNecrosisPercent: brownNecrosis,
    viableFoliagePercent: viableFoliage,
    wiltingDetected: wilting,
    canopyCoveragePercent: canopyCoverage,
    canopyDensity,
    aspectRatio,
  };

  // 2. Extract environmental metrics
  const waterLevel = telemetry?.waterLevel !== undefined ? Math.round(telemetry.waterLevel) : null;
  const ph = telemetry?.ph !== undefined ? Number(telemetry.ph.toFixed(1)) : null;
  const tds = telemetry?.tds !== undefined ? Math.round(telemetry.tds) : null;
  const distance = telemetry?.distance !== undefined ? Number(telemetry.distance.toFixed(1)) : null;

  const environmentalEvidence: EnvironmentalEvidenceMetrics = {
    waterLevelPercent: waterLevel,
    waterLevelSource: telemetry ? (esp32Mode === 'real' ? 'esp32_serial' : 'simulation') : 'none',
    ph,
    tdsPpm: tds,
    ultrasonicDistanceCm: distance,
    isStale: isTelemetryStale,
  };

  const hasPlantDetected = Boolean(detection?.isPlantDetected && detection.state === 'PLANT_DETECTED');

  // 3. Rule Evaluation Pipeline
  let state: PlantConditionState = 'INSUFFICIENT_INFORMATION';
  let ruleTriggered = 'RULE_0_DEFAULT_INSUFFICIENT';

  // Rule 0: Presence & Optical Readiness Gating
  const isOpticalGated =
    !isCameraActive ||
    !detection ||
    !visualHealth ||
    detection.state === 'SCAN_NOT_READY' ||
    detection.state === 'NO_PLANT_DETECTED' ||
    !detection.isPlantDetected ||
    (detection.state === 'LOW_CONFIDENCE' && canopyCoverage < 2.5);

  if (isOpticalGated) {
    state = 'INSUFFICIENT_INFORMATION';
    ruleTriggered = !isCameraActive
      ? 'CAMERA_INACTIVE'
      : detection?.state === 'NO_PLANT_DETECTED'
      ? 'NO_PLANT_PRESENT'
      : detection?.state === 'SCAN_NOT_READY'
      ? 'OPTICAL_QUALITY_UNSTABLE'
      : 'CANOPY_COVERAGE_TOO_LOW';
  }
  // Rule 1: Potentially Dead or Severely Declined
  else if (brownNecrosis >= 45 || (brownNecrosis >= 35 && healthyGreen < 8)) {
    state = 'POTENTIALLY_DEAD_OR_SEVERELY_DECLINED';
    ruleTriggered = `EXTREME_NECROSIS (brown=${brownNecrosis}%, green=${healthyGreen}%)`;
  }
  // Rule 2: Severe Visual Decline
  else if (brownNecrosis >= 18 || (brownNecrosis >= 12 && yellowChlorosis >= 20)) {
    state = 'SEVERE_VISUAL_DECLINE';
    ruleTriggered = `SEVERE_TISSUE_DECLINE (brown=${brownNecrosis}%, yellow=${yellowChlorosis}%)`;
  }
  // Rule 3: Water Stress Likely (Low reservoir coincident with drooping/wilting or brown dried margins)
  else if (waterLevel !== null && waterLevel < 30 && (wilting || brownNecrosis >= 8)) {
    state = 'WATER_STRESS_LIKELY';
    ruleTriggered = `COINCIDENT_WATER_STRESS (water=${waterLevel}%, wilting=${wilting}, brown=${brownNecrosis}%)`;
  }
  // Rule 4: Low Water Environment (Low reservoir BUT foliage is visibly green and upright)
  else if (waterLevel !== null && waterLevel < 30 && healthyGreen >= 65 && !wilting && brownNecrosis < 8) {
    state = 'LOW_WATER_ENVIRONMENT';
    ruleTriggered = `LOW_WATER_HEALTHY_CANOPY (water=${waterLevel}%, green=${healthyGreen}%, wilting=false)`;
  }
  // Rule 5: Yellowing Detected (Chlorosis without critical water deficit)
  else if (yellowChlorosis >= 12) {
    state = 'YELLOWING_DETECTED';
    ruleTriggered = `CHLOROSIS_DETECTED (yellow=${yellowChlorosis}%, water=${waterLevel ?? 'N/A'}%)`;
  }
  // Rule 6: Healthy Foliage
  else if (healthyGreen >= 65 && yellowChlorosis < 12 && brownNecrosis < 8 && !wilting) {
    state = 'HEALTHY';
    ruleTriggered = `NOMINAL_CANOPY (green=${healthyGreen}%, yellow=${yellowChlorosis}%, brown=${brownNecrosis}%)`;
  }
  // Fallback for moderate visual cases
  else if (healthyGreen >= 50 && brownNecrosis < 15) {
    state = 'HEALTHY';
    ruleTriggered = `MODERATE_NOMINAL_CANOPY (green=${healthyGreen}%)`;
  } else {
    state = 'INSUFFICIENT_INFORMATION';
    ruleTriggered = 'MARGINAL_EVIDENCE_INCONCLUSIVE';
  }

  // 4. Copy Generation (Bilingual + Farmer vs Technical)
  let stateLabel = '';
  let title = '';
  let summary = '';
  let actionGuidance = '';
  let badgeVariant: 'nominal' | 'warning' | 'critical' | 'neutral' = 'neutral';

  switch (state) {
    case 'HEALTHY':
      badgeVariant = 'nominal';
      stateLabel = isKn ? 'ಆರೋಗ್ಯಕರ' : 'Healthy';
      title = isKn ? 'ಆರೋಗ್ಯಕರ ಎಲೆಗಳು ಮತ್ತು ಸಮತೋಲಿತ ತೇವಾಂಶ' : 'Healthy Foliage & Balanced Hydration';
      summary = isKn
        ? 'ಎಲೆಗಳು ದಟ್ಟ ಹಸಿರಾಗಿದ್ದು ಉತ್ತಮವಾಗಿವೆ. ನೀರಿನ ಮಟ್ಟ ಮತ್ತು ಪೋಷಕಾಂಶಗಳು ಸಮರ್ಪಕವಾಗಿವೆ.'
        : 'Vibrant green foliage with robust canopy posture. Reservoir hydration and nutrient density are within nominal bounds.';
      actionGuidance = isKn
        ? 'ಯಾವುದೇ ತುರ್ತು ಕ್ರಮ ಅಗತ್ಯವಿಲ್ಲ. ನಿಯಮಿತ ತಪಾಸಣೆ ಮುಂದುವರಿಸಿ.'
        : 'No corrective action needed. Continue standard hydroponic monitoring cycle.';
      break;

    case 'YELLOWING_DETECTED':
      badgeVariant = 'warning';
      stateLabel = isKn ? 'ಎಲೆಗಳಲ್ಲಿ ಹಳದಿ ಪತ್ತೆ' : 'Yellowing Detected';
      title = isKn ? 'ಎಲೆಗಳಲ್ಲಿ ಹಳದಿ ಬಣ್ಣ ಕಂಡುಬಂದಿದೆ (ಕ್ಲೋರೋಸಿಸ್)' : 'Visible Leaf Yellowing Detected (Chlorosis)';
      summary = isKn
        ? `ಎಲೆಗಳ ಶೇ. ${yellowChlorosis}% ಭಾಗದಲ್ಲಿ ಹಳದಿ ಬಣ್ಣ ಕಾಣಿಸುತ್ತಿದೆ. ನೀರಿನ ಮಟ್ಟ ಸರಿಯಾಗಿದ್ದರೂ ಪೋಷಕಾಂಶ ಹೀರಿಕೊಳ್ಳುವಿಕೆಯಲ್ಲಿ ಏರುಪೇರಾಗಿರಬಹುದು.`
        : `${yellowChlorosis}% of visible leaf area displays pale yellow discoloration while water volume remains adequate. This may indicate nutrient uptake imbalance or pH shift.`;
      actionGuidance = isKn
        ? 'ಅತಿಯಾಗಿ ನೀರು ಹಾಕಬೇಡಿ. TDS ಮತ್ತು pH ಮಟ್ಟವನ್ನು ಮೊದಲು ಪರೀಕ್ಷಿಸಿ ಪೋಷಕಾಂಶ ಸರಿಹೊಂದಿಸಿ.'
        : 'Verify reservoir pH (5.8–6.5) and TDS before dosing. Do not overwater; check root aeration.';
      break;

    case 'WATER_STRESS_LIKELY':
      badgeVariant = 'critical';
      stateLabel = isKn ? 'ನೀರಿನ ಕೊರತೆಯ ಸಂಭವನೀಯತೆ' : 'Water Stress Likely';
      title = isKn ? 'ನೀರಿನ ಕೊರತೆ ಮತ್ತು ಎಲೆಗಳ ಬಾಡುವಿಕೆ' : 'Likely Water Stress (Drooping / Low Reservoir)';
      summary = isKn
        ? `ತೊಟ್ಟಿಯಲ್ಲಿ ನೀರಿನ ಮಟ್ಟ ಕಡಿಮೆ (${waterLevel ?? '--'}%) ಇದ್ದು, ಜೊತೆಗೆ ಎಲೆಗಳು ಬಾಡುತ್ತಿವೆ ಅಥವಾ ಒಣಗುತ್ತಿವೆ.`
        : `Coincident evidence detected: Reservoir water is critically low (${waterLevel ?? '--'}%) alongside optical leaf drooping or edge desiccation.`;
      actionGuidance = isKn
        ? 'ತಕ್ಷಣ ನೀರಿನ ತೊಟ್ಟಿಯನ್ನು ಪರಿಶೀಲಿಸಿ ನೀರು ತುಂಬಿಸಿ. ಪಂಪ್ ಸರಾಗವಾಗಿ ಕೆಲಸ ಮಾಡುತ್ತಿದೆಯೇ ಗಮನಿಸಿ.'
        : 'Immediately refill nutrient reservoir. Verify submersible pump operation and delivery drippers.';
      break;

    case 'LOW_WATER_ENVIRONMENT':
      badgeVariant = 'warning';
      stateLabel = isKn ? 'ತೊಟ್ಟಿಯಲ್ಲಿ ನೀರು ಕಡಿಮೆ' : 'Low Reservoir Level';
      title = isKn ? 'ತೊಟ್ಟಿಯಲ್ಲಿ ನೀರಿನ ಮಟ್ಟ ಕಡಿಮೆ (ಗಿಡ ಇನ್ನೂ ಹಸಿರಾಗಿದೆ)' : 'Low Reservoir Water Level (Foliage Still Upright)';
      summary = isKn
        ? `ತೊಟ್ಟಿಯಲ್ಲಿ ನೀರು ಕಡಿಮೆಯಾಗಿದೆ (${waterLevel ?? '--'}%), ಆದರೆ ಗಿಡದ ಎಲೆಗಳು ಇನ್ನೂ ಆರೋಗ್ಯಕರ ಹಸಿರಾಗಿವೆ. ಬಾಡುವ ಲಕ್ಷಣಗಳು ಇನ್ನೂ ಕಾಣಿಸಿಲ್ಲ.`
        : `Reservoir volume is depleted (${waterLevel ?? '--'}%), but plant canopy remains visibly green and upright without wilting. Stress has not yet visibly manifested.`;
      actionGuidance = isKn
        ? 'ಗಿಡ ಬಾಡುವ ಮುಂಚೆಯೇ ಶೀಘ್ರವಾಗಿ ತೊಟ್ಟಿಗೆ ನೀರು ಅಥವಾ ಪೋಷಕಾಂಶ ದ್ರಾವಣ ತುಂಬಿಸಿ.'
        : 'Replenish reservoir within the next cycle to prevent sudden turgor loss and wilt onset.';
      break;

    case 'SEVERE_VISUAL_DECLINE':
      badgeVariant = 'critical';
      stateLabel = isKn ? 'ತೀವ್ರ ಎಲೆ ಕ್ಷೀಣತೆ' : 'Severe Visual Decline';
      title = isKn ? 'ಗಿಡದ ಎಲೆಗಳಲ್ಲಿ ತೀವ್ರ ಹಾನಿ ಪತ್ತೆ' : 'Severe Foliage Decline Detected';
      summary = isKn
        ? `ಎಲೆಗಳಲ್ಲಿ ಗಣನೀಯ ಪ್ರಮಾಣದ ಕಂದು (${brownNecrosis}%) ಮತ್ತು ಹಳದಿ ಹಾನಿ ಉಂಟಾಗಿದೆ. ಗಿಡ ತೀವ್ರ ಒತ್ತಡದಲ್ಲಿದೆ.`
        : `Substantial leaf browning (${brownNecrosis}%) and yellowing detected. Plant canopy is undergoing significant optical deterioration.`;
      actionGuidance = isKn
        ? 'ಬೇರುಗಳ ಕೊಳೆತ ಪರೀಕ್ಷಿಸಿ, pH ಮತ್ತು ಪೋಷಕಾಂಶ ತಕ್ಷಣವೇ ಸರಿಪಡಿಸಿ. ಒಣಗಿದ ಎಲೆಗಳನ್ನು ತೆಗೆಯಿರಿ.'
        : 'Inspect root zone for rot or biofilm, verify electrical conductivity (EC), and flush reservoir if needed.';
      break;

    case 'POTENTIALLY_DEAD_OR_SEVERELY_DECLINED':
      badgeVariant = 'critical';
      stateLabel = isKn ? 'ಗಿಡ ಒಣಗಿರುವ ಸಾಧ್ಯತೆ' : 'Severely Declined / Dead';
      title = isKn ? 'ಗಿಡ ಸಂಪೂರ್ಣ ಒಣಗಿರುವ / ಹಾನಿಗೊಳಗಾಗಿರುವ ಸಾಧ್ಯತೆ' : 'Potential Specimen Collapse / Severe Necrosis';
      summary = isKn
        ? `ಹೆಚ್ಚಿನ ಎಲೆಗಳು ಒಣಗಿ ಕಂದು ಬಣ್ಣಕ್ಕೆ ತಿರುಗಿವೆ (${brownNecrosis}%). ಜೀವಂತ ಹಸಿರು ಎಲೆಗಳು ಅತ್ಯಲ್ಪವಾಗಿವೆ (${healthyGreen}%).`
        : `Pervasive necrotic brown tissue (${brownNecrosis}%) across visible foliage with minimal viable green tissue remaining (${healthyGreen}%).`;
      actionGuidance = isKn
        ? 'ಗಿಡದ ಕಾಂಡ ಹಾಗೂ ಬೇರಿನಲ್ಲಿ ಜೀವವಿದೆಯೇ ಪರೀಕ್ಷಿಸಿ. ಒಣಗಿ ಹಾಳಾಗಿದ್ದರೆ ಹೊಸ ಗಿಡ ನೆಡುವುದು ಸೂಕ್ತ.'
        : 'Inspect crown and stems for viable tissue. If stems are brittle and dry, replace specimen and disinfect reservoir.';
      break;

    case 'INSUFFICIENT_INFORMATION':
    default:
      badgeVariant = 'neutral';
      stateLabel = isKn ? 'ಮಾಹಿತಿ ಅಪೂರ್ಣ' : 'Insufficient Data';
      title = isKn ? 'ವೀಕ್ಷಣೆ ಅಪೂರ್ಣ / ಅಸ್ಪಷ್ಟ ಮಾಹಿತಿ' : 'Visual Assessment Incomplete';
      summary = isKn
        ? !isCameraActive
          ? 'ಕ್ಯಾಮೆರಾ ಆಫ್ ಆಗಿದೆ. ಗಿಡದ ಸ್ಥಿತಿಯನ್ನು ಅಳೆಯಲು ಲೈವ್ ಕ್ಯಾಮೆರಾವನ್ನು ಪ್ರಾರಂಭಿಸಿ.'
          : 'ಕ್ಯಾಮೆರಾದಲ್ಲಿ ಗಿಡ ಸ್ಪಷ್ಟವಾಗಿ ಕಾಣುತ್ತಿಲ್ಲ ಅಥವಾ ಬೆಳಕು ಕಡಿಮೆಯಾಗಿದೆ. ಗಿಡವನ್ನು ಸರಿಯಾಗಿ ಫೋಕಸ್ ಮಾಡಿ.'
        : !isCameraActive
          ? 'Live optical camera is offline. Start camera stream to evaluate real-time foliage condition.'
          : 'Plant canopy cannot be reliably isolated. Ensure adequate lighting and aim camera directly at the specimen.';
      actionGuidance = isKn
        ? 'ಕ್ಯಾಮೆರಾ ಆನ್ ಮಾಡಿ ಗಿಡದ ಎಲೆಗಳು ಪರದೆಯಲ್ಲಿ ಸ್ಪಷ್ಟವಾಗಿ ಕಾಣುವಂತೆ ಇರಿಸಿ.'
        : 'Activate camera and adjust physical placement so leaf surfaces fill the center frame reticle.';
      break;
  }

  // Refine for Technical Mode
  if (userMode === 'technical') {
    actionGuidance = `${actionGuidance} [Trigger: ${ruleTriggered}]`;
  }

  return {
    state,
    stateLabel,
    title,
    summary,
    actionGuidance,
    badgeVariant,
    visualEvidence,
    environmentalEvidence,
    isCameraActive,
    hasPlantDetected,
    evaluationTimestamp: now,
    technicalDiagnostics: {
      ruleTriggered,
      chlorophyllState: `Green: ${healthyGreen}%, Yellow: ${yellowChlorosis}%, Brown: ${brownNecrosis}%`,
      turgorEstimation: wilting ? 'Turgor Loss / Drooping Anomaly Detected' : 'Upright Turgid Morphology',
      environmentalCorrelation:
        waterLevel !== null
          ? `Water Level: ${waterLevel}% (${esp32Mode.toUpperCase()}), pH: ${ph ?? 'N/A'}, TDS: ${tds ?? 'N/A'} ppm`
          : 'Environmental Telemetry Pending',
      sensorMode: esp32Mode === 'real' ? 'Real Hardware (Web Serial)' : 'Virtual Simulation',
    },
  };
}
