'use client';

// ============================================================
// HydroSmart — Real-Time Plant Condition Card Component
// Multimodal Synthesis: Live Visual Evidence + ESP32 Ultrasonic Telemetry
// ============================================================

import React from 'react';
import Link from 'next/link';
import { PlantConditionAssessment } from '@/lib/intelligence/plantConditionAssessment';
import { SupportedLanguageCode, AssistantMode } from '@/lib/assistant/assistantConfig';

interface PlantConditionCardProps {
  assessment: PlantConditionAssessment;
  language?: SupportedLanguageCode;
  userMode?: AssistantMode;
  className?: string;
}

export function PlantConditionCard({
  assessment,
  language = 'en',
  userMode = 'farmer',
  className = '',
}: PlantConditionCardProps) {
  const isKn = language === 'kn';
  const {
    state,
    stateLabel,
    title,
    summary,
    actionGuidance,
    badgeVariant,
    visualEvidence,
    environmentalEvidence,
    technicalDiagnostics,
    isCameraActive,
  } = assessment;

  // Badge styling based on variant
  const getBadgeStyle = () => {
    switch (badgeVariant) {
      case 'nominal':
        return {
          color: 'var(--color-green, #10B981)',
          border: '1px solid var(--color-green, #10B981)',
          background: 'rgba(16, 185, 129, 0.10)',
        };
      case 'warning':
        return {
          color: 'var(--color-amber, #F59E0B)',
          border: '1px solid var(--color-amber, #F59E0B)',
          background: 'rgba(245, 158, 11, 0.10)',
        };
      case 'critical':
        return {
          color: 'var(--color-red, #EF4444)',
          border: '1px solid var(--color-red, #EF4444)',
          background: 'rgba(239, 68, 68, 0.10)',
        };
      case 'neutral':
      default:
        return {
          color: 'var(--text-muted, #94A3B8)',
          border: '1px solid var(--border-default, #1E293B)',
          background: 'rgba(148, 163, 184, 0.08)',
        };
    }
  };

  const badgeStyle = getBadgeStyle();

  return (
    <section
      aria-label={isKn ? 'ಗಿಡದ ಸ್ಥಿತಿ ಮೌಲ್ಯಮಾಪನ' : 'Real-Time Plant Condition Assessment'}
      className={className}
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-default)',
        borderRadius: 'var(--radius-sm, 4px)',
        overflow: 'hidden',
        width: '100%',
        marginTop: '1.25rem',
        marginBottom: '1.25rem',
      }}
    >
      {/* ── 1. Header Bar ── */}
      <div
        style={{
          padding: '1rem 1.25rem',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          background: 'var(--bg-surface)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flexWrap: 'wrap' }}>
              <h2
                style={{
                  fontSize: '0.95rem',
                  fontWeight: 800,
                  letterSpacing: '0.04em',
                  color: 'var(--text-primary)',
                  margin: 0,
                  textTransform: 'uppercase',
                }}
              >
                {isKn ? 'ಗಿಡದ ಪ್ರಸ್ತುತ ಸ್ಥಿತಿ' : 'PLANT CONDITION'}
              </h2>
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                  padding: '2px 8px',
                  borderRadius: '2px',
                  textTransform: 'uppercase',
                  fontFamily: 'var(--font-mono, monospace)',
                  ...badgeStyle,
                }}
              >
                {stateLabel}
              </span>
            </div>
            <div
              style={{
                fontSize: '0.75rem',
                color: 'var(--text-muted)',
                marginTop: '2px',
              }}
            >
              {isKn
                ? 'ಕ್ಯಾಮೆರಾ ವೀಕ್ಷಣೆ ಮತ್ತು ಸೆನ್ಸಾರ್ ಮಾಹಿತಿ ಆಧಾರಿತ ನೈಜ-ಸಮಯದ ವಿಶ್ಲೇಷಣೆ'
                : 'Real-time synthesis of optical camera evidence and reservoir sensor telemetry'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <span
            style={{
              fontSize: '0.7rem',
              fontFamily: 'var(--font-mono, monospace)',
              color: environmentalEvidence.waterLevelSource === 'esp32_serial' ? 'var(--color-green)' : 'var(--text-muted)',
              border: '1px solid var(--border-default)',
              padding: '2px 8px',
              borderRadius: '2px',
            }}
          >
            {environmentalEvidence.waterLevelSource === 'esp32_serial'
              ? isKn ? 'ESP32 ಹಾರ್ಡ್‌ವೇರ್ ಲೈವ್' : 'ESP32 Hardware Live'
              : environmentalEvidence.waterLevelSource === 'simulation'
              ? isKn ? 'ವರ್ಚುವಲ್ ಸಿಮ್ಯುಲೇಶನ್' : 'Virtual Simulation'
              : isKn ? 'ಟೆಲಿಮೆಟ್ರಿ ಆಫ್‌ಲೈನ್' : 'Telemetry Offline'}
          </span>
        </div>
      </div>

      {/* ── 2. Primary Assessment Box ── */}
      <div
        style={{
          padding: '1.25rem',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-canvas)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
          <span
            style={{
              fontSize: '1rem',
              fontWeight: 800,
              color: badgeStyle.color,
              lineHeight: 1.2,
            }}
          >
            ◆
          </span>
          <div style={{ flex: 1 }}>
            <h3
              style={{
                fontSize: '1rem',
                fontWeight: 700,
                color: 'var(--text-primary)',
                margin: 0,
                lineHeight: 1.3,
              }}
            >
              {title}
            </h3>
            <p
              style={{
                fontSize: '0.85rem',
                color: 'var(--text-secondary)',
                lineHeight: 1.5,
                margin: '0.35rem 0 0.75rem 0',
              }}
            >
              {summary}
            </p>

            {/* Action Guidance */}
            <div
              style={{
                padding: '0.75rem 1rem',
                borderRadius: 'var(--radius-xs, 3px)',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-default)',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  color: 'var(--color-teal, #1CA7A0)',
                  fontFamily: 'var(--font-mono, monospace)',
                }}
              >
                {isKn ? 'ಮುಂದಿನ ಶಿಫಾರಸು ಕ್ರಮ' : 'Recommended Farmer Action'}
              </span>
              <span
                style={{
                  fontSize: '0.825rem',
                  color: 'var(--text-primary)',
                  fontWeight: 500,
                  lineHeight: 1.4,
                }}
              >
                {actionGuidance}
              </span>
            </div>
          </div>
        </div>

        {/* Technical Diagnostics (Technical Mode Only) */}
        {userMode === 'technical' && (
          <div
            style={{
              marginTop: '1rem',
              padding: '0.75rem 1rem',
              background: 'rgba(5, 19, 17, 0.60)',
              border: '1px dashed var(--border-default)',
              borderRadius: '2px',
              fontSize: '0.75rem',
              fontFamily: 'var(--font-mono, monospace)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div style={{ color: 'var(--color-teal)', fontWeight: 700 }}>
              TECHNICAL DIAGNOSTICS & TELEMETRY SYNTHESIS
            </div>
            <div style={{ color: 'var(--text-muted)' }}>
              Rule: <span style={{ color: 'var(--text-primary)' }}>{technicalDiagnostics.ruleTriggered}</span>
            </div>
            <div style={{ color: 'var(--text-muted)' }}>
              Optical Chlorophyll Spectrum: <span style={{ color: 'var(--text-primary)' }}>{technicalDiagnostics.chlorophyllState}</span>
            </div>
            <div style={{ color: 'var(--text-muted)' }}>
              Morphological Posture: <span style={{ color: 'var(--text-primary)' }}>{technicalDiagnostics.turgorEstimation}</span>
            </div>
            <div style={{ color: 'var(--text-muted)' }}>
              Environmental Status: <span style={{ color: 'var(--text-primary)' }}>{technicalDiagnostics.environmentalCorrelation}</span>
            </div>
            <div style={{ color: 'var(--text-muted)' }}>
              Hardware Source: <span style={{ color: 'var(--text-primary)' }}>{technicalDiagnostics.sensorMode}</span>
            </div>
          </div>
        )}
      </div>

      {/* ── 3. Split Evidence Matrix (Visual vs Environmental) ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '1px',
          background: 'var(--border-subtle)',
        }}
      >
        {/* Left Column: Real-Time Optical Evidence */}
        <div
          style={{
            background: 'var(--bg-surface)',
            padding: '1rem 1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span
              style={{
                fontSize: '0.725rem',
                fontWeight: 700,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
              }}
            >
              {isKn ? 'ದೃಶ್ಯ ಪುರಾವೆ (ಲೈವ್ ಕ್ಯಾಮೆರಾ)' : 'VISUAL EVIDENCE (CAMERA)'}
            </span>
            <span
              style={{
                fontSize: '0.675rem',
                fontFamily: 'var(--font-mono, monospace)',
                color: isCameraActive ? 'var(--color-green)' : 'var(--text-muted)',
              }}
            >
              {isCameraActive ? (isKn ? '● ಕ್ಯಾಮೆರಾ ಸಕ್ರಿಯ' : '● Live Stream') : (isKn ? '○ ಕ್ಯಾಮೆರಾ ಆಫ್' : '○ Offline')}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
            {/* Green Foliage */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '2px' }}>
                <span style={{ color: 'var(--text-secondary)' }}>{isKn ? 'ಆರೋಗ್ಯಕರ ಹಸಿರು ಎಲೆ' : 'Healthy Green Foliage'}</span>
                <span style={{ fontWeight: 700, color: 'var(--color-green)', fontFamily: 'var(--font-mono, monospace)' }}>
                  {visualEvidence.healthyGreenPercent}%
                </span>
              </div>
              <div style={{ height: '4px', background: 'var(--bg-canvas)', borderRadius: '2px', overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(100, visualEvidence.healthyGreenPercent)}%`, height: '100%', background: 'var(--color-green)' }} />
              </div>
            </div>

            {/* Yellow Chlorosis */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '2px' }}>
                <span style={{ color: 'var(--text-secondary)' }}>{isKn ? 'ಹಳದಿ ಬಣ್ಣ (ಕ್ಲೋರೋಸಿಸ್)' : 'Yellowing (Chlorosis)'}</span>
                <span style={{ fontWeight: 700, color: visualEvidence.yellowChlorosisPercent > 12 ? 'var(--color-amber)' : 'var(--text-primary)', fontFamily: 'var(--font-mono, monospace)' }}>
                  {visualEvidence.yellowChlorosisPercent}%
                </span>
              </div>
              <div style={{ height: '4px', background: 'var(--bg-canvas)', borderRadius: '2px', overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(100, visualEvidence.yellowChlorosisPercent)}%`, height: '100%', background: 'var(--color-amber)' }} />
              </div>
            </div>

            {/* Necrotic Browning */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '2px' }}>
                <span style={{ color: 'var(--text-secondary)' }}>{isKn ? 'ಒಣಗಿದ / ಕಂದು ಎಲೆಗಳು' : 'Dry / Brown Foliage'}</span>
                <span style={{ fontWeight: 700, color: visualEvidence.brownNecrosisPercent > 10 ? 'var(--color-red)' : 'var(--text-primary)', fontFamily: 'var(--font-mono, monospace)' }}>
                  {visualEvidence.brownNecrosisPercent}%
                </span>
              </div>
              <div style={{ height: '4px', background: 'var(--bg-canvas)', borderRadius: '2px', overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(100, visualEvidence.brownNecrosisPercent)}%`, height: '100%', background: 'var(--color-red)' }} />
              </div>
            </div>

            {/* Posture & Viability Status */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '8px',
                marginTop: '4px',
                paddingTop: '6px',
                borderTop: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                <span style={{ fontSize: '0.675rem', color: 'var(--text-muted)', display: 'block' }}>
                  {isKn ? 'ಎಲೆಗಳ ಭಂಗಿ' : 'Canopy Posture'}
                </span>
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: visualEvidence.wiltingDetected ? 'var(--color-amber)' : 'var(--color-green)',
                  }}
                >
                  {visualEvidence.wiltingDetected
                    ? isKn ? 'ಬಾಡುವಿಕೆ / ಇಳಿಬೀಳುವಿಕೆ' : 'Wilting / Drooping'
                    : isKn ? 'ನೇರ / ಸಾಮಾನ್ಯ' : 'Upright / Nominal'}
                </span>
              </div>

              <div>
                <span style={{ fontSize: '0.675rem', color: 'var(--text-muted)', display: 'block' }}>
                  {isKn ? 'ಕ್ಯಾನೊಪಿ ವ್ಯಾಪ್ತಿ' : 'Canopy Coverage'}
                </span>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-mono, monospace)' }}>
                  {visualEvidence.canopyCoveragePercent}%
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Environmental & Telemetry Corroboration */}
        <div
          style={{
            background: 'var(--bg-surface)',
            padding: '1rem 1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span
              style={{
                fontSize: '0.725rem',
                fontWeight: 700,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
              }}
            >
              {isKn ? 'ಪರಿಸರ ಪುರಾವೆ (ಸೆನ್ಸಾರ್ ಮಾಹಿತಿ)' : 'ENVIRONMENTAL EVIDENCE'}
            </span>
            <span
              style={{
                fontSize: '0.675rem',
                fontFamily: 'var(--font-mono, monospace)',
                color: environmentalEvidence.isStale ? 'var(--color-amber)' : 'var(--color-green)',
              }}
            >
              {environmentalEvidence.isStale
                ? isKn ? 'ಡೇಟಾ ವಿಳಂಬ' : 'Stale Telemetry'
                : isKn ? 'ಲೈವ್ ಸಿಂಕ್' : 'Live Synced'}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: '10px',
            }}
          >
            {/* Water Level */}
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--radius-xs, 3px)',
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border-default)',
              }}
            >
              <span style={{ fontSize: '0.675rem', color: 'var(--text-muted)', display: 'block' }}>
                {isKn ? 'ನೀರಿನ ಮಟ್ಟ (ತೊಟ್ಟಿ)' : 'Reservoir Water Level'}
              </span>
              <span
                style={{
                  fontSize: '1rem',
                  fontWeight: 700,
                  fontFamily: 'var(--font-mono, monospace)',
                  color:
                    environmentalEvidence.waterLevelPercent === null
                      ? 'var(--text-muted)'
                      : environmentalEvidence.waterLevelPercent < 30
                      ? 'var(--color-red)'
                      : environmentalEvidence.waterLevelPercent < 50
                      ? 'var(--color-amber)'
                      : 'var(--color-green)',
                }}
              >
                {environmentalEvidence.waterLevelPercent !== null ? `${environmentalEvidence.waterLevelPercent}%` : '--'}
              </span>
              {environmentalEvidence.ultrasonicDistanceCm !== null && (
                <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>
                  Gap: {environmentalEvidence.ultrasonicDistanceCm} cm
                </span>
              )}
            </div>

            {/* pH Acidity */}
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--radius-xs, 3px)',
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border-default)',
              }}
            >
              <span style={{ fontSize: '0.675rem', color: 'var(--text-muted)', display: 'block' }}>
                {isKn ? 'pH ಆಮ್ಲೀಯತೆ' : 'pH Acidity'}
              </span>
              <span
                style={{
                  fontSize: '1rem',
                  fontWeight: 700,
                  fontFamily: 'var(--font-mono, monospace)',
                  color:
                    environmentalEvidence.ph === null
                      ? 'var(--text-muted)'
                      : environmentalEvidence.ph < 5.5 || environmentalEvidence.ph > 6.8
                      ? 'var(--color-amber)'
                      : 'var(--color-green)',
                }}
              >
                {environmentalEvidence.ph !== null ? environmentalEvidence.ph : '--'}
              </span>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>
                Target: 5.8 - 6.5
              </span>
            </div>

            {/* TDS PPM */}
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--radius-xs, 3px)',
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border-default)',
              }}
            >
              <span style={{ fontSize: '0.675rem', color: 'var(--text-muted)', display: 'block' }}>
                {isKn ? 'ಪೋಷಕಾಂಶ ಸಾಂದ್ರತೆ (TDS)' : 'Nutrient Density (TDS)'}
              </span>
              <span
                style={{
                  fontSize: '1rem',
                  fontWeight: 700,
                  fontFamily: 'var(--font-mono, monospace)',
                  color:
                    environmentalEvidence.tdsPpm === null
                      ? 'var(--text-muted)'
                      : environmentalEvidence.tdsPpm < 600 || environmentalEvidence.tdsPpm > 1200
                      ? 'var(--color-amber)'
                      : 'var(--color-green)',
                }}
              >
                {environmentalEvidence.tdsPpm !== null ? `${environmentalEvidence.tdsPpm} ppm` : '--'}
              </span>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>
                Target: 700 - 1000
              </span>
            </div>

            {/* Multimodal Correlation Status */}
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--radius-xs, 3px)',
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border-default)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
              }}
            >
              <span style={{ fontSize: '0.675rem', color: 'var(--text-muted)', display: 'block' }}>
                {isKn ? 'ಪರಿಸರ ಸ್ಥಿರತೆ' : 'Hydration State'}
              </span>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color:
                    environmentalEvidence.waterLevelPercent !== null && environmentalEvidence.waterLevelPercent < 30
                      ? 'var(--color-amber)'
                      : 'var(--color-green)',
                }}
              >
                {environmentalEvidence.waterLevelPercent !== null
                  ? environmentalEvidence.waterLevelPercent < 30
                    ? isKn ? 'ತೊಟ್ಟಿ ಖಾಲಿಯಾಗುತ್ತಿದೆ' : 'Depleted Reservoir'
                    : isKn ? 'ಸಾಕಷ್ಟು ನೀರಿದೆ' : 'Sufficient Water'
                  : isKn ? 'ಲಭ್ಯವಿಲ್ಲ' : 'Awaiting Data'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── 4. Bottom Footer Navigation Link ── */}
      <div
        style={{
          padding: '0.75rem 1.25rem',
          background: 'var(--bg-surface)',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.75rem',
        }}
      >
        <span style={{ color: 'var(--text-muted)' }}>
          {isKn
            ? 'ಹೆಚ್ಚಿನ ವೈಜ್ಞಾನಿಕ ವಿವರಗಳು ಮತ್ತು ವಿಕಸನ ಇತಿಹಾಸಕ್ಕಾಗಿ:'
            : 'For longitudinal optical history and telemetry correlation:'}
        </span>
        <Link
          href="/dashboard/intelligence"
          style={{
            color: 'var(--color-teal, #1CA7A0)',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            textDecoration: 'none',
          }}
        >
          <span>{isKn ? 'ರೀಸನಿಂಗ್ ಲ್ಯಾಬ್ ತೆರೆಯಿರಿ' : 'Open Reasoning Lab'}</span>
          <span>→</span>
        </Link>
      </div>
    </section>
  );
}
