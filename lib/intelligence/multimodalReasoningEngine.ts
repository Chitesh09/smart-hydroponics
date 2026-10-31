// ============================================================
// HydroSmart — Sensor Agronomic Reasoning Engine
// Transparent, Evidence-Based Closed-Loop Sensor Synthesis
// ============================================================

import {
  PlantReasoningEvent,
  StructuredHealthState,
  ReasoningConfidenceLevel,
  MultimodalScenarioCode,
} from './types';
import {
  NormalizedEvidencePackage,
  normalizePlantEvidence,
  RawEvidenceInputs,
} from './evidenceNormalization';

export const REASONING_ENGINE_VERSION = 'hydrosmart-sensor-reasoning-v2.0.0';

/**
 * Execute evidence-based reasoning over normalized sensory inputs
 */
export function evaluateMultimodalReasoning(
  pkg: NormalizedEvidencePackage
): PlantReasoningEvent {
  const now = pkg.timestamp || Date.now();
  const plantId = pkg.plantId;

  const observations: string[] = [];
  const interpretations: string[] = [];
  const recommendations: string[] = [];
  const limitations: string[] = [];
  const conflictingSignals: string[] = [];
  const contributingSignals: string[] = [];

  let scenarioCode: MultimodalScenarioCode = 'STABLE_EQUILIBRIUM';
  let plantState: StructuredHealthState = 'STABLE';
  let confidence: ReasoningConfidenceLevel = 'moderate';

  let primaryFarmerHeadline = '';
  let primaryFarmerWhy = '';
  let primaryFarmerAction = '';

  const {
    isSensorAvailable,
    sensorEvidence,
    hasHistoricalBaseline,
    isSpeciesIdentified,
    speciesName,
    isSimulation,
    cropTargetProfile: target,
  } = pkg;

  const ph = sensorEvidence.ph;
  const tds = sensorEvidence.tds;
  const water = sensorEvidence.waterLevel;

  // ------------------------------------------------------------
  // GATE: SENSOR TELEMETRY OFFLINE / DISCONNECTED
  // ------------------------------------------------------------
  if (!isSensorAvailable) {
    scenarioCode = 'SENSOR_UNAVAILABLE';
    plantState = 'UNKNOWN';
    confidence = 'insufficient_evidence';

    primaryFarmerHeadline = 'Sensor telemetry is currently offline.';
    primaryFarmerWhy = 'Hardware connection to the ESP32 monitoring unit is unavailable. Real-time water, pH, and TDS status cannot be assessed.';
    primaryFarmerAction = 'Connect your ESP32 station or verify USB and power connections in IoT Station.';

    limitations.push('Environmental telemetry is offline. Closed-loop nutrient, pH, and reservoir metrics cannot be verified.');
    recommendations.push('Connect sensor station via Web Serial to begin real-time monitoring.');

    return {
      id: `re_${now}_${Math.random().toString(36).substring(2, 6)}`,
      plantId,
      timestamp: now,
      scenarioCode,
      plantState,
      evidence: pkg.evidenceList,
      sensorEvidence: pkg.sensorEvidence,
      observations: ['Sensor hardware telemetry offline or link stale.'],
      interpretations: ['Agronomic parameters cannot be evaluated without active telemetry streams.'],
      recommendations,
      confidence,
      confidenceScore: 0,
      contributingSignals: ['telemetry_offline'],
      limitations,
      conflictingSignals,
      reasoningVersion: REASONING_ENGINE_VERSION,
      primaryFarmerHeadline,
      primaryFarmerWhy,
      primaryFarmerAction,
      farmerCopy: {
        observableSummary: primaryFarmerHeadline,
        whySummary: primaryFarmerWhy,
        farmerAction: primaryFarmerAction,
      },
      sensorAvailable: false,
    };
  }

  // ------------------------------------------------------------
  // VERIFIED OBSERVATIONS (Empirical Sensory Facts)
  // ------------------------------------------------------------
  contributingSignals.push(isSimulation ? 'sensors_simulated' : 'sensors_physical');

  if (ph.current !== undefined) {
    observations.push(`Measured solution pH at ${ph.current.toFixed(2)} (${ph.trend}). Target envelope: ${target.phMin.toFixed(1)} - ${target.phMax.toFixed(1)}.`);
  }
  if (tds.current !== undefined) {
    observations.push(`Measured nutrient concentration at ${Math.round(tds.current)} PPM (${tds.trend}). Target envelope: ${target.tdsMin} - ${target.tdsMax} PPM.`);
  }
  if (water.current !== undefined) {
    observations.push(`Measured ultrasonic reservoir capacity at ${Math.round(water.current)}% (${water.trend}). Minimum target: ${target.idealWaterLevelMin}%.`);
  }

  if (isSpeciesIdentified && speciesName) {
    observations.push(`Agronomic targets calibrated for ${speciesName}.`);
  }

  if (!hasHistoricalBaseline) {
    limitations.push('Historical baseline is establishing. Multi-day trend trajectory will become available with continued logging.');
  }

  // ------------------------------------------------------------
  // CORE REASONING SCENARIOS
  // ------------------------------------------------------------
  const isWaterCritical = water.hasAnomaly && water.anomalySeverity === 'critical';
  const isWaterWarning = water.hasAnomaly && water.anomalySeverity === 'warning';
  const isPhCritical = ph.hasAnomaly && ph.anomalySeverity === 'critical';
  const isPhWarning = ph.hasAnomaly && ph.anomalySeverity === 'warning';
  const isTdsCritical = tds.hasAnomaly && tds.anomalySeverity === 'critical';
  const isTdsWarning = tds.hasAnomaly && tds.anomalySeverity === 'warning';

  // SCENARIO 1: CRITICAL WATER LEVEL (Highest Urgency)
  if (isWaterCritical) {
    scenarioCode = 'ENVIRONMENTAL_ANOMALY_ONLY';
    plantState = 'CRITICAL';
    confidence = 'high';

    primaryFarmerHeadline = 'Reservoir water level is critically low!';
    primaryFarmerWhy = water.anomalyDetails || 'Water level in the reservoir has dropped below critical operating limits.';
    primaryFarmerAction = 'Refill the reservoir with balanced water immediately to prevent root drying and pump failure.';

    interpretations.push('Ultrasonic telemetry indicates imminent risk of pump running dry and severe root desiccation.');
    recommendations.push('Refill reservoir immediately with dechlorinated water.');
    recommendations.push('Inspect tank for leaks or excessive evaporation.');
  }

  // SCENARIO 2: COMPOUND STRESS (Water Dropping + TDS Spiking = Evaporative Concentration)
  else if ((isWaterWarning || water.trend === 'falling') && (isTdsWarning || tds.trend === 'rising') && tds.current && tds.current > target.tdsMax) {
    scenarioCode = 'CORRELATED_ENVIRONMENTAL_STRESS';
    plantState = 'ATTENTION';
    confidence = 'high';

    primaryFarmerHeadline = 'Water loss is concentrating nutrient salts.';
    primaryFarmerWhy = `Reservoir volume is decreasing while nutrient TDS has climbed to ${Math.round(tds.current)} PPM. Plants transpire water faster than salts, concentrating the solution.`;
    primaryFarmerAction = 'Top off the reservoir with fresh water to dilute nutrients back into target range.';

    interpretations.push('Evaporative concentration pattern confirmed: falling reservoir level coincides with rising electrical conductivity.');
    recommendations.push('Add fresh water to dilute nutrient concentration back below ' + target.tdsMax + ' PPM.');
    recommendations.push('Monitor pH after dilution as freshwater addition will adjust alkalinity.');
  }

  // SCENARIO 3: CRITICAL pH LOCKOUT
  else if (isPhCritical && ph.current !== undefined) {
    scenarioCode = 'ENVIRONMENTAL_ANOMALY_ONLY';
    plantState = 'CRITICAL';
    confidence = 'high';

    const isAcidic = ph.current < target.phMin;
    primaryFarmerHeadline = isAcidic ? 'Solution pH is dangerously acidic (Nutrient Lockout Risk).' : 'Solution pH is dangerously alkaline (Nutrient Lockout Risk).';
    primaryFarmerWhy = ph.anomalyDetails || `pH level of ${ph.current.toFixed(2)} blocks root uptake of essential micronutrients (iron, phosphorus, manganese).`;
    primaryFarmerAction = isAcidic ? 'Add pH Up buffer in small increments to bring pH into optimal range.' : 'Add pH Down buffer in small increments to bring pH into optimal range.';

    interpretations.push(`Severe chemical imbalance: pH ${ph.current.toFixed(2)} induces complete mineral precipitation and root-zone lockout.`);
    recommendations.push(primaryFarmerAction);
    recommendations.push('Re-test pH 30 minutes after dosing buffer to verify stabilization.');
  }

  // SCENARIO 4: CRITICAL TDS / NUTRIENT EXTREME
  else if (isTdsCritical && tds.current !== undefined) {
    scenarioCode = 'ENVIRONMENTAL_ANOMALY_ONLY';
    plantState = 'CRITICAL';
    confidence = 'high';

    const isDepleted = tds.current < target.tdsMin;
    primaryFarmerHeadline = isDepleted ? 'Nutrients are severely depleted.' : 'Nutrient salts are at toxic concentration.';
    primaryFarmerWhy = tds.anomalyDetails || (isDepleted ? 'Plants have consumed available minerals; starvation will halt growth.' : 'Extreme osmotic pressure from excess salts causes root dehydration.');
    primaryFarmerAction = isDepleted ? 'Add hydroponic nutrient formula to restore target concentration.' : 'Dilute solution with clean water or flush reservoir.';

    interpretations.push(`TDS ${Math.round(tds.current)} PPM is far outside agronomic tolerance limits (${target.tdsMin} - ${target.tdsMax} PPM).`);
    recommendations.push(primaryFarmerAction);
  }

  // SCENARIO 5: MODERATE pH WARNING
  else if (isPhWarning && ph.current !== undefined) {
    scenarioCode = 'ENVIRONMENTAL_ANOMALY_ONLY';
    plantState = 'ATTENTION';
    confidence = 'moderate';

    const isAcidic = ph.current < target.phMin;
    primaryFarmerHeadline = isAcidic ? 'Solution pH is drifting low.' : 'Solution pH is drifting high.';
    primaryFarmerWhy = `pH is at ${ph.current.toFixed(2)} (target: ${target.phMin.toFixed(1)} - ${target.phMax.toFixed(1)}). Early adjustment prevents nutrient lockout.`;
    primaryFarmerAction = isAcidic ? 'Add a small dose of pH Up buffer.' : 'Add a small dose of pH Down buffer.';

    interpretations.push(`Mild pH excursion detected (${ph.current.toFixed(2)}). Sub-optimal absorption efficiency for ${speciesName || 'crop'}.`);
    recommendations.push(primaryFarmerAction);
  }

  // SCENARIO 6: MODERATE TDS WARNING
  else if (isTdsWarning && tds.current !== undefined) {
    scenarioCode = 'ENVIRONMENTAL_ANOMALY_ONLY';
    plantState = 'ATTENTION';
    confidence = 'moderate';

    const isLow = tds.current < target.tdsMin;
    primaryFarmerHeadline = isLow ? 'Nutrient levels are slightly low.' : 'Nutrient concentration is slightly high.';
    primaryFarmerWhy = `Nutrient TDS is at ${Math.round(tds.current)} PPM (target: ${target.tdsMin} - ${target.tdsMax} PPM).`;
    primaryFarmerAction = isLow ? 'Add nutrient formula at half-strength to replenish reservoir.' : 'Top off tank with clean water to dilute slightly.';

    interpretations.push(`Nutrient drift: TDS ${Math.round(tds.current)} PPM deviates from optimal cultivation envelope.`);
    recommendations.push(primaryFarmerAction);
  }

  // SCENARIO 7: LOW WATER LEVEL WARNING
  else if (isWaterWarning && water.current !== undefined) {
    scenarioCode = 'ENVIRONMENTAL_ANOMALY_ONLY';
    plantState = 'ATTENTION';
    confidence = 'moderate';

    primaryFarmerHeadline = 'Reservoir water level is getting low.';
    primaryFarmerWhy = `Reservoir capacity is at ${Math.round(water.current)}% (target minimum: ${target.idealWaterLevelMin}%).`;
    primaryFarmerAction = 'Add clean conditioned water to reservoir before level reaches critical threshold.';

    interpretations.push(`Reservoir level (${Math.round(water.current)}%) requires replenishment.`);
    recommendations.push(primaryFarmerAction);
  }

  // SCENARIO 8: STABLE EQUILIBRIUM (Nominal Production State)
  else {
    scenarioCode = 'STABLE_EQUILIBRIUM';
    plantState = 'HEALTHY';
    confidence = 'high';

    primaryFarmerHeadline = 'System environment is in healthy equilibrium.';
    primaryFarmerWhy = `pH (${ph.current?.toFixed(2) ?? '--'}), TDS (${Math.round(tds.current ?? 0)} PPM), and water level (${Math.round(water.current ?? 0)}%) are within target range for ${speciesName || 'your crop'}.`;
    primaryFarmerAction = 'Maintain current environmental balance and verify telemetry regularly.';

    interpretations.push('Closed-loop solution parameters demonstrate agronomic equilibrium and stable root-zone environment.');
    recommendations.push('Continue regular automated monitoring and logging.');
  }

  // Confidence Score calculation (0 - 100)
  let confidenceScore = 80;
  if (isSimulation) confidenceScore -= 15;
  if (!hasHistoricalBaseline) confidenceScore -= 10;
  if (ph.quality !== 'reliable' || tds.quality !== 'reliable') confidenceScore -= 15;
  confidenceScore = Math.max(10, Math.min(100, confidenceScore));

  return {
    id: `re_${now}_${Math.random().toString(36).substring(2, 6)}`,
    plantId,
    timestamp: now,
    scenarioCode,
    plantState,
    evidence: pkg.evidenceList,
    sensorEvidence: pkg.sensorEvidence,
    observations,
    interpretations,
    recommendations,
    confidence,
    confidenceScore,
    contributingSignals,
    limitations,
    conflictingSignals,
    reasoningVersion: REASONING_ENGINE_VERSION,
    primaryFarmerHeadline,
    primaryFarmerWhy,
    primaryFarmerAction,
    farmerCopy: {
      observableSummary: primaryFarmerHeadline,
      whySummary: primaryFarmerWhy,
      farmerAction: primaryFarmerAction,
    },
    sensorAvailable: true,
  };
}

/**
 * Convenience helper: Normalizes raw evidence and executes reasoning pipeline
 */
export function runMultimodalReasoningPipeline(inputs: RawEvidenceInputs): PlantReasoningEvent {
  const normalized = normalizePlantEvidence(inputs);
  return evaluateMultimodalReasoning(normalized);
}

export const runMultimodalPlantReasoning = runMultimodalReasoningPipeline;
