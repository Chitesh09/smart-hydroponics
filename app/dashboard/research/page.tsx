'use client';

import { usePlantIntelligence } from '@/lib/intelligence/PlantIntelligenceContext';
import styles from './page.module.css';

export default function ResearchEvaluationPage() {
  const { userMode } = usePlantIntelligence();

  if (userMode !== 'technical') {
    return (
      <div className={styles.container} style={{ alignItems: 'center', justifyContent: 'center', height: '60vh', textAlign: 'center' }}>
        <span style={{ fontSize: '32px', color: 'var(--color-red)', marginBottom: '16px', display: 'block' }}>▲</span>
        <h2 style={{ fontSize: '24px', fontWeight: 700, margin: '0 0 8px 0' }}>Restricted Access</h2>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '400px', lineHeight: 1.5 }}>
          The Analytics & Research Validation dashboard is only available in Technical Mode. Please switch your user mode to view transparent model metrics and research claims.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.headerRow}>
        <div className={styles.titleBlock}>
          <span className="section-label">Research & Validation Layer</span>
          <h1 className="display-title">Sensor Analytics & Mathematical Benchmarks</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0, maxWidth: '800px', lineHeight: 1.5 }}>
            This dashboard documents the analytical algorithms used in HydroSmart. We rigorously separate closed-loop physical telemetry processing, time-series statistical forecasting, parametric anomaly detection, and deterministic agronomic heuristics.
          </p>
        </div>
      </div>

      <div className={styles.alertBox}>
        <span style={{ color: 'var(--color-emerald-ink)', fontWeight: 800, fontSize: '16px', flexShrink: 0, marginTop: '2px' }}>ⓘ</span>
        <div>
          <p>
            <strong>Agronomic Telemetry Invariants:</strong> HydroSmart relies on physical sensing probes (analog pH, gravity TDS, and ultrasonic water level). All statistical models explicitly report sample sizes (N) and confidence bounds rather than fabricating artificial precision.
          </p>
        </div>
      </div>

      {/* 1. Predictive Analytics & Trend Forecasting */}
      <h2 className={styles.sectionTitle}>Time-Series Telemetry Forecasting</h2>
      <div className={styles.modelCard}>
        <div className={styles.modelHeader}>
          <div className={styles.modelTitle}>Linear Time-Series Drift Forecaster</div>
          <div className={`${styles.modelTypeBadge} ${styles.typeStats}`}>STATISTICAL MODEL</div>
        </div>
        
        <div className={styles.modelMetadata}>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Forecasting Method</span>
            <span className={styles.metaValue}>Ordinary Least Squares (OLS) Linear Regression</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Input Variables</span>
            <span className={styles.metaValue}>pH, TDS (PPM), Water Level (%) with millisecond timestamps</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Minimum Sample Requirement</span>
            <span className={styles.metaValue}>N ≥ 3 time-aligned telemetry checkpoints</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Output</span>
            <span className={styles.metaValue}>Velocity per day (drift/day) & Estimated Days to Threshold</span>
          </div>
        </div>

        <div>
          <span className="section-label">Limitations & Documentation</span>
          <ul className={styles.limitationsList}>
            <li>Assumes linear drift; biological nutrient uptake can exhibit non-linear diurnal cycles.</li>
            <li>Requires at least 3 historical data points to compute rate of change.</li>
            <li>Manual reservoir top-offs or nutrient dosing induce step changes that reset regression windows.</li>
          </ul>
        </div>
      </div>

      {/* 2. Statistical Anomaly Detection */}
      <h2 className={styles.sectionTitle}>Statistical Anomaly Detection</h2>
      <div className={styles.modelCard}>
        <div className={styles.modelHeader}>
          <div className={styles.modelTitle}>Parametric Z-Score Anomaly Detector</div>
          <div className={`${styles.modelTypeBadge} ${styles.typeStats}`}>STATISTICAL MODEL</div>
        </div>
        
        <div className={styles.modelMetadata}>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Algorithm</span>
            <span className={styles.metaValue}>Rolling Mean & Sample Standard Deviation (Z-Score)</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Thresholds</span>
            <span className={styles.metaValue}>|Z| ≥ 2.0σ Warning, |Z| ≥ 3.0σ Critical</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Rate-of-Change Limit</span>
            <span className={styles.metaValue}>Instantaneous delta gating (e.g. pH spike &gt; 0.6 in single cycle)</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Zero-Variance Handling</span>
            <span className={styles.metaValue}>Protected division; returns nominal when standard deviation is 0</span>
          </div>
        </div>

        <div>
          <span className="section-label">Limitations & Documentation</span>
          <ul className={styles.limitationsList}>
            <li>Requires normal distribution assumption across short time windows.</li>
            <li>Single noisy sensor packet can trigger temporary warning if not smoothed.</li>
          </ul>
        </div>
      </div>

      {/* 3. Environment Correlation Engine */}
      <h2 className={styles.sectionTitle}>Environment ↔ Plant Correlation Intelligence</h2>
      <div className={styles.modelCard}>
        <div className={styles.modelHeader}>
          <div className={styles.modelTitle}>Pearson r & Spearman rho Correlation Engine</div>
          <div className={`${styles.modelTypeBadge} ${styles.typeStats}`}>NON-CAUSAL CORRELATION</div>
        </div>
        
        <div className={styles.modelMetadata}>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Statistical Tests</span>
            <span className={styles.metaValue}>Pearson Linear r & Spearman Rank rho with fractional tie handling</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Small Sample Honesty</span>
            <span className={styles.metaValue}>N &lt; 3: insufficient; 3 ≤ N &lt; 5: qualitative trend pairing; N ≥ 5: full stats</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Lagged Lookback Windows</span>
            <span className={styles.metaValue}>6h, 12h, 24h, 48h temporal excursion detection</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Confounding Gating</span>
            <span className={styles.metaValue}>Multi-variable shift flags when &gt;1 sensor moves concurrently</span>
          </div>
        </div>

        <div>
          <span className="section-label">Limitations & Documentation</span>
          <ul className={styles.limitationsList}>
            <li>Strictly non-causal: identifies empirical co-movements without claiming biological proof.</li>
            <li>Does not isolate single-variable causality when multiple root-zone parameters drift together.</li>
          </ul>
        </div>
      </div>

      {/* 4. Closed-Loop Telemetry Reasoning */}
      <h2 className={styles.sectionTitle}>Closed-Loop Diagnostic Reasoning</h2>
      <div className={styles.modelCard}>
        <div className={styles.modelHeader}>
          <div className={styles.modelTitle}>Deterministic Multimodal Agronomic Matrix</div>
          <div className={`${styles.modelTypeBadge} ${styles.typeRule}`}>RULE-BASED INFERENCE</div>
        </div>
        
        <div className={styles.modelMetadata}>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Diagnostic Engine</span>
            <span className={styles.metaValue}>Agronomic Closed-Loop Inference Matrix</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Scenario Classifications</span>
            <span className={styles.metaValue}>Critical Low Water, Evaporative Concentration, Nutrient Depletion, pH Lockout</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Bilingual Localization</span>
            <span className={styles.metaValue}>English (en) and Simple Kannada (kn) copy generators</span>
          </div>
        </div>

        <div>
          <span className="section-label">Limitations & Documentation</span>
          <ul className={styles.limitationsList}>
            <li>Rules are bounded by the physical parameters measured (pH, TDS, Water Level).</li>
            <li>Cannot diagnose biological fungal or bacterial root pathogens directly without molecular assays.</li>
          </ul>
        </div>
      </div>

      {/* 5. Grounded Plant Assistant */}
      <h2 className={styles.sectionTitle}>Grounded Natural Language Assistant</h2>
      <div className={styles.modelCard}>
        <div className={styles.modelHeader}>
          <div className={styles.modelTitle}>Context-Aware Telemetry Q&A Engine</div>
          <div className={`${styles.modelTypeBadge} ${styles.typeRule}`}>GROUNDED NLP</div>
        </div>
        
        <div className={styles.modelMetadata}>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Algorithm</span>
            <span className={styles.metaValue}>Deterministic Intent Matching & Variable Injection</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Context Grounding</span>
            <span className={styles.metaValue}>Strict injection of real sensor telemetry and species target profiles</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Epistemic Grounding</span>
            <span className={styles.metaValue}>Labels every claim as measured_fact, mathematical_projection, or grower_advisory</span>
          </div>
        </div>

        <div>
          <span className="section-label">Limitations & Documentation</span>
          <ul className={styles.limitationsList}>
            <li>This is a deterministic logic engine parsing textual queries, NOT an external unverified LLM.</li>
            <li>Responses are grounded in actual measured values rather than hallucinated facts.</li>
          </ul>
        </div>
      </div>

    </div>
  );
}
