// ============================================================
// HydroSmart — Sensor Telemetry Health Fusion Engine
// Evaluates ESP32 Telemetry + Targets + Historical Trends
// ============================================================

import {
  ESP32HealthInput,
  HistoricalHealthInput,
  CropTargetProfile,
  MultimodalHealthAssessment,
  HealthTrend,
} from './types';

/**
 * Calculate historical trajectory from recent observation records
 */
function evaluateHistoricalTrends(
  history: HistoricalHealthInput
): {
  trend: HealthTrend;
  trendExplanation?: string;
} {
  const records = history.previousObservations;
  if (!records || records.length < 3) {
    return {
      trend: 'insufficient_data',
      trendExplanation: 'Fewer than 3 observations logged. Continuous monitoring will establish longitudinal trend trajectory.',
    };
  }

  // Look at recent 5 scores
  const recent = records.slice(0, 5);
  const scores = recent.map(r => r.overallHealthScore ?? 75).reverse();

  let deltaSum = 0;
  for (let i = 1; i < scores.length; i++) {
    deltaSum += scores[i] - scores[i - 1];
  }
  const avgDelta = deltaSum / (scores.length - 1);

  if (avgDelta > 2.5) {
    return {
      trend: 'improving',
      trendExplanation: `Health trajectory is improving (+${avgDelta.toFixed(1)} pts/step) as environmental balance stabilizes.`,
    };
  } else if (avgDelta < -2.5) {
    return {
      trend: 'declining',
      trendExplanation: `Health trajectory is declining (${avgDelta.toFixed(1)} pts/step). Environmental stress is compounding.`,
    };
  } else {
    return {
      trend: 'stable',
      trendExplanation: 'System equilibrium is stable with consistent physiological metrics across recent snapshots.',
    };
  }
}

/**
 * Sensor Health Fusion Engine
 * Combines ESP32 Real-Time Telemetry + Target Envelopes + Historical Trajectory.
 */
