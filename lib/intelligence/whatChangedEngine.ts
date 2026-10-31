/**
 * HydroSmart — "What Changed?" Intelligence Engine
 * 
 * Longitudinal change intelligence layer that compares:
 *   Current State + Previous State + Baseline + Historical Sensor Trends
 * 
 * Answering the core grower question:
 * "What is different about my nutrient solution, water level, and environmental balance compared with before?"
 */

import {
  PlantObservation,
  PlantProfile,
  PlantChangeEvent,
  WhatChangedSummary,
  WhatChangedStatus,
  ChangeDirection,
  ChangeSignificance,
  ChangeConfidence,
  SensorAvailabilityState,
} from './types';
import { WHAT_CHANGED_CONFIG, WhatChangedConfig } from './whatChangedConfig';

/**
 * Evaluates longitudinal changes between the current observation, previous observation,
 * baseline observation, and historical trends.
 */
export function evaluateWhatChanged(
  currentObservation: PlantObservation | null | undefined,
  observationHistory: PlantObservation[] = [],
  plantProfile?: PlantProfile | null,
  customConfig: WhatChangedConfig = WHAT_CHANGED_CONFIG
): WhatChangedSummary {
  const now = currentObservation?.timestamp || Date.now();
  const plantId = currentObservation?.plantId || plantProfile?.plantId || 'plant_primary';

  // 1. Gating Check: Validate Current Observation
  if (!currentObservation) {
    return createEmptySummary(plantId, now, 'insufficient_history', [
      'No current observation provided to evaluate what changed.',
    ]);
  }

  // 2. Sort observations chronologically descending (newest first: [0] = current, [1] = previous)
  const allObservations = [...observationHistory];
  if (!allObservations.some(o => o.id === currentObservation.id)) {
    allObservations.unshift(currentObservation);
  }

  // Sort descending by timestamp
  const sorted = allObservations.sort((a, b) => b.timestamp - a.timestamp);

  // Find index of current
  const currentIndex = sorted.findIndex(o => o.id === currentObservation.id);
  const effectiveCurrent = currentIndex >= 0 ? sorted[currentIndex] : currentObservation;

  // Find immediate previous observation
  const previousObservation = sorted.find((o, idx) => idx > currentIndex && o.id !== effectiveCurrent.id);

  // Find oldest / baseline observation
  const baselineObservation = sorted.length > 0 ? sorted[sorted.length - 1] : undefined;

  // 3. Gating Check: Insufficient History (< 2 observations)
  if (!previousObservation || sorted.length < customConfig.minObservationsRequired) {
    return createEmptySummary(
      plantId,
      now,
      'insufficient_history',
      ['At least two observation snapshots are required to determine longitudinal change.'],
      1
    );
  }

  // Calculate timeframe description
  const timeDeltaMs = effectiveCurrent.timestamp - previousObservation.timestamp;
  const timeDeltaHours = Math.max(0.1, Number((timeDeltaMs / (1000 * 60 * 60)).toFixed(1)));
  const timeframeDescription = formatTimeframe(timeDeltaHours);

  // 4. Sensor Availability
  const sensorAvailability: {
    ph: SensorAvailabilityState;
    tds: SensorAvailabilityState;
    waterLevel: SensorAvailabilityState;
  } = {
    ph: getSensorState(effectiveCurrent.ph, effectiveCurrent.isTelemetryStale, effectiveCurrent.telemetryMode),
    tds: getSensorState(effectiveCurrent.tds, effectiveCurrent.isTelemetryStale, effectiveCurrent.telemetryMode),
    waterLevel: getSensorState(effectiveCurrent.waterLevel, effectiveCurrent.isTelemetryStale, effectiveCurrent.telemetryMode),
  };

  const events: PlantChangeEvent[] = [];
  const limitations: string[] = [];

  // ==========================================================================
  // EVALUATION 1: SENSOR TELEMETRY CHANGES (pH, TDS, Water Level)
  // ==========================================================================

  // --- Solution pH ---
  if (effectiveCurrent.ph !== undefined && previousObservation.ph !== undefined) {
    const phDelta = Number((effectiveCurrent.ph - previousObservation.ph).toFixed(2));
    const absPhDelta = Math.abs(phDelta);
    const significance = getSignificance(absPhDelta, customConfig.ph);
    const isMeaningful = significance !== 'NONE';

    const direction: ChangeDirection = isMeaningful
      ? phDelta > 0 ? 'rising' as ChangeDirection : 'falling' as ChangeDirection
      : 'stable';

    const baselinePh = baselineObservation?.ph;

    const phEvent: PlantChangeEvent = {
      id: `change_ph_${now}`,
      plantId,
      category: 'sensor',
      metric: 'ph',
      label: 'Solution pH',
      previousValue: previousObservation.ph,
      currentValue: effectiveCurrent.ph,
      baselineValue: baselinePh,
      delta: phDelta,
      unit: 'pH',
      direction,
      significance,
      confidence: 'HIGH',
      isMeaningful,
      temporalWindow: 'vs_previous',
      summary: isMeaningful
        ? `pH shifted by ${phDelta > 0 ? '+' : ''}${phDelta} (from ${previousObservation.ph.toFixed(2)} to ${effectiveCurrent.ph.toFixed(2)}).`
        : `pH steady at ${effectiveCurrent.ph.toFixed(2)}.`,
      farmerHeadline: isMeaningful
        ? phDelta > 0 ? 'Water acidity is drifting up' : 'Water acidity is drifting down'
        : 'Water pH is steady',
      farmerWhy: isMeaningful
        ? phDelta > 0
          ? `Solution became less acidic (+${phDelta}). Plant roots or tap water addition can raise pH.`
          : `Solution became more acidic (${phDelta}). Nutrient uptake naturally lowers pH over time.`
        : 'pH has remained within normal daily buffer drift.',
      farmerAction: isMeaningful
        ? Math.abs(phDelta) >= customConfig.ph.significant
          ? phDelta > 0
            ? 'Add a small dose of pH Down buffer to protect nutrient absorption.'
            : 'Add a small dose of pH Up buffer to keep solution balanced.'
          : 'Monitor pH again on next inspection; no immediate action needed.'
        : 'No pH adjustment needed.',
      whyItMatters: 'Nutrient absorption is restricted when pH drifts outside optimal range (5.5 - 6.5).',
      suggestedCheck: 'Check calibration of pH probe in IoT Station.',
      timestamp: now,
      evidenceSource: 'esp32',
    };
    events.push(phEvent);
  }

  // --- Nutrient TDS ---
  if (effectiveCurrent.tds !== undefined && previousObservation.tds !== undefined) {
    const tdsDelta = Math.round(effectiveCurrent.tds - previousObservation.tds);
    const absTdsDelta = Math.abs(tdsDelta);
    const significance = getSignificance(absTdsDelta, customConfig.tds);
    const isMeaningful = significance !== 'NONE';

    const direction: ChangeDirection = isMeaningful
      ? tdsDelta > 0 ? 'rising' as ChangeDirection : 'falling' as ChangeDirection
      : 'stable';

    const baselineTds = baselineObservation?.tds;

    const tdsEvent: PlantChangeEvent = {
      id: `change_tds_${now}`,
      plantId,
      category: 'sensor',
      metric: 'tds',
      label: 'Nutrient TDS',
      previousValue: Math.round(previousObservation.tds),
      currentValue: Math.round(effectiveCurrent.tds),
      baselineValue: baselineTds ? Math.round(baselineTds) : undefined,
      delta: tdsDelta,
      unit: 'PPM',
      direction,
      significance,
      confidence: 'HIGH',
      isMeaningful,
      temporalWindow: 'vs_previous',
      summary: isMeaningful
        ? `TDS changed by ${tdsDelta > 0 ? '+' : ''}${tdsDelta} PPM (from ${Math.round(previousObservation.tds)} to ${Math.round(effectiveCurrent.tds)} PPM).`
        : `TDS steady at ${Math.round(effectiveCurrent.tds)} PPM.`,
      farmerHeadline: isMeaningful
        ? tdsDelta > 0 ? 'Nutrient concentration increased' : 'Nutrient concentration decreased'
        : 'Nutrient level is steady',
      farmerWhy: isMeaningful
        ? tdsDelta > 0
          ? `Salt concentration rose (+${tdsDelta} PPM), typically caused by water evaporation or recent feeding.`
          : `Nutrient salts dropped (${tdsDelta} PPM) as plants consumed minerals.`
        : 'Mineral salt consumption is in steady balance.',
      farmerAction: isMeaningful
        ? tdsDelta < -customConfig.tds.significant
          ? 'Add nutrient solution to replenish depleted minerals.'
          : tdsDelta > customConfig.tds.significant
          ? 'Top off reservoir with fresh water to dilute excess mineral salts.'
          : 'Verify TDS target on next check.'
        : 'No nutrient adjustment needed.',
      whyItMatters: 'Salt accumulation can cause root burn, while depleted minerals cause stunted growth.',
      suggestedCheck: 'Check water level to see if evaporation drove the change.',
      timestamp: now,
      evidenceSource: 'esp32',
    };
    events.push(tdsEvent);
  }

  // --- Reservoir Water Level ---
  if (effectiveCurrent.waterLevel !== undefined && previousObservation.waterLevel !== undefined) {
    const waterDelta = Number((effectiveCurrent.waterLevel - previousObservation.waterLevel).toFixed(1));
    const absWaterDelta = Math.abs(waterDelta);
    const significance = getSignificance(absWaterDelta, customConfig.waterLevel);
    const isMeaningful = significance !== 'NONE';

    const direction: ChangeDirection = isMeaningful
      ? waterDelta > 0 ? 'rising' as ChangeDirection : 'declined'
      : 'stable';

    const baselineWater = baselineObservation?.waterLevel;

    const waterEvent: PlantChangeEvent = {
      id: `change_water_${now}`,
      plantId,
      category: 'sensor',
      metric: 'waterLevel',
      label: 'Reservoir Level',
      previousValue: Math.round(previousObservation.waterLevel),
      currentValue: Math.round(effectiveCurrent.waterLevel),
      baselineValue: baselineWater ? Math.round(baselineWater) : undefined,
      delta: waterDelta,
      unit: '%',
      direction,
      significance,
      confidence: 'HIGH',
      isMeaningful,
      temporalWindow: 'vs_previous',
      summary: isMeaningful
        ? `Reservoir water level shifted by ${waterDelta > 0 ? '+' : ''}${waterDelta}% (from ${Math.round(previousObservation.waterLevel)}% to ${Math.round(effectiveCurrent.waterLevel)}%).`
        : `Water level steady at ${Math.round(effectiveCurrent.waterLevel)}%.`,
      farmerHeadline: isMeaningful
        ? waterDelta > 0 ? 'Water was added to reservoir' : 'Water level dropped'
        : 'Water level is steady',
      farmerWhy: isMeaningful
        ? waterDelta > 0
          ? `Reservoir level rose (+${waterDelta}%), indicating a recent top-off or refilling.`
          : `Water decreased by ${Math.abs(waterDelta)}% through active plant transpiration and evaporation.`
        : 'Water consumption rate is normal.',
      farmerAction: isMeaningful
        ? effectiveCurrent.waterLevel < 35
          ? 'Add water to reservoir soon to protect the pump.'
          : 'Continue normal monitoring cycle.'
        : 'No watering action needed.',
      whyItMatters: 'Submersible pumps require minimum water immersion; dry cycles damage hydroponic roots.',
      suggestedCheck: 'Inspect reservoir sight glass or ultrasonic distance reading.',
      timestamp: now,
      evidenceSource: 'esp32',
    };
    events.push(waterEvent);
  }

  // ==========================================================================
  // EVALUATION 2: ENVIRONMENTAL HEALTH SCORE CHANGES
  // ==========================================================================

  if (
    effectiveCurrent.overallHealthScore !== undefined &&
    previousObservation.overallHealthScore !== undefined
  ) {
    const healthDelta = Math.round(effectiveCurrent.overallHealthScore - previousObservation.overallHealthScore);
    const absHealthDelta = Math.abs(healthDelta);
    const significance = getSignificance(absHealthDelta, customConfig.healthScore);
    const isMeaningful = significance !== 'NONE';

    const isRecovery = healthDelta >= customConfig.healthScore.significant && effectiveCurrent.overallHealthScore >= 80;
    const direction: ChangeDirection = isMeaningful
      ? isRecovery ? 'recovered' : healthDelta > 0 ? 'improved' : 'declined'
      : 'stable';

    if (isMeaningful) {
      events.push({
        id: `change_health_${now}`,
        plantId,
        category: 'health',
        metric: 'overallHealthScore',
        label: 'System Health Score',
        previousValue: previousObservation.overallHealthScore,
        currentValue: effectiveCurrent.overallHealthScore,
        baselineValue: baselineObservation?.overallHealthScore,
        delta: healthDelta,
        unit: 'pts',
        direction,
        significance,
        confidence: 'HIGH',
        isMeaningful: true,
        temporalWindow: 'vs_previous',
        summary: isRecovery
          ? `Environmental health recovered significantly (+${healthDelta} pts to ${effectiveCurrent.overallHealthScore}/100).`
          : healthDelta > 0
          ? `System health score improved by +${healthDelta} pts (now ${effectiveCurrent.overallHealthScore}/100).`
          : `System health score slipped by ${healthDelta} pts (now ${effectiveCurrent.overallHealthScore}/100).`,
        farmerHeadline: isRecovery
          ? 'System environment is showing strong recovery'
          : healthDelta > 0
          ? 'Growing conditions improved'
          : 'System parameters drifted from target',
        farmerWhy: isRecovery
          ? 'Solution parameters stabilized back within configured crop target bounds.'
          : healthDelta > 0
          ? 'Environmental parameters moved closer to ideal target envelope.'
          : 'One or more chemical parameters drifted away from target ranges.',
        farmerAction: isRecovery || healthDelta > 0
          ? 'Maintain current balanced conditions.'
          : 'Check pH and TDS readings against target ranges in dashboard.',
        whyItMatters: 'Composite health score reflects how closely all closed-loop sensors match the crop profile.',
        suggestedCheck: 'Check individual sensor values for the primary drifting channel.',
        timestamp: now,
        evidenceSource: 'system',
      });
    }
  }

  // ==========================================================================
  // EVALUATION 3: PLANT SPECIES & IDENTITY
  // ==========================================================================

  const currSpecies = normalizeSpecies(effectiveCurrent.plantSpecies || plantProfile?.species);
  const prevSpecies = normalizeSpecies(previousObservation.plantSpecies || plantProfile?.species);

  if (currSpecies && prevSpecies && currSpecies !== prevSpecies) {
    const wasUnknown = isUnknownSpecies(prevSpecies);
    const isNowKnown = !isUnknownSpecies(currSpecies);

    if (wasUnknown && isNowKnown) {
      events.push({
        id: `change_species_identified_${now}`,
        plantId,
        category: 'identity',
        metric: 'plantSpecies',
        label: 'Crop Species Configured',
        previousValue: prevSpecies,
        currentValue: currSpecies,
        direction: 'improved',
        significance: 'MODERATE',
        confidence: 'HIGH',
        isMeaningful: true,
        temporalWindow: 'vs_previous',
        summary: `Crop profile registered as ${currSpecies}.`,
        farmerHeadline: `Crop registered as ${currSpecies}`,
        farmerWhy: `Profile target thresholds updated for ${currSpecies}.`,
        farmerAction: 'Review target pH and TDS ranges tailored for this crop.',
        whyItMatters: 'Agronomic target envelopes depend on crop taxonomy.',
        suggestedCheck: 'Confirm profile target envelopes match your crop variety.',
        timestamp: now,
        evidenceSource: 'system',
      });
    }
  }

  // ==========================================================================
  // EVALUATION 4: MULTI-CHANNEL COMPOUND PATTERNS
  // ==========================================================================

  const waterEvent = events.find(e => e.metric === 'waterLevel');
  const tdsEvent = events.find(e => e.metric === 'tds');

  if (
    waterEvent &&
    tdsEvent &&
    waterEvent.direction === 'declined' &&
    ((tdsEvent.currentValue ?? 0) > (tdsEvent.previousValue ?? 0) || tdsEvent.direction === 'changed') &&
    (waterEvent.isMeaningful || tdsEvent.isMeaningful)
  ) {
    events.push({
      id: `change_evap_concentration_${now}`,
      plantId,
      category: 'combined',
      metric: 'water_tds_correlation',
      label: 'Evaporative Concentration',
      direction: 'declined',
      significance: 'MODERATE',
      confidence: 'HIGH',
      isMeaningful: true,
      temporalWindow: 'vs_previous',
      summary: 'Water level fell while TDS climbed, indicating solution concentration via water uptake/evaporation.',
      farmerHeadline: 'Water loss is concentrating nutrient salts',
      farmerWhy: 'Plants and ambient air consume water faster than mineral salts, leaving remaining solution more concentrated.',
      farmerAction: 'Top off the reservoir with clean water to dilute nutrients back to target PPM.',
      whyItMatters: 'Elevated TDS from evaporation can induce osmotic root burn.',
      suggestedCheck: 'Check reservoir volume and add dechlorinated freshwater.',
      timestamp: now,
      evidenceSource: 'esp32',
    });
  }

  // ==========================================================================
  // 5. SYNTHESIS & AGGREGATION
  // ==========================================================================

  const meaningfulEvents = events.filter(e => e.isMeaningful);
  const reviewRequiredItems = events.filter(e => e.requiresReview);
  const sensorChanges = events.filter(e => e.category === 'sensor' && e.isMeaningful);
  const healthChanges = events.filter(e => e.category === 'health');
  const anomalyChanges = events.filter(e => e.category === 'anomaly');
  const identityChanges = events.filter(e => e.category === 'identity');
  const reasoningChanges = events.filter(e => e.category === 'combined' || e.category === 'reasoning');

  const hasMeaningfulChange = meaningfulEvents.length > 0;

  let status: WhatChangedStatus = 'stable_no_change';
  if (hasMeaningfulChange) {
    status = 'meaningful_changes';
  } else if (
    sensorAvailability.ph === 'unavailable' &&
    sensorAvailability.tds === 'unavailable' &&
    sensorAvailability.waterLevel === 'unavailable'
  ) {
    status = 'sensor_unavailable';
  }

  const overallSignificance = determineOverallSignificance(meaningfulEvents);
  const overallDirection = determineOverallDirection(meaningfulEvents);

  const { summaryHeadline, summaryExplanation, farmerHeadline, farmerWhy, farmerAction } =
    synthesizeCopy(
      status,
      overallSignificance,
      overallDirection,
      meaningfulEvents,
      reviewRequiredItems,
      timeframeDescription
    );

  return {
    plantId,
    timestamp: now,
    timeframeDescription,
    hasMeaningfulChange,
    status,
    overallSignificance,
    overallDirection,
    summaryHeadline,
    summaryExplanation,
    farmerHeadline,
    farmerWhy,
    farmerAction,
    events,
    sensorChanges,
    healthChanges,
    anomalyChanges,
    identityChanges,
    reasoningChanges,
    reviewRequiredItems,
    sensorAvailability,
    observationCount: sorted.length,
    timeDeltaHours,
    limitations,
  };
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function createEmptySummary(
  plantId: string,
  now: number,
  status: WhatChangedStatus,
  limitations: string[],
  observationCount: number = 0
): WhatChangedSummary {
  return {
    plantId,
    timestamp: now,
    timeframeDescription: 'no comparison available',
    hasMeaningfulChange: false,
    status,
    overallSignificance: 'NONE',
    overallDirection: 'stable',
    summaryHeadline: 'Not enough historical telemetry to determine what changed.',
    summaryExplanation: 'At least two observation snapshots are required to analyze longitudinal change.',
    farmerHeadline: 'Waiting for more observation history',
    farmerWhy: 'We need at least two sensor readings over time to spot trends.',
    farmerAction: 'Continue running the sensor station to build your baseline.',
    events: [],
    sensorChanges: [],
    healthChanges: [],
    anomalyChanges: [],
    identityChanges: [],
    reasoningChanges: [],
    reviewRequiredItems: [],
    sensorAvailability: {
      ph: 'unavailable',
      tds: 'unavailable',
      waterLevel: 'unavailable',
    },
    observationCount,
    limitations,
  };
}

function getSensorState(
  val: number | undefined | null,
  isStale: boolean,
  mode: 'real' | 'simulation'
): SensorAvailabilityState {
  if (val === undefined || val === null || isNaN(val)) {
    return 'unavailable';
  }
  if (mode === 'simulation') {
    return 'simulated';
  }
  return 'available';
}

function getSignificance(
  absDelta: number,
  thresholds: { minor: number; moderate: number; significant: number; critical: number }
): ChangeSignificance {
  if (absDelta >= thresholds.critical) return 'CRITICAL';
  if (absDelta >= thresholds.significant) return 'SIGNIFICANT';
  if (absDelta >= thresholds.moderate) return 'MODERATE';
  if (absDelta >= thresholds.minor) return 'MINOR';
  return 'NONE';
}

function determineOverallSignificance(events: PlantChangeEvent[]): ChangeSignificance {
  if (events.length === 0) return 'NONE';
  if (events.some(e => e.significance === 'CRITICAL')) return 'CRITICAL';
  if (events.some(e => e.significance === 'SIGNIFICANT')) return 'SIGNIFICANT';
  if (events.some(e => e.significance === 'MODERATE')) return 'MODERATE';
  if (events.some(e => e.significance === 'MINOR')) return 'MINOR';
  return 'NONE';
}

function determineOverallDirection(events: PlantChangeEvent[]): ChangeDirection {
  if (events.length === 0) return 'stable';
  const hasDecline = events.some(e => e.direction === 'declined');
  const hasRecovery = events.some(e => e.direction === 'recovered');
  const hasImproved = events.some(e => e.direction === 'improved');
  const hasChanged = events.some(e => e.direction === 'changed');

  if (hasDecline && !hasRecovery && !hasImproved) return 'declined';
  if (hasRecovery) return 'recovered';
  if (hasImproved && !hasDecline) return 'improved';
  if (hasChanged || (hasDecline && hasImproved)) return 'changed';
  return 'stable';
}

function formatTimeframe(hours: number): string {
  if (hours < 1) return 'the last hour';
  if (hours < 24) return `the last ${Math.round(hours)} hours`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `the last ${days} days`;
}

function normalizeSpecies(species?: string): string | undefined {
  if (!species) return undefined;
  const clean = species.trim();
  return clean.length > 0 ? clean : undefined;
}

function isUnknownSpecies(species?: string): boolean {
  if (!species) return true;
  const s = species.toLowerCase();
  return s.includes('unknown') || s === 'n/a' || s === 'unidentified';
}

function synthesizeCopy(
  status: WhatChangedStatus,
  _significance: ChangeSignificance,
  _direction: ChangeDirection,
  meaningfulEvents: PlantChangeEvent[],
  reviewRequiredItems: PlantChangeEvent[],
  timeframeDescription: string
): {
  summaryHeadline: string;
  summaryExplanation: string;
  farmerHeadline: string;
  farmerWhy: string;
  farmerAction: string;
} {
  if (status === 'insufficient_history') {
    return {
      summaryHeadline: 'Not enough historical data to determine what changed.',
      summaryExplanation: 'At least two observation snapshots are required to analyze longitudinal change.',
      farmerHeadline: 'Waiting for more observation history',
      farmerWhy: 'We need at least two sensor readings over time to spot trends.',
      farmerAction: 'Continue running the system to build your plant baseline.',
    };
  }

  if (status === 'sensor_unavailable') {
    return {
      summaryHeadline: 'Sensor telemetry unavailable.',
      summaryExplanation: 'Sensors are offline or not delivering telemetry packets.',
      farmerHeadline: 'Sensor readings currently unavailable',
      farmerWhy: 'We cannot verify water or nutrient shifts without active sensor readings.',
      farmerAction: 'Check IoT controller power and probe connections.',
    };
  }

  if (status === 'stable_no_change' || meaningfulEvents.length === 0) {
    return {
      summaryHeadline: 'Conditions are stable — no significant changes detected.',
      summaryExplanation: `All sensor metrics remain within nominal baseline drift thresholds over ${timeframeDescription}.`,
      farmerHeadline: 'All quiet — your crop is steady',
      farmerWhy: `Water, nutrients, and pH have not shifted significantly over ${timeframeDescription}.`,
      farmerAction: 'No action needed. Keep current routine.',
    };
  }

  if (reviewRequiredItems.length > 0) {
    const rev = reviewRequiredItems[0];
    return {
      summaryHeadline: rev.summary,
      summaryExplanation: `${rev.whyItMatters} ${rev.suggestedCheck}`,
      farmerHeadline: rev.farmerHeadline,
      farmerWhy: rev.farmerWhy,
      farmerAction: rev.farmerAction,
    };
  }

  const combined = meaningfulEvents.find(e => e.category === 'combined');
  if (combined) {
    return {
      summaryHeadline: combined.summary,
      summaryExplanation: `${combined.whyItMatters} Action: ${combined.farmerAction}`,
      farmerHeadline: combined.farmerHeadline,
      farmerWhy: combined.farmerWhy,
      farmerAction: combined.farmerAction,
    };
  }

  const topEvent =
    meaningfulEvents.find(e => e.significance === 'CRITICAL') ||
    meaningfulEvents.find(e => e.significance === 'SIGNIFICANT') ||
    meaningfulEvents.find(e => e.significance === 'MODERATE') ||
    meaningfulEvents[0];

  return {
    summaryHeadline: topEvent.summary,
    summaryExplanation: `${topEvent.whyItMatters} Recommended check: ${topEvent.suggestedCheck}`,
    farmerHeadline: topEvent.farmerHeadline,
    farmerWhy: topEvent.farmerWhy,
    farmerAction: topEvent.farmerAction,
  };
}
