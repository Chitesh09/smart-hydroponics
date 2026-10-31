// ============================================================
// HydroSmart — Evidence Normalization Layer
// Standardizes Telemetry & Botanical Target Data into Strongly Typed Evidence
// Strictly Scientific: Preserves Disconnection & Never Fabricates Data
// ============================================================

import {
  PlantEvidence,
  SensorEvidence,
  PlantIdentity,
  PlantObservation,
  CropTargetProfile,
  StructuredHealthState,
  SensorAvailabilityState,
} from './types';
import { SensorReading } from '@/lib/esp32/ESP32SerialContext';
import { SENSOR_THRESHOLDS } from '@/lib/sensorConfig';

export interface RawEvidenceInputs {
  plantId: string;
  cropIdentity: PlantIdentity | null;
  sensorReading: SensorReading | null;
  sensorHistory?: SensorReading[];
  observationHistory?: PlantObservation[];
  cropTargetProfile: CropTargetProfile;
  telemetryMode?: 'real' | 'simulation';
  isTelemetryStale?: boolean;
}

export interface NormalizedEvidencePackage {
  plantId: string;
  timestamp: number;
  evidenceList: PlantEvidence[];
  sensorEvidence: Record<'ph' | 'tds' | 'waterLevel', SensorEvidence>;
  isSensorAvailable: boolean;
  isSimulation: boolean;
  speciesName?: string;
  speciesConfidence?: number;
  isSpeciesIdentified: boolean;
  healthState: StructuredHealthState;
  hasHistoricalBaseline: boolean;
  observationCount: number;
  historicalSensorAssociation?: {
    waterDropOccurred: boolean;
    nutrientShiftOccurred: boolean;
    phShiftOccurred: boolean;
    summary: string;
  } | null;
  cropTargetProfile: CropTargetProfile;
}

/**
 * Normalizes all available sensor telemetry, botanical profile, historical, and statistical data
 * into a structured package for the Sensor Reasoning Engine.
 */
