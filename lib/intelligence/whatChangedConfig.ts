/**
 * HydroSmart — "What Changed?" Intelligence Engine Configuration
 * 
 * Centralized, configurable thresholds for detecting meaningful longitudinal changes
 * across sensor telemetry, environmental health, and target adherence.
 */

export interface MetricThresholds {
  minor: number;
  moderate: number;
  significant: number;
  critical: number;
}

export interface WhatChangedConfig {
  /** Minimum number of valid observations required to compute temporal change */
  minObservationsRequired: number;

  /** Minimum time delta in milliseconds to consider a temporal window valid */
  minTimeDeltaMs: number;

  /** Thresholds for pH delta (absolute difference) */
  ph: MetricThresholds;

  /** Thresholds for TDS delta in PPM */
  tds: MetricThresholds;

  /** Thresholds for Water Level delta in percentage points */
  waterLevel: MetricThresholds;

  /** Thresholds for Overall Health Score delta (0-100 scale) */
  healthScore: MetricThresholds;
}

export const WHAT_CHANGED_CONFIG: WhatChangedConfig = {
  minObservationsRequired: 2,
  minTimeDeltaMs: 10_000, // 10 seconds min between frames to avoid duplicate noise

  ph: {
    minor: 0.15,      // Small drift, standard sensor noise or daily fluctuation
    moderate: 0.25,   // Noticeable shift, indicates solution buffering change
    significant: 0.50,// Serious drift, nutrient lockout risk begins
    critical: 0.80,   // Severe excursion, roots under immediate stress
  },

  tds: {
    minor: 40,        // Normal transpiration / small dilution fluctuation
    moderate: 75,     // Active feeding or evaporation concentration
    significant: 150, // Substantial salt accumulation or severe dilution
    critical: 300,    // High risk of salt burn or nutrient deficiency starvation
  },

  waterLevel: {
    minor: 3.0,       // Routine daily consumption
    moderate: 5.0,    // Normal uptake across checking window
    significant: 15.0,// Accelerated uptake or minor leak/drain
    critical: 25.0,   // Reservoir depletion alert / critical low
  },

  healthScore: {
    minor: 3.0,       // Minor score vibration
    moderate: 6.0,    // Noticeable composite change
    significant: 15.0,// Major physiological shift
    critical: 25.0,   // Severe health decline or major recovery
  },
};