export function multimodalHealthEngine(
  esp32: ESP32HealthInput,
  history: HistoricalHealthInput,
  cropProfile: CropTargetProfile
): MultimodalHealthAssessment {
  const timestamp = Date.now();

  const observations: string[] = [];
  const interpretations: string[] = [];
  const explanations: string[] = [];
  const anomalies: string[] = [];

  // ============================================================
  // 1. RAW SENSORY OBSERVATIONS (Verifiable Facts)
  // ============================================================

  // ESP32 Observations
  if (esp32.ph !== undefined) {
    observations.push(`ESP32 chemical sensor measured pH at ${esp32.ph.toFixed(2)} (Configured target: ${cropProfile.phMin} - ${cropProfile.phMax}).`);
  } else {
    observations.push('ESP32 pH telemetry is currently unavailable.');
  }

  if (esp32.tds !== undefined) {
    observations.push(`ESP32 electrical conductivity measured TDS at ${Math.round(esp32.tds)} PPM (Configured target: ${cropProfile.tdsMin} - ${cropProfile.tdsMax} PPM).`);
  } else {
    observations.push('ESP32 TDS telemetry is currently unavailable.');
  }

  if (esp32.waterLevel !== undefined) {
    observations.push(`Ultrasonic sensor measured reservoir water level at ${Math.round(esp32.waterLevel)}% capacity (${esp32.distance ? esp32.distance.toFixed(1) : '--'} cm distance).`);
  }

  // Historical Trends
  const { trend, trendExplanation } = evaluateHistoricalTrends(history);
  if (trendExplanation) {
    observations.push(`Historical log: ${trendExplanation}`);
  }

  // ============================================================
  // 2. AGRONOMIC INTERPRETATIONS & ANOMALY EVALUATION
  // ============================================================

  const hasPh = esp32.ph !== undefined;
  const hasTds = esp32.tds !== undefined;
  const hasWater = esp32.waterLevel !== undefined;

  const phVal = esp32.ph ?? 6.0;
  const tdsVal = esp32.tds ?? 900;
  const waterVal = esp32.waterLevel ?? 80;

  const isPhHigh = hasPh && phVal > cropProfile.phMax;
  const isPhLow = hasPh && phVal < cropProfile.phMin;
  const isTdsHigh = hasTds && tdsVal > cropProfile.tdsMax;
  const isTdsLow = hasTds && tdsVal < cropProfile.tdsMin;
  const isWaterCritical = hasWater && waterVal < 18;
  const isWaterLow = hasWater && waterVal < 30;

  let environmentalState: 'optimal' | 'warning' | 'critical' = 'optimal';
  if (isWaterCritical || (isPhHigh && isTdsHigh) || (isPhLow && isTdsLow)) {
    environmentalState = 'critical';
  } else if (isPhHigh || isPhLow || isTdsHigh || isTdsLow || isWaterLow) {
    environmentalState = 'warning';
  }

  // Scenario A: Nutrient Depletion
  if (isTdsLow) {
    anomalies.push('Nutrient Deprivation');
    interpretations.push(`TDS concentration (${Math.round(tdsVal)} PPM) is below target minimum (${cropProfile.tdsMin} PPM).`);
    explanations.push('Available mineral ions in the reservoir solution are depleted. Supplement with balanced hydroponic nutrient stock.');
  }

  // Scenario B: Alkaline Chemical Lockout
  if (isPhHigh) {
    anomalies.push('Alkaline Chemical Lockout');
    interpretations.push(`Solution pH (${phVal.toFixed(2)}) is alkaline and exceeds target maximum (${cropProfile.phMax}).`);
    explanations.push('Elevated pH precipitates micronutrients such as iron and phosphorus, impeding root uptake even when TDS is sufficient.');
  }

  // Scenario C: Acidic Root Burn Risk
  if (isPhLow) {
    anomalies.push('Acidic Root Zone');
    interpretations.push(`Solution pH (${phVal.toFixed(2)}) is acidic and below target minimum (${cropProfile.phMin}).`);
    explanations.push('Excessively low pH can damage delicate root hairs and reduce potassium/calcium uptake.');
  }

  // Scenario D: Osmotic Salinity / Fertilizer Burn
  if (isTdsHigh) {
    anomalies.push('Osmotic Fertilizer Elevation');
    interpretations.push(`TDS concentration (${Math.round(tdsVal)} PPM) exceeds safe maximum (${cropProfile.tdsMax} PPM).`);
    explanations.push('High mineral salt concentration creates osmotic pressure around the roots, hindering water uptake.');
  }

  // Scenario E: Hydraulic Deficit
  if (isWaterCritical) {
    anomalies.push('Severe Hydraulic Deficit');
    interpretations.push('Critical reservoir volume poses immediate risk of pump cavitation and dry roots.');
    explanations.push('Water level is below 18%. Refill reservoir promptly with conditioned water.');
  } else if (isWaterLow) {
    anomalies.push('Low Reservoir Level');
    interpretations.push(`Reservoir level is at ${Math.round(waterVal)}% capacity.`);
    explanations.push('Water replenishment recommended before reaching critical limits.');
  }

  // Scenario F: Optimal Equilibrium
  if (environmentalState === 'optimal') {
    interpretations.push('Closed-loop solution chemistry is synchronized within optimal physiological bounds.');
    explanations.push('pH, nutrient salinity, and water volume align with metabolic requirements for ' + cropProfile.name + '.');
  }

  // ============================================================
  // 3. COMPOSITE OVERALL SCORE CALCULATION
  // Non-linear evaluation respecting limiting factor dynamics
  // ============================================================

  const phScore = hasPh ? (isPhHigh || isPhLow ? 65 : 95) : 80;
  const tdsScore = hasTds ? (isTdsHigh || isTdsLow ? 65 : 95) : 80;
  const waterScore = hasWater ? (isWaterCritical ? 10 : isWaterLow ? 60 : 95) : 80;

  const envScore = Math.round(phScore * 0.35 + tdsScore * 0.35 + waterScore * 0.30);

  let overallScore = envScore;
  if (isWaterCritical) {
    overallScore = Math.min(overallScore, 40);
  } else if (anomalies.length > 0) {
    overallScore = Math.min(overallScore, 75);
  }

  let overallHealthState: 'optimal' | 'warning' | 'critical' = 'optimal';
  if (overallScore < 50 || isWaterCritical) {
    overallHealthState = 'critical';
  } else if (overallScore < 80 || anomalies.length > 0) {
    overallHealthState = 'warning';
  }

  // Confidence based on active sensor telemetry
  let confidence = 50;
  if (esp32.mode === 'real' && !esp32.isStale) confidence += 40;
  else if (esp32.mode === 'simulation') confidence += 30;

  return {
    timestamp,
    overallScore,
    environmentalState,
    overallHealthState,
    trend,
    anomalies,
    observations,
    interpretations,
    explanations,
    confidence: Math.min(98, confidence),
  };
}