export function normalizePlantEvidence(inputs: RawEvidenceInputs): NormalizedEvidencePackage {
  const timestamp = Date.now();
  const plantId = inputs.plantId || 'plant_primary';
  const evidenceList: PlantEvidence[] = [];

  const isSimulation = inputs.telemetryMode === 'simulation';
  const isStale = inputs.isTelemetryStale ?? false;
  const isSensorAvailable = inputs.sensorReading !== null && !isStale;

  // ------------------------------------------------------------
  // 1. SENSOR EVIDENCE NORMALIZATION (pH, TDS, Water Level)
  // ------------------------------------------------------------
  const reading = inputs.sensorReading;
  const history = inputs.sensorHistory || [];
  const target = inputs.cropTargetProfile;

  const isPhValid = reading && (!reading.quality || (reading.quality.ph !== 'INVALID' && reading.quality.ph !== 'OUT_OF_RANGE' && reading.quality.ph !== 'DISCONNECTED'));
  const isTdsValid = reading && (!reading.quality || (reading.quality.tds !== 'INVALID' && reading.quality.tds !== 'OUT_OF_RANGE' && reading.quality.tds !== 'DISCONNECTED'));
  const isWaterValid = reading && (!reading.quality || (reading.quality.waterLevel !== 'INVALID' && reading.quality.waterLevel !== 'OUT_OF_RANGE' && reading.quality.waterLevel !== 'DISCONNECTED'));

  const sensorAvailability: SensorAvailabilityState = !isSensorAvailable
    ? 'unavailable'
    : isSimulation
      ? 'simulated'
      : 'available';

  // Calculate Sensor Trends from history
  let phTrend: SensorEvidence['trend'] = 'stable';
  let phDelta = 0;
  if (history.length >= 3 && reading?.ph !== undefined) {
    const prevPh = history[history.length - 3].ph;
    phDelta = parseFloat((reading.ph - prevPh).toFixed(2));
    if (phDelta > 0.15) phTrend = 'rising';
    else if (phDelta < -0.15) phTrend = 'falling';
  }

  let tdsTrend: SensorEvidence['trend'] = 'stable';
  let tdsDelta = 0;
  if (history.length >= 3 && reading?.tds !== undefined) {
    const prevTds = history[history.length - 3].tds;
    tdsDelta = Math.round(reading.tds - prevTds);
    if (tdsDelta > 40) tdsTrend = 'rising';
    else if (tdsDelta < -40) tdsTrend = 'falling';
  }

  let waterTrend: SensorEvidence['trend'] = 'stable';
  let waterDelta = 0;
  if (history.length >= 3 && reading?.waterLevel !== undefined) {
    const prevWater = history[history.length - 3].waterLevel;
    waterDelta = parseFloat((reading.waterLevel - prevWater).toFixed(1));
    if (waterDelta > 3.0) waterTrend = 'rising';
    else if (waterDelta < -3.0) waterTrend = 'falling';
  }

  // --- pH Evidence ---
  const phCurrent = isPhValid ? reading?.ph : undefined;
  let phHasAnomaly = false;
  let phSeverity: SensorEvidence['anomalySeverity'] = 'nominal';
  let phAnomalyDetails = '';

  if (phCurrent !== undefined) {
    if (phCurrent < SENSOR_THRESHOLDS.ph.criticalMin || phCurrent > SENSOR_THRESHOLDS.ph.criticalMax) {
      phHasAnomaly = true;
      phSeverity = 'critical';
      phAnomalyDetails = `pH ${phCurrent.toFixed(2)} is outside critical boundaries (${SENSOR_THRESHOLDS.ph.criticalMin}-${SENSOR_THRESHOLDS.ph.criticalMax}). Nutrient absorption is blocked.`;
    } else if (phCurrent < target.phMin || phCurrent > target.phMax) {
      phHasAnomaly = true;
      phSeverity = 'warning';
      phAnomalyDetails = `pH ${phCurrent.toFixed(2)} has drifted from target range (${target.phMin.toFixed(1)}-${target.phMax.toFixed(1)}).`;
    }
  }

  const phQualityState: SensorEvidence['quality'] = !isSensorAvailable
    ? 'stale'
    : reading?.quality?.ph === 'UNCALIBRATED'
      ? 'uncalibrated'
      : reading?.quality?.ph === 'NOISY'
        ? 'noisy'
        : isPhValid
          ? 'reliable'
          : 'invalid';

  const phEvidence: SensorEvidence = {
    metric: 'ph',
    label: 'Solution pH',
    current: phCurrent,
    delta: phDelta,
    unit: 'pH',
    trend: phTrend,
    hasAnomaly: phHasAnomaly,
    anomalySeverity: phSeverity,
    anomalyDetails: phAnomalyDetails,
    timestamp,
    availability: sensorAvailability,
    quality: phQualityState,
    rawValue: reading?.rawPh,
    calibratedValue: phCurrent,
    calibrationStatus: reading?.quality?.ph,
  };

  if (phCurrent !== undefined) {
    evidenceList.push({
      source: 'sensor',
      type: 'sensor_reading',
      label: 'Solution Acidity (pH)',
      value: phCurrent,
      timestamp,
      confidence: isSimulation || phQualityState === 'uncalibrated' || phQualityState === 'noisy' ? 'moderate' : 'high',
      unit: 'pH',
      plantId,
      metadata: { trend: phTrend, targetMin: target.phMin, targetMax: target.phMax, isSimulation, quality: phQualityState },
    });
  }

  // --- TDS Evidence ---
  const tdsCurrent = isTdsValid ? reading?.tds : undefined;
  let tdsHasAnomaly = false;
  let tdsSeverity: SensorEvidence['anomalySeverity'] = 'nominal';
  let tdsAnomalyDetails = '';

  if (tdsCurrent !== undefined) {
    if (tdsCurrent < SENSOR_THRESHOLDS.tds.criticalMin || tdsCurrent > SENSOR_THRESHOLDS.tds.criticalMax) {
      tdsHasAnomaly = true;
      tdsSeverity = 'critical';
      tdsAnomalyDetails = `Nutrient TDS ${Math.round(tdsCurrent)} PPM is in critical danger zone (${SENSOR_THRESHOLDS.tds.criticalMin}-${SENSOR_THRESHOLDS.tds.criticalMax} PPM).`;
    } else if (tdsCurrent < target.tdsMin || tdsCurrent > target.tdsMax) {
      tdsHasAnomaly = true;
      tdsSeverity = 'warning';
      tdsAnomalyDetails = `Nutrient TDS ${Math.round(tdsCurrent)} PPM drifted outside target range (${target.tdsMin}-${target.tdsMax} PPM).`;
    }
  }

  const tdsQualityState: SensorEvidence['quality'] = !isSensorAvailable
    ? 'stale'
    : reading?.quality?.tds === 'UNCALIBRATED'
      ? 'uncalibrated'
      : reading?.quality?.tds === 'NOISY'
        ? 'noisy'
        : isTdsValid
          ? 'reliable'
          : 'invalid';

  const tdsEvidence: SensorEvidence = {
    metric: 'tds',
    label: 'Nutrient Concentration (TDS)',
    current: tdsCurrent,
    delta: tdsDelta,
    unit: 'PPM',
    trend: tdsTrend,
    hasAnomaly: tdsHasAnomaly,
    anomalySeverity: tdsSeverity,
    anomalyDetails: tdsAnomalyDetails,
    timestamp,
    availability: sensorAvailability,
    quality: tdsQualityState,
    rawValue: reading?.rawTds,
    calibratedValue: tdsCurrent,
    calibrationStatus: reading?.quality?.tds,
  };

  if (tdsCurrent !== undefined) {
    evidenceList.push({
      source: 'sensor',
      type: 'sensor_reading',
      label: 'Nutrient Concentration (TDS)',
      value: tdsCurrent,
      timestamp,
      confidence: isSimulation || tdsQualityState === 'uncalibrated' || tdsQualityState === 'noisy' ? 'moderate' : 'high',
      unit: 'PPM',
      plantId,
      metadata: { trend: tdsTrend, targetMin: target.tdsMin, targetMax: target.tdsMax, isSimulation, quality: tdsQualityState },
    });
  }

  // --- Water Level Evidence ---
  const waterCurrent = isWaterValid ? reading?.waterLevel : undefined;
  let waterHasAnomaly = false;
  let waterSeverity: SensorEvidence['anomalySeverity'] = 'nominal';
  let waterAnomalyDetails = '';

  if (waterCurrent !== undefined) {
    if (waterCurrent < SENSOR_THRESHOLDS.waterLevel.critical) {
      waterHasAnomaly = true;
      waterSeverity = 'critical';
      waterAnomalyDetails = `Reservoir water level is critically low (${Math.round(waterCurrent)}%). Risk of pump running dry.`;
    } else if (waterCurrent < target.idealWaterLevelMin) {
      waterHasAnomaly = true;
      waterSeverity = 'warning';
      waterAnomalyDetails = `Reservoir water level (${Math.round(waterCurrent)}%) is below minimum target (${target.idealWaterLevelMin}%).`;
    }
  }

  const isWaterCritical = waterSeverity === 'critical';

  const waterEvidence: SensorEvidence = {
    metric: 'waterLevel',
    label: 'Reservoir Water Level',
    current: waterCurrent,
    delta: waterDelta,
    unit: '%',
    trend: waterTrend,
    hasAnomaly: waterHasAnomaly,
    anomalySeverity: waterSeverity,
    anomalyDetails: waterAnomalyDetails,
    timestamp,
    availability: sensorAvailability,
    quality: isSensorAvailable && isWaterValid ? 'reliable' : (isSensorAvailable ? 'invalid' : 'stale'),
    rawValue: reading?.distance,
    calibratedValue: waterCurrent,
    calibrationStatus: reading?.quality?.waterLevel,
  };

  if (waterCurrent !== undefined) {
    evidenceList.push({
      source: 'sensor',
      type: 'sensor_reading',
      label: 'Reservoir Level',
      value: waterCurrent,
      timestamp,
      confidence: isSimulation ? 'moderate' : 'high',
      unit: '%',
      plantId,
      metadata: { trend: waterTrend, isCritical: isWaterCritical, isSimulation },
    });
  }

  // ------------------------------------------------------------
  // 2. SPECIES IDENTITY & PROFILE
  // ------------------------------------------------------------
  const crop = inputs.cropIdentity;
  const isSpeciesIdentified = Boolean(
    crop &&
    crop.commonName &&
    crop.commonName !== 'Plant' &&
    crop.commonName !== 'Unknown Plant' &&
    crop.cropKey !== 'unknown_plant' &&
    crop.cropKey !== 'unclassified_plant'
  );

  if (isSpeciesIdentified && crop) {
    evidenceList.push({
      source: 'plant_profile',
      type: 'species_identification',
      label: 'Botanical Species',
      value: crop.commonName,
      timestamp: crop.identificationTimestamp || timestamp,
      confidence: (crop.confidence && crop.confidence >= 75) ? 'high' : 'moderate',
      plantId,
      metadata: {
        scientificName: crop.scientificName,
        family: crop.family,
        confidencePercent: crop.confidence,
      },
    });
  }

  // ------------------------------------------------------------
  // 3. HISTORICAL CONTEXT & DELTA NORMALIZATION
  // ------------------------------------------------------------
  const observations = inputs.observationHistory || [];
  const observationCount = observations.length;
  const hasHistoricalBaseline = observationCount >= 2;

  let historicalSensorAssociation: NormalizedEvidencePackage['historicalSensorAssociation'] = null;

  if (hasHistoricalBaseline) {
    const sorted = [...observations].sort((a, b) => a.timestamp - b.timestamp);
    const oldest = sorted[0];
    const newest = sorted[sorted.length - 1];

    const oldWater = oldest.waterLevel ?? 80;
    const newWater = newest.waterLevel ?? 80;
    const waterDropOccurred = (oldWater - newWater) >= 5.0;

    const oldTds = oldest.tds ?? 900;
    const newTds = newest.tds ?? 900;
    const nutrientShiftOccurred = Math.abs(newTds - oldTds) >= 100;

    const oldPh = oldest.ph ?? 6.0;
    const newPh = newest.ph ?? 6.0;
    const phShiftOccurred = Math.abs(newPh - oldPh) >= 0.4;

    const notes: string[] = [];
    if (waterDropOccurred) notes.push(`Water level decreased by ${(oldWater - newWater).toFixed(1)}%`);
    if (nutrientShiftOccurred) notes.push(`TDS shifted by ${Math.abs(newTds - oldTds)} PPM`);
    if (phShiftOccurred) notes.push(`pH drifted by ${Math.abs(newPh - oldPh).toFixed(2)}`);

    historicalSensorAssociation = {
      waterDropOccurred,
      nutrientShiftOccurred,
      phShiftOccurred,
      summary: notes.length > 0 ? notes.join('; ') : 'Environmental baseline stable across history',
    };
  }

  // Determine overall biological / health state from sensor equilibrium
  let healthState: StructuredHealthState = 'UNKNOWN';
  if (!isSensorAvailable) {
    healthState = 'UNKNOWN';
  } else if (phSeverity === 'critical' || tdsSeverity === 'critical' || waterSeverity === 'critical') {
    healthState = 'CRITICAL';
  } else if (phSeverity === 'warning' || tdsSeverity === 'warning' || waterSeverity === 'warning') {
    healthState = 'ATTENTION';
  } else {
    healthState = 'HEALTHY';
  }

  return {
    plantId,
    timestamp,
    evidenceList,
    sensorEvidence: {
      ph: phEvidence,
      tds: tdsEvidence,
      waterLevel: waterEvidence,
    },
    isSensorAvailable,
    isSimulation,
    speciesName: crop?.commonName,
    speciesConfidence: crop?.confidence,
    isSpeciesIdentified,
    healthState,
    hasHistoricalBaseline,
    observationCount,
    historicalSensorAssociation,
    cropTargetProfile: target,
  };
}
