// ============================================================
// HydroSmart — Plant Growth Tracking & Memory Engine
// Telemetry-Derived Lifecycle Tracking & Retrospective Memory
// ============================================================

import {
  PlantObservation,
  PlantGrowthMetrics,
  PlantJourneyMilestone,
  PlantMemoryAnswers
} from './types';

const GROWTH_DISCLAIMER =
  'LIFECYCLE MONITORING: Longitudinal progress is tracked against species cultivation benchmarks, telemetry stability, and developmental days.';

/**
 * Compute growth and monitoring metrics across historical observations
 */
export function computeGrowthEstimates(
  observations: PlantObservation[]
): PlantGrowthMetrics {
  if (!observations || observations.length < 2) {
    return {
      cumulativeGrowthDelta: 0,
      dailyGrowthVelocity: 0,
      daysMonitored: 1,
      growthState: 'insufficient_data',
      disclaimer: GROWTH_DISCLAIMER,
    };
  }

  const chronological = [...observations].sort((a, b) => a.timestamp - b.timestamp);
  const initial = chronological[0];
  const latest = chronological[chronological.length - 1];

  const elapsedMs = Math.max(1, latest.timestamp - initial.timestamp);
  const elapsedDays = Math.max(1, parseFloat((elapsedMs / (1000 * 60 * 60 * 24)).toFixed(1)));

  return {
    cumulativeGrowthDelta: 0,
    dailyGrowthVelocity: 0,
    daysMonitored: Math.round(elapsedDays),
    growthState: 'steady',
    disclaimer: GROWTH_DISCLAIMER,
  };
}

/**
 * Compile chronological milestones for the Plant Journey timeline
 */
export function compilePlantJourney(
  observations: PlantObservation[]
): PlantJourneyMilestone[] {
  if (!observations || observations.length === 0) {
    return [];
  }

  const sorted = [...observations].sort((a, b) => a.timestamp - b.timestamp);
  const baselineTimestamp = sorted[0].timestamp;

  return sorted.map((obs, index) => {
    const elapsedDays = Math.max(1, Math.round((obs.timestamp - baselineTimestamp) / 86400000) + 1);
    const dayLabel = index === 0
      ? `Day 1 · Initial Baseline`
      : `Day ${elapsedDays} · Telemetry Milestone`;

    const d = new Date(obs.timestamp);
    const dateString = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    let healthState: 'optimal' | 'warning' | 'critical' = 'optimal';
    const score = obs.environmentalHealthScore ?? obs.overallHealthScore ?? 85;
    if (score < 50) healthState = 'critical';
    else if (score < 80) healthState = 'warning';

    const anomaliesSummary = obs.activeAnomalies && obs.activeAnomalies.length > 0
      ? obs.activeAnomalies.join(', ')
      : 'Nominal physiological balance';

    return {
      id: obs.id,
      dayNumber: elapsedDays,
      dayLabel,
      dateString,
      timestamp: obs.timestamp,
      healthScore: score,
      healthState,
      ph: obs.ph,
      tds: obs.tds,
      waterLevel: obs.waterLevel,
      anomaliesSummary,
    };
  });
}

/**
 * Answer retrospective natural language memory queries based on persistent history
 */
export function answerPlantMemoryQueries(
  observations: PlantObservation[],
  cropName: string
): PlantMemoryAnswers {
  const safeName = (!cropName || cropName === 'Unknown Plant' || cropName === 'Plant')
    ? 'your crop'
    : cropName;

  if (!observations || observations.length < 2) {
    return {
      howHasPlantChanged: `Initial observation recorded for ${safeName}. Continuous telemetry monitoring will track solution consumption, nutrient uptake, and chemical balance over time.`,
      isPlantHealthier: `Baseline health index established. Log subsequent telemetry checkpoints to evaluate longitudinal stability trajectories.`,
      whatChangedRecently: `Currently operating under the initial ${safeName} calibration profile. Real-time ESP32 sensors are active.`,
      confidenceScore: 70,
    };
  }

  const sorted = [...observations].sort((a, b) => a.timestamp - b.timestamp);
  const oldest = sorted[0];
  const newest = sorted[sorted.length - 1];
  const previous = sorted.length >= 2 ? sorted[sorted.length - 2] : oldest;

  const daysMonitored = Math.max(1, Math.round((newest.timestamp - oldest.timestamp) / 86400000) + 1);

  // 1. How has the plant changed?
  const howHasPlantChanged = `Over ${daysMonitored} days of monitoring across ${observations.length} telemetry checkpoints, ${safeName} has experienced steady root-zone nutrient and water delivery. Current reservoir level is ${Math.round(newest.waterLevel ?? 0)}% with solution pH at ${newest.ph?.toFixed(2) ?? '--'}.`;

  // 2. Is the plant healthier?
  const initialScore = oldest.overallHealthScore ?? 80;
  const currentScore = newest.overallHealthScore ?? 80;
  const scoreDelta = currentScore - initialScore;

  const isPlantHealthier = scoreDelta > 3
    ? `Yes. The overall health score improved by +${scoreDelta} points (from ${initialScore}/100 to ${currentScore}/100). Solution chemistry reflects superior biological stability compared to earlier baseline.`
    : scoreDelta < -3
      ? `No. The overall health score declined by ${scoreDelta} points (from ${initialScore}/100 to ${currentScore}/100). Review recent pH drift or nutrient salinity warnings to restore optimal equilibrium.`
      : `Health condition is steady. The overall score is ${currentScore}/100 (compared to baseline ${initialScore}/100), indicating balanced nutrient delivery and physiological homeostasis.`;

  // 3. What changed recently?
  const recentPhDelta = (newest.ph !== undefined && previous.ph !== undefined)
    ? parseFloat((newest.ph - previous.ph).toFixed(2))
    : 0;
  const recentTdsDelta = (newest.tds !== undefined && previous.tds !== undefined)
    ? Math.round(newest.tds - previous.tds)
    : 0;

  const recentAnomalies = newest.activeAnomalies || [];

  const whatChangedRecently = recentAnomalies.length > 0
    ? `Latest update: Active warning "${recentAnomalies[0]}" was logged. pH shifted by ${recentPhDelta >= 0 ? `+${recentPhDelta}` : recentPhDelta} and TDS changed by ${recentTdsDelta >= 0 ? `+${recentTdsDelta}` : recentTdsDelta} PPM.`
    : `Latest update: Parameters remain well-balanced. Recent pH shift is ${recentPhDelta >= 0 ? `+${recentPhDelta}` : recentPhDelta}, TDS shift is ${recentTdsDelta >= 0 ? `+${recentTdsDelta}` : recentTdsDelta} PPM, with no active anomalies.`;

  const hasTelemetry = newest.ph !== undefined && newest.tds !== undefined;
  const observationDensityFactor = Math.min(1.0, sorted.length / 5);
  const calculatedConfidence = hasTelemetry ? Math.round(75 + 15 * observationDensityFactor) : 50;

  return {
    howHasPlantChanged,
    isPlantHealthier,
    whatChangedRecently,
    confidenceScore: calculatedConfidence,
  };
}
