'use client';

// ============================================================
// HydroSmart — Plant Intelligence Context & State Provider
// Sensor-based closed-loop telemetry intelligence provider
// ============================================================

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import { useESP32Serial } from '@/lib/esp32/ESP32SerialContext';
import {
  PlantObservation,
  PlantIdentity,
  PlantProfile,
  EnvironmentalAssessment,
  PlantHealthReport,
  AnomalyReport,
  RecommendationItem,
  DemoScenario,
  MultimodalHealthAssessment,
  ESP32HealthInput,
  HistoricalHealthInput,
  PlantGrowthMetrics,
  PlantJourneyMilestone,
  PlantMemoryAnswers,
  PredictiveAnalyticsResult,
  StatisticalAnomalyResult,
  StructuredPlantContext,
  AIPlantMessage,
  PlantReasoningEvent,
  WhatChangedSummary,
  PlantMilestone,
  CorrelationAnalysisSummary,
  EnvironmentPlantAssociation,
  PlantAlert,
  PlantAlertSummary,
} from './types';
import { evaluateWhatChanged } from './whatChangedEngine';
import { deriveDigitalPlantProfile, compilePlantLifecycleMilestones } from './plantDigitalProfile';
import { evaluateEnvironmentPlantCorrelation } from './environmentPlantCorrelation';
import { evaluatePlantAlerts } from './alertEngine';
import {
  getStoredAlerts,
  saveStoredAlerts,
  dismissStoredAlert,
  acknowledgeStoredAlert,
} from './alertStore';
import { CloudSyncStatus } from '@/lib/firebase/types';

import {
  DEFAULT_CROP_PROFILE,
  evaluateEnvironmentalHealth,
  generateHealthReport
} from './healthScore';
import { detectEnvironmentalAnomalies } from './anomalyDetection';
import { multimodalHealthEngine } from './multimodalEngine';
import { runMultimodalPlantReasoning } from './multimodalReasoningEngine';
import {
  computeGrowthEstimates,
  compilePlantJourney,
  answerPlantMemoryQueries
} from './plantMemory';
import { runPredictiveAnalytics } from './predictiveAnalytics';
import { buildStructuredPlantContext } from './aiPlantContext';
import { askAIPlant } from './aiPlantEngine';
import {
  DEFAULT_PRIMARY_PLANT_ID,
  getStoredPlantProfile,
  saveStoredPlantProfile,
  getStoredObservations,
  saveObservation,
  clearStoredObservations,
  fetchObservationsFromCloud,
  persistObservationToCloud,
  clearMemoryObservationCache,
} from './observationStore';
import { ensureDefaultHierarchy } from '@/lib/firebase/firestore';
import {
  saveReasoningEvent,
  getReasoningHistory,
  saveTelemetrySnapshot,
  getAlerts as getDbAlerts,
} from '@/lib/backend/databaseService';
import { executeSafeLocalStorageMigration } from '@/lib/backend/migrationService';
import { DbTelemetrySnapshot } from '@/lib/backend/types';
import { DEMO_SCENARIOS } from './demoScenarios';
import { deriveFarmerSemanticState, FarmerSemanticState } from './farmerSemanticLayer';
import {
  AssistantMode,
  ASSISTANT_MODE_STORAGE_KEY,
  SupportedLanguageCode,
  ASSISTANT_LANGUAGE_STORAGE_KEY
} from '@/lib/assistant/assistantConfig';

