'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/AuthContext';
import { useESP32Serial } from '@/lib/esp32/ESP32SerialContext';
import { usePlantIntelligence } from '@/lib/intelligence/PlantIntelligenceContext';
import { LiveLineChart } from '@/components/LiveLineChart';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DataSourceBadge } from '@/components/ui/DataSourceBadge';
import { FarmerActionCard } from '@/components/ui/FarmerActionCard';
import { WhatChangedCard } from '@/components/ui/WhatChangedCard';
import { EnvironmentPlantCard } from '@/components/ui/EnvironmentPlantCard';
import { PlantEnvironmentGrid } from '@/components/ui/PlantEnvironmentGrid';
import { PlantAlertCard } from '@/components/ui/PlantAlertCard';
import { getFarmerCopy, getLocalizedLifecycleState } from '@/lib/intelligence/farmerSemanticLayer';

import styles from './page.module.css';

function formatReadingValue(val: number | undefined, maxDecimals: number): string {
  if (val === undefined || !Number.isFinite(val)) return '--';
  return Number.isInteger(val) ? String(val) : val.toFixed(maxDecimals);
}

export default function Dashboard() {
  const { currentUser, userProfile } = useAuth();
  const { mode, isStale, latestReading, history } = useESP32Serial();
  const {
    cropIdentity,
    plantProfile,
    digitalProfile,
    observations,
    multimodalAssessment,
    activeRecommendations,
    farmerSemanticState,
    userMode,
    setUserMode,
    language,
    latestReasoningEvent,
    whatChangedSummary,
    correlationSummary,
    correlations,
    alertSummary,
    dismissAlert,
    acknowledgeAlert,
  } = usePlantIntelligence();

  const [selectedMetric, setSelectedMetric] = useState<'ph' | 'tds' | 'waterLevel' | 'distance'>('ph');

  const copy = getFarmerCopy(language);
  const isKn = language === 'kn';
  const reading = latestReading;
  const isTelemetryAvailable = latestReading !== null && !isStale;

  // Greeting
  const greeting = useMemo(() => {
    const resolvedName = currentUser?.displayName || userProfile?.displayName;
    const now = new Date();
    const hour = now.getHours();

    if (isKn) {
      let knGreeting = 'ಸ್ವಾಗತ';
      if (hour < 12) knGreeting = 'ಶುಭೋದಯ';
      else if (hour < 17) knGreeting = 'ಶುಭ ಮಧ್ಯಾಹ್ನ';
      else knGreeting = 'ಶುಭ ಸಂಜೆ';

      if (resolvedName && resolvedName !== 'null' && resolvedName !== 'undefined') {
        return `${knGreeting}, ${resolvedName}`;
      }
      return knGreeting;
    }
    
    let timeGreeting = 'Welcome';
    if (hour < 12) timeGreeting = 'Good morning';
    else if (hour < 17) timeGreeting = 'Good afternoon';
    else timeGreeting = 'Good evening';

    if (resolvedName && resolvedName !== 'null' && resolvedName !== 'undefined') {
      return `${timeGreeting}, ${resolvedName}`;
    }
    return timeGreeting;
  }, [currentUser?.displayName, userProfile?.displayName, isKn]);

  // Chart timestamps
  const chartLabels = useMemo(() => {
    return history.map((item) =>
      new Date(item.timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    );
  }, [history]);

  // Active chart metric configuration
  const chartConfig = useMemo(() => {
    const dataMap = {
      ph: history.map((item) => item.ph),
      tds: history.map((item) => item.tds),
      waterLevel: history.map((item) => item.waterLevel),
      distance: history.map((item) => item.distance ?? 0),
    };

    const configs = {
      ph: {
        data: dataMap.ph,
        title: 'Solution pH',
        color: 'var(--color-teal)',
        min: 4.0,
        max: 8.5,
      },
      tds: {
        data: dataMap.tds,
        title: 'Nutrient Salinity (TDS)',
        color: 'var(--color-green)',
        min: 400,
        max: 1600,
      },
      waterLevel: {
        data: dataMap.waterLevel,
        title: 'Reservoir Water Level (%)',
        color: 'var(--color-blue)',
        min: 0,
        max: 100,
      },
      distance: {
        data: dataMap.distance,
        title: 'HC-SR04 Distance (cm)',
        color: 'var(--color-purple)',
        min: 0,
        max: 40,
      },
    };

    return configs[selectedMetric];
  }, [history, selectedMetric]);

  // Seconds elapsed since last packet
  const [secondsAgo, setSecondsAgo] = useState<number | null>(null);
  useEffect(() => {
    const updateTime = () => {
      if (reading?.timestamp) {
        setSecondsAgo(Math.max(0, Math.floor((Date.now() - reading.timestamp) / 1000)));
      } else {
        setSecondsAgo(null);
      }
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [reading?.timestamp]);

  const activeProfile = digitalProfile || plantProfile;

  const isPlantIdentified = Boolean(
    (activeProfile.species && activeProfile.species !== 'Unknown Plant' && activeProfile.species !== 'unknown_plant') ||
    (cropIdentity.commonName && cropIdentity.commonName !== 'Plant')
  );
  const plantDisplayName = isPlantIdentified
    ? (activeProfile.commonName || activeProfile.species || cropIdentity.commonName)
    : (isKn ? 'ಬೆಳೆ ಪ್ರೊಫೈಲ್' : 'Butterhead Lettuce');
  const botanicalScientific = isPlantIdentified
    ? (activeProfile.scientificName || cropIdentity.scientificName || 'Lactuca sativa')
    : 'Lactuca sativa';

  const [ageDays, setAgeDays] = useState<number>(1);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (activeProfile.createdAt) {
        setAgeDays(Math.max(1, Math.round((Date.now() - activeProfile.createdAt) / 86400000) + 1));
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [activeProfile.createdAt]);

  return (
    <div className={styles.container}>
      
      {/* 1. Header Bar */}
      <div className={styles.headerRow}>
        <div className={styles.greetingBlock}>
          <span className="section-label">
            {isKn ? copy.ui.plantCommandCenter : 'Plant Command Center'}
          </span>
          <h1 className="display-title">{greeting}</h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <DataSourceBadge mode={mode} isStale={isStale} hasData={latestReading !== null} />
          {userMode === 'technical' && (
            <Link
              href="/dashboard/devices"
              className="btn btn-secondary"
              style={{
                fontSize: '11.5px',
                padding: '4px 10px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                textDecoration: 'none',
              }}
            >
              <span>⚙</span>
              <span>{isKn ? 'IoT ಸ್ಟೇಷನ್' : 'IoT Station'}</span>
            </Link>
          )}
          {secondsAgo !== null && (
            <span className="scientific-meta">
              {isKn ? `${secondsAgo}ಸೆ ಹಿಂದೆ ಸಿಂಕ್ ಆಗಿದೆ` : `Synced ${secondsAgo}s ago`}
            </span>
          )}
        </div>
      </div>

      {/* ============================================================ */}
      {/* 2. PRIMARY: PLANT DIGITAL PROFILE & SENSOR HERO STAGE        */}
      {/* ============================================================ */}
      <div className={styles.plantHeroStage}>
        
        {/* Left: Botanical Identity & Current Health State */}
        <div className={styles.botanicalStateBlock}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="section-label">
                {isKn ? 'ಪರಿಶೀಲಿಸುತ್ತಿರುವ ಬೆಳೆ' : 'Cultivated Specimen'}
              </span>
              <span className="scientific-meta" style={{ color: 'var(--color-green)', fontSize: '11px' }}>
                {isKn ? `ದಿನ ${ageDays}` : `Day ${ageDays}`} · {activeProfile.observationCount || observations.length} {isKn ? 'ಚೆಕ್‌ಪಾಯಿಂಟ್‌ಗಳು' : 'checkpoints'}
              </span>
            </div>
            <div className={styles.speciesBlock} style={{ marginTop: '4px' }}>
              <div className={styles.commonName}>{plantDisplayName}</div>
              <div className={styles.scientificName}>{botanicalScientific}</div>
            </div>

            <div className={styles.stateRow} style={{ flexWrap: 'wrap', gap: '8px' }}>
              <StatusBadge status={farmerSemanticState.plantStatus.toLowerCase()} label={farmerSemanticState.plantMessage} size="md" />
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-xs)',
                  background: 'var(--bg-canvas)',
                  color: 'var(--color-green)',
                  border: '1px solid var(--border-default)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
                title={getLocalizedLifecycleState(activeProfile.lifecycleState || 'MONITORING', language)}
              >
                <span style={{ fontSize: '9px', fontWeight: 800 }}>◆</span>
                <span>{getLocalizedLifecycleState(activeProfile.lifecycleState || 'MONITORING', language)}</span>
              </span>
              {activeProfile.completeness && (
                <span
                  style={{
                    fontSize: '10.5px',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--text-muted)',
                    alignSelf: 'center',
                  }}
                  title={isKn ? `ಪ್ರೊಫೈಲ್ ಪೂರ್ಣತೆ: ${activeProfile.completeness.score}%` : `Profile Completeness: ${activeProfile.completeness.score}%`}
                >
                  {activeProfile.completeness.score}% {isKn ? 'ಪೂರ್ಣ' : 'complete'}
                </span>
              )}
              {isTelemetryAvailable && userMode === 'technical' && (
                <div className={styles.conditionScoreDisplay}>
                  <span className={styles.scoreNumber}>{multimodalAssessment.overallScore}</span>
                  <span className={styles.scoreOutOf}>/ 100</span>
                </div>
              )}
            </div>

            {userMode === 'technical' && (
              <div style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginTop: '8px' }}>
                Specimen ID: <span style={{ color: 'var(--color-teal)' }}>{activeProfile.plantId === 'plant_primary' ? 'HS-01' : activeProfile.plantId}</span> · Probe Station: ESP32-WROOM-32
              </div>
            )}
          </div>

          <Link
            href="/dashboard/intelligence"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--color-teal)',
              padding: '8px 14px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              textDecoration: 'none',
              marginTop: '8px',
            }}
          >
            <span>{isKn ? copy.ui.openReasoningLab : 'Open Plant Reasoning Lab'}</span>
            <span className="font-bold">→</span>
          </Link>
        </div>

        {/* Right: Root-Zone Hydroponic Equilibrium Pillars */}
        <div className={styles.pillarsStage}>
          <div className="section-label" style={{ marginBottom: '2px' }}>
            {isKn ? 'ಬೇರಿನ ವಲಯದ ಸ್ಥಿತಿ' : 'Root-Zone Telemetry Pillars'}
          </div>

          <div className={styles.twinPillars}>
            {/* Water Level Pillar */}
            <div className={styles.pillarItem}>
              <span className={styles.pillarLabel}>
                {isKn ? copy.ui.waterLevelLabel : 'Water Level'}
              </span>
              <span className={styles.pillarMetric}>
                {reading?.waterLevel !== undefined ? `${formatReadingValue(reading.waterLevel, 1)}%` : '--'}
              </span>
              <span className={styles.pillarValue} style={{ color: `var(--color-${farmerSemanticState.waterColor})` }}>
                {farmerSemanticState.waterMessage}
              </span>
            </div>

            {/* Nutrient Concentration Pillar */}
            <div className={styles.pillarItem}>
              <span className={styles.pillarLabel}>
                {isKn ? copy.ui.nutrientLevelLabel : 'Nutrient (TDS)'}
              </span>
              <span className={styles.pillarMetric}>
                {reading?.tds !== undefined ? `${formatReadingValue(reading.tds, 1)} PPM` : '--'}
              </span>
              <span className={styles.pillarValue} style={{ color: `var(--color-${farmerSemanticState.nutrientColor})` }}>
                {farmerSemanticState.nutrientMessage}
              </span>
            </div>

            {/* Solution pH Pillar */}
            <div className={styles.pillarItem}>
              <span className={styles.pillarLabel}>
                {isKn ? copy.ui.solutionAcidityLabel : 'Solution pH'}
              </span>
              <span className={styles.pillarMetric}>
                {reading?.ph !== undefined ? reading.ph.toFixed(2) : '--'}
              </span>
              <span className={styles.pillarValue} style={{ color: `var(--color-${farmerSemanticState.nutrientColor})` }}>
                {isKn ? `pH ${reading?.ph !== undefined ? reading.ph.toFixed(2) : '--'}` : `Target: ${cropIdentity.targetProfile.phMin}-${cropIdentity.targetProfile.phMax}`}
              </span>
            </div>
          </div>

          <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
            HC-SR04 Ultrasonic ({reading?.distance !== undefined && Number.isFinite(reading.distance) ? `${reading.distance.toFixed(1)} cm` : '--'}) · Analog pH Sensor · Gravity TDS Probe
          </div>
        </div>

      </div>

      {/* ============================================================ */}
      {/* 3. PROMINENT "WHAT SHOULD I DO NOW?" SECTION                  */}
      {/* ============================================================ */}
      <FarmerActionCard
        semanticState={farmerSemanticState}
        recommendations={activeRecommendations}
        reasoningEvent={latestReasoningEvent}
      />

      <PlantEnvironmentGrid 
        semanticState={farmerSemanticState}
        language={language}
      />

      {/* ============================================================ */}
      {/* 3B. LONGITUDINAL "WHAT CHANGED?" INTELLIGENCE                */}
      {/* ============================================================ */}
      <WhatChangedCard
        summary={whatChangedSummary}
        language={language}
        userMode={userMode}
        onUserModeChange={setUserMode}
      />

      {/* ============================================================ */}
      {/* 3C. ENVIRONMENT ↔ PLANT CORRELATION INTELLIGENCE            */}
      {/* ============================================================ */}
      <EnvironmentPlantCard
        summary={correlationSummary}
        associations={correlations}
        language={language}
        userMode={userMode}
        onUserModeChange={setUserMode}
      />

      {/* ============================================================ */}
      {/* 4. CONFIDENCE-AWARE PLANT ALERTS & NOTIFICATIONS             */}
      {/* ============================================================ */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="section-label">
              {isKn ? 'ನಿಮ್ಮ ಗಮನ ಅಗತ್ಯವಿದೆ' : 'Needs Your Attention'}
            </span>
            {alertSummary.hasAnyAlert && (
              <span className="badge badge-amber" style={{ fontSize: '10.5px', padding: '2px 8px' }}>
                {alertSummary.activeAlerts.length} {isKn ? 'ಸಕ್ರಿಯ' : 'active'}
              </span>
            )}
          </div>
          <Link
            href="/dashboard/alerts"
            style={{
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--color-emerald-light)',
              textDecoration: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <span>{isKn ? 'ಎಲ್ಲಾ ಎಚ್ಚರಿಕೆಗಳನ್ನು ವೀಕ್ಷಿಸಿ' : 'View all alerts'}</span>
            <span className="font-bold">→</span>
          </Link>
        </div>

        {alertSummary.hasAnyAlert ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {alertSummary.activeAlerts.slice(0, 2).map(alert => (
              <PlantAlertCard
                key={alert.id}
                alert={alert}
                mode={userMode}
                language={language}
                onDismiss={dismissAlert}
                onAcknowledge={acknowledgeAlert}
              />
            ))}
            {alertSummary.activeAlerts.length > 2 && (
              <div style={{ textAlign: 'center', paddingTop: '4px' }}>
                <Link
                  href="/dashboard/alerts"
                  className="btn btn-secondary"
                  style={{ fontSize: '12px', padding: '6px 14px' }}
                >
                  {isKn
                    ? `ಇನ್ನಷ್ಟು ${alertSummary.activeAlerts.length - 2} ಎಚ್ಚರಿಕೆಗಳನ್ನು ನೋಡಿ →`
                    : `See ${alertSummary.activeAlerts.length - 2} more active alerts →`}
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className={`${styles.attentionBanner} ${styles.attentionStable}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--color-green)', padding: '2px 6px', border: '1px solid var(--border-accent-green)', borderRadius: 'var(--radius-xs)', background: 'var(--bg-tint-green)' }}>
                OPTIMAL
              </span>
              <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {isKn ? copy.ui.everythingStable : 'Everything Looks Stable'}
              </span>
              <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                {isKn
                  ? `— ${copy.ui.allParametersOptimal}`
                  : '— All root-zone sensor telemetry channels are within optimal biological ranges.'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ============================================================ */}
      {/* 5. ADVANCED: TECHNICAL MODE TELEMETRY & SERIAL (Conditional) */}
      {/* ============================================================ */}
      {userMode === 'technical' && (
        <div className={styles.instrumentationSection}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="text-teal-400 font-bold text-lg leading-none mt-[-2px]">~</span>
              <span className="section-label">{isKn ? 'ತಾಂತ್ರಿಕ ಟೆಲಿಮೆಟ್ರಿ ಮತ್ತು ಪ್ರೋಬ್ ಇತಿಹಾಸ' : 'Technical Telemetry Sparkline & Probe History'}</span>
            </div>

            <div className={styles.tabsRow}>
              <button
                className={`${styles.tabButton} ${selectedMetric === 'ph' ? styles.tabButtonActive : ''}`}
                onClick={() => setSelectedMetric('ph')}
              >
                pH
              </button>
              <button
                className={`${styles.tabButton} ${selectedMetric === 'tds' ? styles.tabButtonActive : ''}`}
                onClick={() => setSelectedMetric('tds')}
              >
                TDS
              </button>
              <button
                className={`${styles.tabButton} ${selectedMetric === 'waterLevel' ? styles.tabButtonActive : ''}`}
                onClick={() => setSelectedMetric('waterLevel')}
              >
                Level
              </button>
              <button
                className={`${styles.tabButton} ${selectedMetric === 'distance' ? styles.tabButtonActive : ''}`}
                onClick={() => setSelectedMetric('distance')}
              >
                Distance
              </button>
            </div>
          </div>

          {history.length === 0 ? (
            <div style={{ height: '180px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
              {isKn ? 'ESP32 ನಿಂದ ಸೀರಿಯಲ್ ಟೆಲಿಮೆಟ್ರಿ ಪ್ಯಾಕೆಟ್‌ಗಳಿಗಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ...' : 'Awaiting serial telemetry packets from ESP32...'}
            </div>
          ) : (
            <LiveLineChart
              data={chartConfig.data}
              labels={chartLabels}
              title={chartConfig.title}
              color={chartConfig.color}
              min={chartConfig.min}
              max={chartConfig.max}
            />
          )}

          <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
            <Link
              href="/dashboard/devices"
              className="btn btn-secondary"
              style={{
                fontSize: '12px',
                padding: '8px 16px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                textDecoration: 'none',
              }}
            >
              <span>⚙</span>
              <span>{isKn ? 'IoT ಸ್ಟೇಷನ್‌ನಲ್ಲಿ ESP32 ನಿರ್ವಹಿಸಿ' : 'Manage ESP32 in IoT Station →'}</span>
            </Link>
          </div>
        </div>
      )}

    </div>
  );
}
