'use client';

// ============================================================
// HydroSmart — ESP32 Station Hardware Gateway Component
// Production Web Serial (115200 Baud) Connection & Telemetry Interface
// ============================================================

import React, { useState, useEffect } from 'react';
import { useESP32Serial } from '@/lib/esp32/ESP32SerialContext';
import { usePlantIntelligence } from '@/lib/intelligence/PlantIntelligenceContext';
import styles from './ESP32Connection.module.css';

export default function ESP32Connection() {
  const {
    supported,
    mode,
    connectionState,
    isStale,
    latestReading,
    lastUpdateTime,
    error,
    hasAuthorizedPort,
    connect,
    reconnect,
    disconnect,
    setMode,
    packetsReceived,
    validPacketsReceived,
    packetsCorrupted,
    lastPacketValid,
    lastPacketError,
  } = useESP32Serial();

  const { language } = usePlantIntelligence();
  const isKn = language === 'kn';

  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const secondsAgo = lastUpdateTime ? Math.max(0, Math.floor((now - lastUpdateTime) / 1000)) : null;

  // Handle unsupported browsers (Firefox, Safari, non-Chromium)
  if (!supported) {
    return (
      <div className={styles.stationCard}>
        <div className={styles.stationHeader}>
          <div className={styles.headerLeft}>
            <span className={styles.categoryLabel}>HARDWARE GATEWAY · USB SERIAL</span>
            <h3 className={styles.stationTitle}>ESP32 STATION</h3>
          </div>
          <div className={styles.headerRight}>
            <span className={`${styles.statusPill} ${styles.statusUnsupported}`}>
              <span className={styles.statusDot} />
              <span>{isKn ? 'ಬ್ರೌಸರ್ ಬೆಂಬಲವಿಲ್ಲ' : 'WEB SERIAL UNSUPPORTED'}</span>
            </span>
          </div>
        </div>

        <div className={styles.divider} />

        <div className={styles.unsupportedBody}>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {isKn
              ? 'ನಿಮ್ಮ ವೆಬ್ ಬ್ರೌಸರ್ ನೇರ USB ಸೀರಿಯಲ್ ಸಂಪರ್ಕವನ್ನು ಬೆಂಬಲಿಸುವುದಿಲ್ಲ. ನೈಜ ESP32 ಹಾರ್ಡ್‌ವೇರ್ ಸಂಪರ್ಕಿಸಲು ದಯವಿಟ್ಟು Google Chrome, Microsoft Edge ಅಥವಾ Chromium ಆಧಾರಿತ ಬ್ರೌಸರ್ ಬಳಸಿ.'
              : 'Your browser does not support the Web Serial API for direct USB communication. Please open HydroSmart in Google Chrome, Microsoft Edge, or a Chromium-based browser to connect real ESP32 hardware.'}
          </p>
          <div style={{ marginTop: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className={styles.paramLabel}>{isKn ? 'ಪ್ರಸ್ತುತ ಮೋಡ್' : 'Active Mode'}: </span>
            <span className={styles.paramValue} style={{ color: 'var(--color-warning)' }}>
              {isKn ? 'ಸಿಮ್ಯುಲೇಶನ್ ಫಾಲ್‌ಬ್ಯಾಕ್' : 'Simulation Fallback'}
            </span>
          </div>
        </div>
      </div>
    );
  }

  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting';
  const isError = connectionState === 'error';

  // Determine Telemetry Health State
  const hasValidRealData = isConnected && validPacketsReceived > 0;
  const hasInvalidPacketsOnly = isConnected && packetsReceived > 0 && validPacketsReceived === 0;

  // Sensor Channel Values
  const phVal = latestReading?.ph;
  const tdsVal = latestReading?.tds;
  const wlVal = latestReading?.waterLevel;
  const distVal = latestReading?.distance;

  const formatMetric = (val: number | undefined, maxDecimals: number): string => {
    if (val === undefined || !Number.isFinite(val)) return '--';
    return Number.isInteger(val) ? String(val) : val.toFixed(maxDecimals);
  };

  return (
    <div className={styles.stationCard}>
      {/* 1. Header & Live Connection Badge */}
      <div className={styles.stationHeader}>
        <div className={styles.headerLeft}>
          <span className={styles.categoryLabel}>HARDWARE GATEWAY · 115200 BAUD</span>
          <h3 className={styles.stationTitle}>ESP32 STATION</h3>
        </div>

        <div className={styles.headerRight}>
          <span
            className={`${styles.statusPill} ${
              isConnected
                ? (isStale ? styles.statusStale : styles.statusConnected)
                : isConnecting
                ? styles.statusConnecting
                : isError
                ? styles.statusError
                : styles.statusDisconnected
            }`}
          >
            <span className={styles.statusDot} />
            <span>
              {isConnected
                ? (isStale ? (isKn ? 'ಡೇಟಾ ವಿಳಂಬ' : 'STALE TELEMETRY') : (isKn ? 'ಸಂಪರ್ಕಗೊಂಡಿದೆ' : 'CONNECTED'))
                : isConnecting
                ? (isKn ? 'ಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ...' : 'CONNECTING...')
                : isError
                ? (isKn ? 'ದೋಷ' : 'ERROR')
                : (isKn ? 'ಸಂಪರ್ಕ ಕಡಿತಗೊಂಡಿದೆ' : 'DISCONNECTED')}
            </span>
          </span>
        </div>
      </div>

      <div className={styles.divider} />

      {/* 2. Technical Metadata Grid */}
      <div className={styles.paramsGrid}>
        {/* Connection State */}
        <div className={styles.paramItem}>
          <span className={styles.paramLabel}>ESP32 Hardware</span>
          <span
            className={`${styles.paramValue} ${
              isConnected
                ? (isStale ? styles.textAmber : styles.textGreen)
                : isError
                ? styles.textRed
                : isConnecting
                ? styles.textAmber
                : styles.textMuted
            }`}
          >
            {isConnected ? (isStale ? 'STALE LINK' : 'CONNECTED') : connectionState.toUpperCase()}
          </span>
        </div>

        {/* Source Identity */}
        <div className={styles.paramItem}>
          <span className={styles.paramLabel}>Data Source</span>
          <span
            className={`${styles.paramValue} ${
              isConnected ? styles.textGreen : mode === 'real' ? styles.textMuted : styles.textChampagne
            }`}
          >
            {isConnected ? 'LIVE ESP32' : mode === 'real' ? 'REAL (DISCONNECTED)' : 'SIMULATION'}
          </span>
        </div>

        {/* Baud Rate */}
        <div className={styles.paramItem}>
          <span className={styles.paramLabel}>Baud Rate</span>
          <span className={styles.paramValue}>115200 8-N-1</span>
        </div>

        {/* Telemetry Stream Quality */}
        <div className={styles.paramItem}>
          <span className={styles.paramLabel}>Telemetry Stream</span>
          <span
            className={`${styles.paramValue} ${
              hasValidRealData && !isStale
                ? styles.textGreen
                : hasInvalidPacketsOnly
                ? styles.textRed
                : isConnected && isStale
                ? styles.textAmber
                : mode === 'real'
                ? styles.textMuted
                : styles.textChampagne
            }`}
          >
            {isConnected
              ? hasInvalidPacketsOnly
                ? 'INVALID / NO VALID DATA'
                : hasValidRealData
                ? isStale
                  ? 'STALE PACKETS'
                  : 'LIVE TELEMETRY'
                : 'AWAITING PACKETS'
              : mode === 'real'
              ? 'OFFLINE'
              : 'SIMULATED FALLBACK'}
          </span>
        </div>

        {/* Packet Activity / Latency */}
        <div className={styles.paramItem}>
          <span className={styles.paramLabel}>Packet Feed</span>
          <span className={styles.paramValue}>
            {isConnected
              ? `${validPacketsReceived} ok / ${packetsCorrupted} err (${packetsReceived} tot)`
              : secondsAgo !== null
              ? `${secondsAgo}s ago`
              : 'No packets'}
            {lastPacketValid !== null && (
              <span style={{ fontSize: '9px', marginLeft: '4px', color: lastPacketValid ? 'var(--color-green)' : 'var(--color-danger)' }}>
                {lastPacketValid ? '✓' : '✗'}
              </span>
            )}
          </span>
        </div>
      </div>

      <div className={styles.divider} />

      {/* 3. Available Sensor Channels */}
      <div className={styles.channelsSection}>
        <div className={styles.channelsTitle}>
          <span>SUPPORTED SENSOR CHANNELS (ESP32)</span>
        </div>

        <div className={styles.channelsList}>
          {/* Channel 1: pH Sensor */}
          <div className={styles.channelRow}>
            <div className={styles.channelMeta}>
              <span className={styles.channelName}>pH Acidity Sensor</span>
              <span className={styles.channelDesc}>Analog ADC GPIO 34 · Glass Electrode</span>
            </div>
            <div className={styles.channelStatus}>
              {isConnected ? (
                hasValidRealData && phVal !== undefined ? (
                  <span className={styles.channelBadgeLive}>
                    {phVal.toFixed(2)} pH · LIVE ESP32
                  </span>
                ) : (
                  <span className={styles.channelBadgeSim} style={{ color: 'var(--color-warning)' }}>
                    {hasInvalidPacketsOnly ? 'INVALID DATA' : 'AWAITING DATA'}
                  </span>
                )
              ) : mode === 'simulation' ? (
                <span className={styles.channelBadgeSim}>
                  {phVal !== undefined ? `${phVal.toFixed(2)} pH` : '--'} · SIMULATED
                </span>
              ) : (
                <span className={styles.channelBadgeSim} style={{ color: 'var(--text-muted)' }}>
                  DISCONNECTED
                </span>
              )}
            </div>
          </div>

          {/* Channel 2: TDS Sensor */}
          <div className={styles.channelRow}>
            <div className={styles.channelMeta}>
              <span className={styles.channelName}>TDS Mineral Concentration</span>
              <span className={styles.channelDesc}>Analog ADC GPIO 35 · Electrical Conductivity</span>
            </div>
            <div className={styles.channelStatus}>
              {isConnected ? (
                hasValidRealData && tdsVal !== undefined ? (
                  <span className={styles.channelBadgeLive}>
                    {formatMetric(tdsVal, 1)} PPM · LIVE ESP32
                  </span>
                ) : (
                  <span className={styles.channelBadgeSim} style={{ color: 'var(--color-warning)' }}>
                    {hasInvalidPacketsOnly ? 'INVALID DATA' : 'AWAITING DATA'}
                  </span>
                )
              ) : mode === 'simulation' ? (
                <span className={styles.channelBadgeSim}>
                  {tdsVal !== undefined ? `${formatMetric(tdsVal, 1)} PPM` : '--'} · SIMULATED
                </span>
              ) : (
                <span className={styles.channelBadgeSim} style={{ color: 'var(--text-muted)' }}>
                  DISCONNECTED
                </span>
              )}
            </div>
          </div>

          {/* Channel 3: HC-SR04 Ultrasonic Water Level Sensor */}
          <div className={styles.channelRow}>
            <div className={styles.channelMeta}>
              <span className={styles.channelName}>Water Level & Ultrasonic Air Gap</span>
              <span className={styles.channelDesc}>HC-SR04 TRIG: GPIO 5 · ECHO: GPIO 18</span>
            </div>
            <div className={styles.channelStatus}>
              {isConnected ? (
                hasValidRealData && wlVal !== undefined ? (
                  <span className={styles.channelBadgeLive}>
                    {formatMetric(wlVal, 1)}%{distVal !== undefined && Number.isFinite(distVal) ? ` (${distVal.toFixed(1)} cm)` : ''} · LIVE ESP32
                  </span>
                ) : (
                  <span className={styles.channelBadgeSim} style={{ color: 'var(--color-warning)' }}>
                    {hasInvalidPacketsOnly ? 'INVALID DATA' : 'AWAITING DATA'}
                  </span>
                )
              ) : mode === 'simulation' ? (
                <span className={styles.channelBadgeSim}>
                  {wlVal !== undefined ? `${formatMetric(wlVal, 1)}%` : '--'}{distVal !== undefined && Number.isFinite(distVal) ? ` (${distVal.toFixed(1)} cm)` : ''} · SIMULATED
                </span>
              ) : (
                <span className={styles.channelBadgeSim} style={{ color: 'var(--text-muted)' }}>
                  DISCONNECTED
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Error & Diagnostic Advice Banner */}
      {(isError || error || hasInvalidPacketsOnly) && (
        <div className={styles.errorBanner}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
            <span style={{ color: 'var(--color-danger)', fontWeight: 800, fontSize: '15px' }}>!</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: '12.5px', color: 'var(--color-danger)' }}>
                {hasInvalidPacketsOnly
                  ? 'Telemetry Packets Malformed / Invalid'
                  : 'Serial Connection Issue'}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                {hasInvalidPacketsOnly
                  ? (lastPacketError || 'Incoming data cannot be parsed. Verify baud rate is 115200 and format is newline-delimited JSON.')
                  : (error || 'The serial COM port could not be opened.')}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Recovery Action: Close Arduino IDE Serial Monitor, PuTTY, or other terminal applications holding the COM port, verify USB cable is connected, then retry.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. Primary Action Row */}
      <div className={styles.actionsRow}>
        {isConnected ? (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={disconnect}
              style={{
                fontSize: '12.5px',
                padding: '8px 20px',
                fontWeight: 700,
                color: 'var(--color-red, #EF4444)',
                border: '1px solid var(--color-red, #EF4444)',
              }}
            >
              [ DISCONNECT ]
            </button>

            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
              Connected via Web Serial at 115200 baud
            </span>
          </div>
        ) : isConnecting ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled
            style={{ fontSize: '12.5px', padding: '8px 20px', opacity: 0.75, fontWeight: 700 }}
          >
            CONNECTING TO ESP32...
          </button>
        ) : (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            {/* Primary Connect Button */}
            <button
              type="button"
              className="btn btn-primary"
              onClick={connect}
              style={{
                fontSize: '13px',
                padding: '9px 24px',
                fontWeight: 800,
                letterSpacing: '0.04em',
                background: 'var(--color-champagne, #F8E7C9)',
                color: 'var(--color-emerald-ink, #064E3B)',
                border: '1px solid #E8DFD5',
                cursor: 'pointer',
              }}
            >
              [ CONNECT ESP32 ]
            </button>

            {/* Reconnect Previous Port Button */}
            {hasAuthorizedPort && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={reconnect}
                style={{ fontSize: '12px', padding: '8px 16px' }}
              >
                Reconnect Previous Port
              </button>
            )}

            {/* Simulation Toggle Option */}
            {mode === 'real' ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setMode('simulation')}
                style={{ fontSize: '11.5px', padding: '6px 12px', color: 'var(--text-muted)' }}
              >
                Use Simulation Fallback
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setMode('real')}
                style={{ fontSize: '11.5px', padding: '6px 12px', color: 'var(--color-teal)' }}
              >
                Switch to Real Hardware Mode
              </button>
            )}
          </div>
        )}

        <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
          {isConnected
            ? 'USB CDC Link @ 115200 Baud'
            : mode === 'real'
            ? 'Real Hardware Mode (Awaiting serial pairing)'
            : 'Virtual Simulation Engine Active'}
        </div>
      </div>
    </div>
  );
}