interface PlantIntelligenceContextType {
  cropIdentity: PlantIdentity;
  setCropIdentity: React.Dispatch<React.SetStateAction<PlantIdentity>>;
  plantProfile: PlantProfile;
  setPlantProfile: React.Dispatch<React.SetStateAction<PlantProfile>>;
  observations: PlantObservation[];
  latestObservation: PlantObservation | null;
  farmerSemanticState: FarmerSemanticState;
  language: SupportedLanguageCode;
  setLanguage: (lang: SupportedLanguageCode) => void;
  userMode: AssistantMode;
  setUserMode: (mode: AssistantMode) => void;
  environmentalAssessment: EnvironmentalAssessment;
  healthReport: PlantHealthReport;
  multimodalAssessment: MultimodalHealthAssessment;
  growthMetrics: PlantGrowthMetrics;
  plantJourney: PlantJourneyMilestone[];
  memoryAnswers: PlantMemoryAnswers;
  predictiveAnalytics: PredictiveAnalyticsResult;
  statisticalAnomalies: StatisticalAnomalyResult[];
  structuredPlantContext: StructuredPlantContext;
  aiMessages: AIPlantMessage[];
  isAILoading: boolean;
  askPlant: (query: string) => Promise<void>;
  clearChat: () => void;
  activeAnomalies: AnomalyReport[];
  activeRecommendations: RecommendationItem[];
  activeScenario: DemoScenario;
  setActiveScenario: (scenario: DemoScenario) => void;
  captureAndObserve: () => PlantObservation | null;
  clearHistory: () => void;
  syncStatus: CloudSyncStatus;
  farmId: string;
  stationId: string;
  plantId: string;
  latestReasoningEvent: PlantReasoningEvent | null;
  reasoningHistory: PlantReasoningEvent[];
  whatChangedSummary: WhatChangedSummary;
  digitalProfile: PlantProfile;
  lifecycleMilestones: PlantMilestone[];
  correlationSummary: CorrelationAnalysisSummary;
  correlations: EnvironmentPlantAssociation[];
  alertSummary: PlantAlertSummary;
  activeAlerts: PlantAlert[];
  dismissAlert: (alertId: string) => void;
  acknowledgeAlert: (alertId: string) => void;
}

const PlantIntelligenceContext = createContext<PlantIntelligenceContextType | undefined>(undefined);

export function PlantIntelligenceProvider({ children }: { children: React.ReactNode }) {
  const { currentUser } = useAuth();
  const { mode, isStale, latestReading, history: sensorHistory } = useESP32Serial();

  // Persistent Plant Profile State
  const [plantProfile, setPlantProfileState] = useState<PlantProfile>(() => getStoredPlantProfile());

  const setPlantProfile = useCallback((updater: React.SetStateAction<PlantProfile>) => {
    setPlantProfileState(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveStoredPlantProfile(next);
      return next;
    });
  }, []);

  const [farmId, setFarmId] = useState<string>('farm_main');
  const [stationId, setStationId] = useState<string>('station_esp32_1');
  const [plantId, setPlantIdState] = useState<string>(() => plantProfile.plantId || DEFAULT_PRIMARY_PLANT_ID);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('offline');

  // Crop Identity State (kept in sync with persistent plantProfile)
  const [cropIdentity, setCropIdentityState] = useState<PlantIdentity>(() => {
    const prof = getStoredPlantProfile();
    const isIdentified = Boolean(prof.commonName || prof.species);
    return {
      plantId: prof.plantId,
      cropKey: isIdentified ? (prof.commonName || prof.species)!.toLowerCase().replace(/\s+/g, '_') : 'butterhead_lettuce',
      commonName: isIdentified ? (prof.commonName || prof.species)! : 'Butterhead Lettuce',
      scientificName: prof.scientificName || 'Lactuca sativa',
      family: prof.family || 'Asteraceae',
      confidence: prof.speciesConfidence ?? 95,
      plantedTimestamp: prof.createdAt,
      growthStage: prof.growthStage || 'vegetative',
      targetProfile: prof.targetProfile || DEFAULT_CROP_PROFILE,
    };
  });

  const setCropIdentity = useCallback((updater: React.SetStateAction<PlantIdentity>) => {
    setCropIdentityState(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      const isIdentified = Boolean(next.commonName && next.commonName !== 'Plant');
      setPlantProfile(p => ({
        ...p,
        commonName: isIdentified ? next.commonName : 'Butterhead Lettuce',
        species: isIdentified ? next.commonName : 'Butterhead Lettuce',
        scientificName: next.scientificName,
        family: next.family,
        speciesConfidence: next.confidence,
        targetProfile: next.targetProfile,
        growthStage: next.growthStage,
      }));
      return next;
    });
  }, [setPlantProfile]);

  // User Experience Mode State ('farmer' by default)
  const [userMode, setUserModeState] = useState<AssistantMode>('farmer');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedMode = localStorage.getItem(ASSISTANT_MODE_STORAGE_KEY) as AssistantMode;
      if (savedMode === 'technical' || savedMode === 'farmer') {
        setUserModeState(savedMode);
      }
    }
  }, []);

  const setUserMode = useCallback((newMode: AssistantMode) => {
    setUserModeState(newMode);
    if (typeof window !== 'undefined') {
      localStorage.setItem(ASSISTANT_MODE_STORAGE_KEY, newMode);
    }
  }, []);

  // Supported Language State ('en' by default, persisted across sessions)
  const [language, setLanguageState] = useState<SupportedLanguageCode>('en');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedLang = localStorage.getItem(ASSISTANT_LANGUAGE_STORAGE_KEY) as SupportedLanguageCode;
      if (savedLang === 'en' || savedLang === 'kn') {
        setLanguageState(savedLang);
      }
    }
  }, []);

  const setLanguage = useCallback((newLang: SupportedLanguageCode) => {
    setLanguageState(newLang);
    if (typeof window !== 'undefined') {
      localStorage.setItem(ASSISTANT_LANGUAGE_STORAGE_KEY, newLang);
    }
  }, []);

  // Observation History (loaded from Firestore or local fallback)
  const [observations, setObservations] = useState<PlantObservation[]>(() => getStoredObservations());
  const [activeScenario, setActiveScenarioState] = useState<DemoScenario>('healthy');

  // Confidence-Aware Plant Alerts State (persisted via localStorage alertStore)
  const [storedAlerts, setStoredAlerts] = useState<PlantAlert[]>(() => getStoredAlerts(plantProfile.plantId));

  useEffect(() => {
    if (plantProfile.plantId) {
      setStoredAlerts(getStoredAlerts(plantProfile.plantId));
    }
  }, [plantProfile.plantId]);

  const dismissAlert = useCallback((alertId: string) => {
    const updated = dismissStoredAlert(plantProfile.plantId, alertId);
    setStoredAlerts(updated);
  }, [plantProfile.plantId]);

  const acknowledgeAlert = useCallback((alertId: string) => {
    const updated = acknowledgeStoredAlert(plantProfile.plantId, alertId);
    setStoredAlerts(updated);
  }, [plantProfile.plantId]);

  // AI Plant Conversation Thread
  const [aiMessages, setAiMessages] = useState<AIPlantMessage[]>(() => [
    {
      id: 'msg_welcome',
      sender: 'plant',
      text: 'Hello grower! I am your monitored hydroponic plant assistant. Ask me how I am feeling, about my nutrient solution, water level, or future trend forecasts!',
      timestamp: Date.now(),
      epistemicBadges: ['measured_fact'],
    },
  ]);
  const [isAILoading, setIsAILoading] = useState<boolean>(false);

  // Reasoning History State
  const [reasoningHistory, setReasoningHistory] = useState<PlantReasoningEvent[]>([]);

  // Synchronize Cloud Firestore Observations & Execute Safe One-Time Migration
  useEffect(() => {
    let isCancelled = false;

    async function syncCloudData() {
      if (!currentUser?.uid) {
        setSyncStatus('offline');
        setObservations([]);
        setReasoningHistory([]);
        setStoredAlerts([]);
        clearMemoryObservationCache();
        executeSafeLocalStorageMigration(null, farmId, stationId, plantProfile.plantId).catch(() => {});
        getReasoningHistory(null, farmId, stationId, plantProfile.plantId).then(history => {
          if (!isCancelled && history && history.length > 0) {
            setReasoningHistory(history);
          }
        }).catch(() => {});
        return;
      }

      setSyncStatus('syncing');
      try {
        const hierarchy = await ensureDefaultHierarchy(currentUser.uid, cropIdentity.commonName);
        if (isCancelled) return;

        setFarmId(hierarchy.farmId);
        setStationId(hierarchy.stationId);
        setPlantIdState(hierarchy.plantId);
        setPlantProfile(prev => ({ ...prev, plantId: hierarchy.plantId }));

        await executeSafeLocalStorageMigration(
          currentUser.uid,
          hierarchy.farmId,
          hierarchy.stationId,
          hierarchy.plantId
        );

        const cloudObservations = await fetchObservationsFromCloud(
          currentUser.uid,
          hierarchy.farmId,
          hierarchy.stationId,
          hierarchy.plantId
        );

        const persistedReasoning = await getReasoningHistory(
          currentUser.uid,
          hierarchy.farmId,
          hierarchy.stationId,
          hierarchy.plantId
        );

        const persistedAlerts = await getDbAlerts(
          currentUser.uid,
          hierarchy.farmId,
          hierarchy.stationId,
          hierarchy.plantId
        );

        if (!isCancelled) {
          setObservations(cloudObservations);
          if (persistedReasoning && persistedReasoning.length > 0) {
            setReasoningHistory(persistedReasoning);
          }
          if (persistedAlerts && persistedAlerts.length > 0) {
            setStoredAlerts(persistedAlerts);
          }
          setSyncStatus('synced');
        }
      } catch (err) {
        console.warn('[PlantIntelligence] Firestore synchronization notice (using memory cache):', err);
        if (!isCancelled) {
          setSyncStatus('offline');
        }
      }
    }

    syncCloudData();

    return () => {
      isCancelled = true;
    };
  }, [currentUser?.uid, cropIdentity.commonName, farmId, stationId, plantProfile.plantId, setPlantProfile]);

  // Active reading values
  const currentPh = latestReading?.ph;
  const currentTds = latestReading?.tds;
  const currentWaterLevel = latestReading?.waterLevel;
  const currentDistance = latestReading?.distance;

  // 1. Reactive Rule-Based Environmental Assessment
  const environmentalAssessment = useMemo(() => {
    return evaluateEnvironmentalHealth(
      currentPh,
      currentTds,
      currentWaterLevel,
      cropIdentity.targetProfile
    );
  }, [currentPh, currentTds, currentWaterLevel, cropIdentity.targetProfile]);

  // 2. Real-Time Environmental Anomalies Detection
  const activeAnomalies = useMemo(() => {
    return detectEnvironmentalAnomalies(
      currentPh,
      currentTds,
      currentWaterLevel,
      currentDistance,
      cropIdentity.targetProfile
    );
  }, [currentPh, currentTds, currentWaterLevel, currentDistance, cropIdentity.targetProfile]);

  // 3. Predictive Analytics & Statistical Anomaly Engine
  const predictiveAnalytics = useMemo(() => {
    return runPredictiveAnalytics(
      currentPh,
      currentTds,
      currentWaterLevel,
      observations,
      cropIdentity.targetProfile
    );
  }, [currentPh, currentTds, currentWaterLevel, observations, cropIdentity.targetProfile]);

  const statisticalAnomalies = predictiveAnalytics.anomalies;
  const activeRecommendations = predictiveAnalytics.recommendations;

  // 4. Overall Health Assessment
  const healthReport = useMemo(() => {
    return generateHealthReport(environmentalAssessment);
  }, [environmentalAssessment]);

  // 5. Multimodal Health Engine (Sensor & History Grounded)
  const multimodalAssessment = useMemo(() => {
    const esp32Input: ESP32HealthInput = {
      ph: currentPh,
      tds: currentTds,
      waterLevel: currentWaterLevel,
      distance: currentDistance,
      isStale,
      mode,
    };

    const historicalInput: HistoricalHealthInput = {
      previousObservations: observations,
    };

    return multimodalHealthEngine(
      esp32Input,
      historicalInput,
      cropIdentity.targetProfile
    );
  }, [
    currentPh,
    currentTds,
    currentWaterLevel,
    currentDistance,
    isStale,
    mode,
    observations,
    cropIdentity.targetProfile
  ]);

  // 5B. Closed-Loop Plant Reasoning Engine
  const latestReasoningEvent = useMemo(() => {
    return runMultimodalPlantReasoning({
      plantId: plantProfile.plantId,
      cropIdentity,
      sensorReading: latestReading,
      sensorHistory,
      observationHistory: observations,
      cropTargetProfile: cropIdentity.targetProfile,
      telemetryMode: mode,
      isTelemetryStale: isStale,
    });
  }, [
    plantProfile.plantId,
    cropIdentity,
    latestReading,
    sensorHistory,
    observations,
    mode,
    isStale,
  ]);

  useEffect(() => {
    if (!latestReasoningEvent) return;
    setReasoningHistory(prev => {
      if (prev.length > 0 && prev[prev.length - 1].scenarioCode === latestReasoningEvent.scenarioCode) {
        return prev;
      }
      saveReasoningEvent(
        currentUser?.uid,
        farmId,
        stationId,
        plantProfile.plantId,
        latestReasoningEvent
      ).catch(() => {});
      return [...prev.slice(-19), latestReasoningEvent];
    });
  }, [latestReasoningEvent, currentUser?.uid, farmId, stationId, plantProfile.plantId]);

  // Periodic and on-change aggregated telemetry snapshot persistence
  const lastSavedTelemetryRef = useRef<{ ph?: number; tds?: number; waterLevel?: number; time: number }>({ time: 0 });

  useEffect(() => {
    if (!latestReading || isStale) return;
    const now = Date.now();
    const last = lastSavedTelemetryRef.current;
    const timeDiff = now - last.time;

    const isSignificantShift =
      last.ph !== undefined &&
      (Math.abs(latestReading.ph - last.ph) > 0.3 ||
       Math.abs(latestReading.tds - (last.tds || 0)) > 60 ||
       Math.abs(latestReading.waterLevel - (last.waterLevel || 0)) > 5);

    if (timeDiff >= 30000 || (timeDiff >= 5000 && isSignificantShift) || last.time === 0) {
      lastSavedTelemetryRef.current = {
        ph: latestReading.ph,
        tds: latestReading.tds,
        waterLevel: latestReading.waterLevel,
        time: now,
      };

      const snapshot: DbTelemetrySnapshot = {
        id: `snap_${now}_${Math.random().toString(36).substring(2, 6)}`,
        plantId: plantProfile.plantId,
        timestamp: now,
        ph: latestReading.ph,
        tds: latestReading.tds,
        waterLevel: latestReading.waterLevel,
        distance: latestReading.distance,
        rawPh: latestReading.rawPh ?? latestReading.metrics?.ph?.raw,
        rawTds: latestReading.rawTds ?? latestReading.metrics?.tds?.raw,
        rawDistance: latestReading.rawDistance ?? latestReading.metrics?.distance?.raw,
        phStatus: latestReading.quality?.ph ?? latestReading.metrics?.ph?.quality,
        tdsStatus: latestReading.quality?.tds ?? latestReading.metrics?.tds?.quality,
        waterLevelStatus: latestReading.quality?.waterLevel ?? latestReading.metrics?.waterLevel?.quality,
        source: mode === 'real' ? 'esp32_serial' : 'simulation',
        isSimulated: mode !== 'real',
      };

      saveTelemetrySnapshot(
        currentUser?.uid,
        farmId,
        stationId,
        plantProfile.plantId,
        snapshot
      ).catch(e => console.warn('[PlantIntelligence] Telemetry snapshot error:', e));
    }
  }, [latestReading, isStale, mode, currentUser?.uid, farmId, stationId, plantProfile.plantId]);

  // 6. Plant Growth & Memory Calculations
  const growthMetrics = useMemo(() => {
    return computeGrowthEstimates(observations);
  }, [observations]);

  const plantJourney = useMemo(() => {
    return compilePlantJourney(observations);
  }, [observations]);

  const memoryAnswers = useMemo(() => {
    return answerPlantMemoryQueries(observations, cropIdentity.commonName);
  }, [observations, cropIdentity.commonName]);

  // 7. Structured Plant Context Object
  const structuredPlantContext = useMemo(() => {
    return buildStructuredPlantContext(
      cropIdentity,
      currentPh,
      currentTds,
      currentWaterLevel,
      currentDistance,
      mode,
      isStale,
      environmentalAssessment,
      multimodalAssessment,
      growthMetrics,
      predictiveAnalytics,
      observations
    );
  }, [
    cropIdentity,
    currentPh,
    currentTds,
    currentWaterLevel,
    currentDistance,
    mode,
    isStale,
    environmentalAssessment,
    multimodalAssessment,
    growthMetrics,
    predictiveAnalytics,
    observations
  ]);

  // Handle Asking the AI Plant Companion
  const askPlant = useCallback(async (queryText: string) => {
    if (!queryText.trim()) return;

    const userMsg: AIPlantMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text: queryText.trim(),
      timestamp: Date.now(),
    };

    setAiMessages(prev => [...prev, userMsg]);
    setIsAILoading(true);

    try {
      const response = await askAIPlant(queryText, structuredPlantContext);
      const plantMsg: AIPlantMessage = {
        id: `plant_${Date.now()}`,
        sender: 'plant',
        text: response.message,
        timestamp: Date.now(),
        epistemicBadges: response.epistemicBadges,
      };
      setAiMessages(prev => [...prev, plantMsg]);
    } catch (err) {
      console.error('[AIPlant] Error processing query:', err);
      const errorMsg: AIPlantMessage = {
        id: `plant_err_${Date.now()}`,
        sender: 'plant',
        text: "I encountered an error processing that question against my plant telemetry context.",
        timestamp: Date.now(),
      };
      setAiMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsAILoading(false);
    }
  }, [structuredPlantContext]);

  const clearChat = useCallback(() => {
    setAiMessages([
      {
        id: `msg_welcome_${Date.now()}`,
        sender: 'plant',
        text: `Chat reset. I am your monitored ${cropIdentity.commonName}. How can I assist you with my telemetry or growth today?`,
        timestamp: Date.now(),
        epistemicBadges: ['measured_fact'],
      },
    ]);
  }, [cropIdentity.commonName]);

  // Capture Current Sensor Telemetry Snapshot to Save an Observation
  const captureAndObserve = useCallback((): PlantObservation | null => {
    const now = Date.now();
    const source: 'esp32' | 'simulation' = mode === 'real' ? 'esp32' : 'simulation';

    const newObservation: PlantObservation = {
      id: `obs_${now}_${Math.random().toString(36).substring(2, 7)}`,
      plantId: plantProfile.plantId,
      timestamp: now,
      ph: currentPh,
      tds: currentTds,
      waterLevel: currentWaterLevel,
      distance: currentDistance,
      telemetryMode: mode,
      isTelemetryStale: isStale,
      plantSpecies: cropIdentity.commonName,
      speciesConfidence: cropIdentity.confidence,
      environmentalHealthScore: environmentalAssessment.compositeEnvironmentalScore,
      overallHealthScore: multimodalAssessment.overallScore,
      healthStatus: multimodalAssessment.overallHealthState === 'critical' ? 'CRITICAL' : multimodalAssessment.overallHealthState === 'warning' ? 'ATTENTION' : 'STABLE',
      anomalyDetected: activeAnomalies.length > 0 || statisticalAnomalies.some(a => a.isAnomaly),
      activeAnomalies: activeAnomalies.map(a => a.title),
      recommendations: activeRecommendations.map(r => r.title),
      reasoningEvent: latestReasoningEvent || undefined,
    };

    setPlantProfile(prev => ({
      ...prev,
      observationCount: prev.observationCount + 1,
      lastObservedAt: now,
      currentHealthStatus: newObservation.healthStatus || 'STABLE',
    }));

    if (currentUser?.uid) {
      persistObservationToCloud(
        currentUser.uid,
        farmId,
        stationId,
        plantProfile.plantId,
        newObservation,
        source
      ).then(updated => {
        setObservations(updated);
      }).catch(_err => {
        const fallbackList = saveObservation(newObservation);
        setObservations(fallbackList);
      });
    } else {
      const fallbackList = saveObservation(newObservation);
      setObservations(fallbackList);
    }

    return newObservation;
  }, [
    currentPh,
    currentTds,
    currentWaterLevel,
    currentDistance,
    mode,
    isStale,
    cropIdentity.commonName,
    cropIdentity.confidence,
    environmentalAssessment.compositeEnvironmentalScore,
    multimodalAssessment,
    activeAnomalies,
    statisticalAnomalies,
    activeRecommendations,
    latestReasoningEvent,
    currentUser?.uid,
    farmId,
    stationId,
    plantProfile.plantId,
    setPlantProfile
  ]);

  const clearHistory = useCallback(() => {
    clearStoredObservations();
    setObservations([]);
  }, []);

  const setActiveScenario = useCallback((scenario: DemoScenario) => {
    setActiveScenarioState(scenario);
    const target = DEMO_SCENARIOS[scenario];
    if (target && mode === 'simulation') {
      console.log(`[PlantIntelligence] Selected demo scenario: ${target.name}`);
    }
  }, [mode]);

  // 8. Farmer-Friendly Semantic Interpretation Layer
  const farmerSemanticState = useMemo(() => {
    return deriveFarmerSemanticState({
      isTelemetryAvailable: latestReading !== null && !isStale,
      latestReading,
      environmentalAssessment,
      multimodalAssessment,
      activeAnomalies,
      language,
    });
  }, [
    latestReading,
    isStale,
    environmentalAssessment,
    multimodalAssessment,
    activeAnomalies,
    language
  ]);

  const latestObservation = observations.length > 0 ? observations[0] : null;

  // 9. Longitudinal "What Changed?" Intelligence Engine
  const whatChangedSummary = useMemo(() => {
    return evaluateWhatChanged(latestObservation, observations, plantProfile);
  }, [latestObservation, observations, plantProfile]);

  // 10. Plant Digital Profile & Lifecycle Intelligence Engine (Phase 8)
  const digitalProfile = useMemo(() => {
    return deriveDigitalPlantProfile({
      storedProfile: plantProfile,
      observations,
      latestReading,
      latestReasoningEvent,
      whatChangedSummary,
      isTelemetryStale: isStale,
      telemetryMode: mode,
    });
  }, [
    plantProfile,
    observations,
    latestReading,
    latestReasoningEvent,
    whatChangedSummary,
    isStale,
    mode,
  ]);

  // 11. Environment ↔ Plant Correlation Intelligence Engine (Phase 9)
  const correlationSummary = useMemo(() => {
    return evaluateEnvironmentPlantCorrelation({
      plantId: plantProfile.plantId,
      observations,
      sensorHistory,
      latestReading,
      plantProfile,
      whatChangedSummary,
    });
  }, [plantProfile, observations, sensorHistory, latestReading, whatChangedSummary]);

  // 12. Confidence-Aware Plant Alert Engine (Phase 10)
  const alertSummary = useMemo(() => {
    const summary = evaluatePlantAlerts({
      plantId: plantProfile.plantId,
      observations,
      latestObservation: observations.length > 0 ? observations[0] : null,
      latestReading,
      sensorHistory,
      isTelemetryStale: isStale,
      telemetryMode: mode,
      plantProfile,
      cropProfile: cropIdentity.targetProfile,
      latestReasoningEvent,
      whatChangedSummary,
      correlationSummary,
      storedAlerts,
    });

    saveStoredAlerts(plantProfile.plantId, [
      ...summary.activeAlerts,
      ...summary.dismissedAlerts,
      ...summary.resolvedAlerts,
    ]);

    return summary;
  }, [
    plantProfile,
    observations,
    latestReading,
    sensorHistory,
    isStale,
    mode,
    cropIdentity.targetProfile,
    latestReasoningEvent,
    whatChangedSummary,
    correlationSummary,
    storedAlerts,
  ]);

  const lifecycleMilestones = useMemo(() => {
    const baseMilestones = compilePlantLifecycleMilestones(
      observations,
      reasoningHistory,
      whatChangedSummary,
      plantProfile
    );

    if (
      correlationSummary.primaryAssociation &&
      (correlationSummary.primaryAssociation.associationType === 'TEMPORAL_ASSOCIATION' ||
        correlationSummary.primaryAssociation.associationType === 'LAGGED_ASSOCIATION')
    ) {
      const assoc = correlationSummary.primaryAssociation;
      const dayNumber = Math.max(
        1,
        Math.round((assoc.timestamp - (plantProfile.createdAt || assoc.timestamp)) / 86400000) + 1
      );
      const isAlreadyIncluded = baseMilestones.some(m => m.id === `milestone_corr_${assoc.id}`);
      if (!isAlreadyIncluded) {
        baseMilestones.push({
          id: `milestone_corr_${assoc.id}`,
          plantId: assoc.plantId,
          type: 'CORRELATION_DETECTED',
          timestamp: assoc.timestamp,
          dateString: new Date(assoc.timestamp).toLocaleDateString(),
          dayNumber,
          dayLabel: `Day ${dayNumber} · Environment Association`,
          title: `${assoc.environmentLabel} Coincided with Stability Shift`,
          description: assoc.summary,
          confidence: assoc.confidence === 'HIGH' ? 'HIGH' : assoc.confidence === 'MODERATE' ? 'MODERATE' : 'LOW',
          status: assoc.plantDirection === 'declined' ? 'warning' : 'optimal',
          sourceMetric: assoc.environmentMetric,
        });
      }
    }

    if (alertSummary.primaryAlert && alertSummary.primaryAlert.severity === 'URGENT') {
      const alert = alertSummary.primaryAlert;
      const dayNumber = Math.max(
        1,
        Math.round((alert.lastDetectedAt - (plantProfile.createdAt || alert.lastDetectedAt)) / 86400000) + 1
      );
      const isAlreadyIncluded = baseMilestones.some(m => m.id === `milestone_alert_${alert.id}`);
      if (!isAlreadyIncluded) {
        baseMilestones.push({
          id: `milestone_alert_${alert.id}`,
          plantId: alert.plantId,
          type: 'ALERT_GENERATED',
          timestamp: alert.lastDetectedAt,
          dateString: new Date(alert.lastDetectedAt).toLocaleDateString(),
          dayNumber,
          dayLabel: `Day ${dayNumber} · Urgent Alert`,
          title: alert.title,
          description: alert.farmerMessage,
          confidence: alert.confidence === 'HIGH' ? 'HIGH' : alert.confidence === 'MODERATE' ? 'MODERATE' : 'LOW',
          status: 'critical',
          sourceMetric: alert.metric,
        });
      }
    }

    return baseMilestones.sort((a, b) => b.timestamp - a.timestamp);
  }, [observations, reasoningHistory, whatChangedSummary, plantProfile, correlationSummary, alertSummary]);

  return (
    <PlantIntelligenceContext.Provider
      value={{
        cropIdentity,
        setCropIdentity,
        plantProfile,
        setPlantProfile,
        observations,
        latestObservation,
        farmerSemanticState,
        language,
        setLanguage,
        userMode,
        setUserMode,
        environmentalAssessment,
        healthReport,
        multimodalAssessment,
        growthMetrics,
        plantJourney,
        memoryAnswers,
        predictiveAnalytics,
        statisticalAnomalies,
        structuredPlantContext,
        aiMessages,
        isAILoading,
        askPlant,
        clearChat,
        activeAnomalies,
        activeRecommendations,
        activeScenario,
        setActiveScenario,
        captureAndObserve,
        clearHistory,
        syncStatus,
        farmId,
        stationId,
        plantId,
        latestReasoningEvent,
        reasoningHistory,
        whatChangedSummary,
        digitalProfile,
        lifecycleMilestones,
        correlationSummary,
        correlations: correlationSummary.associations,
        alertSummary,
        activeAlerts: alertSummary.activeAlerts,
        dismissAlert,
        acknowledgeAlert,
      }}
    >
      {children}
    </PlantIntelligenceContext.Provider>
  );
}

export function usePlantIntelligence() {
  const context = useContext(PlantIntelligenceContext);
  if (context === undefined) {
    throw new Error('usePlantIntelligence must be used within a PlantIntelligenceProvider');
  }
  return context;
}
