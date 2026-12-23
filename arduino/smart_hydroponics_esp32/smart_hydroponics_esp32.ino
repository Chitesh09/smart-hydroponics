/*
  Smart Hydroponics - ESP32 Sensor Telemetry & 16x2 I2C LCD Firmware
  Baud Rate: 115200
  Format: JSON Lines (newline-terminated JSON objects)
  Example: {"ph":6.20,"tds":850.0,"waterLevel":75,"distance":24.75}

  Single Source of Truth Guarantee:
  - pH, TDS, and Water Level are computed once per cycle on the ESP32.
  - The EXACT same variables are displayed on the 16x2 I2C LCD and sent
    over Serial JSON to the HydroSmart website.

  NOTE: If your local Arduino IDE sketch uses custom calibration constants
  (e.g., pH slope/offset, TDS factor, or tank empty/full distances), copy
  those exact values into the marked calibration section below before flashing.

  Wiring Diagram (HydroSmart ESP32 Hardware):

  1. Ultrasonic Sensor (HC-SR04):
     - VCC -> 5V
     - GND -> GND
     - TRIG -> GPIO 5 (Output)
     - ECHO -> GPIO 18 (Input)

  2. Analog pH Sensor:
     - VCC -> 5V
     - GND -> GND
     - Signal (PO) -> GPIO 34 (Analog ADC1_CH6)

  3. Analog TDS Sensor:
     - VCC -> 3.3V or 5V
     - GND -> GND
     - Signal -> GPIO 35 (Analog ADC1_CH7)

  4. 16x2 I2C LCD Display (Address 0x27):
     - VCC -> 5V
     - GND -> GND
     - SDA -> GPIO 21
     - SCL -> GPIO 22
*/

#include <Wire.h>
#include <LiquidCrystal_I2C.h>

// Pin Definitions
#define TRIG_PIN 5
#define ECHO_PIN 18
#define PH_PIN 34
#define TDS_PIN 35
#define I2C_SDA 21
#define I2C_SCL 22

// 16x2 I2C LCD at address 0x27
LiquidCrystal_I2C lcd(0x27, 16, 2);

// --- Physical & Calibration Configuration ---
// Verify these match your physical tank and probe calibration before flashing.
const float TANK_EMPTY_DISTANCE = 60.0; // Distance in cm when reservoir is empty
const float TANK_FULL_DISTANCE = 13.0;  // Distance in cm when reservoir is full

// Ultrasonic timeout (~30ms corresponds to ~500cm max round-trip)
const unsigned long ULTRASONIC_TIMEOUT_US = 30000;

void setup() {
  // Initialize Serial communication at 115200 baud
  Serial.begin(115200);
  while (!Serial) {
    ; // Wait for Serial to initialize (required for some USB interfaces)
  }

  // Configure ultrasonic pin modes
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);

  // Set ADC attenuation to 11dB (allows reading voltages up to ~3.1-3.3V on ESP32)
  analogSetPinAttenuation(PH_PIN, ADC_11db);
  analogSetPinAttenuation(TDS_PIN, ADC_11db);

  // Initialize I2C bus and 16x2 LCD
  Wire.begin(I2C_SDA, I2C_SCL);
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("HydroSmart ESP32");
  lcd.setCursor(0, 1);
  lcd.print("Initializing... ");
  delay(1000);
  lcd.clear();
}

void loop() {
  // 1. READ ULTRASONIC SENSOR (DISTANCE & WATER LEVEL %)
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  unsigned long duration = pulseIn(ECHO_PIN, HIGH, ULTRASONIC_TIMEOUT_US);
  bool hasValidDistance = (duration > 0);
  float distance = 0.0;
  int waterLevel = 0;

  if (hasValidDistance) {
    // Calculate distance in cm (Speed of sound = 343 m/s = 0.0343 cm/us)
    distance = (float)duration * 0.0343 / 2.0;

    // Calculate water level percentage
    if (distance <= TANK_FULL_DISTANCE) {
      waterLevel = 100;
    } else if (distance >= TANK_EMPTY_DISTANCE) {
      waterLevel = 0;
    } else {
      waterLevel = (int)(((TANK_EMPTY_DISTANCE - distance) * 100.0) / (TANK_EMPTY_DISTANCE - TANK_FULL_DISTANCE));
    }
  }

  // 2. READ ANALOG pH SENSOR
  int phRawValues[10];
  int temp;

  // Sample 10 readings for stability
  for (int i = 0; i < 10; i++) {
    phRawValues[i] = analogRead(PH_PIN);
    delay(20);
  }

  // Sort values to filter noise (trimmed mean filtering)
  for (int i = 0; i < 9; i++) {
    for (int j = i + 1; j < 10; j++) {
      if (phRawValues[i] > phRawValues[j]) {
        temp = phRawValues[i];
        phRawValues[i] = phRawValues[j];
        phRawValues[j] = temp;
      }
    }
  }

  // Average middle 6 readings
  long phRawAvg = 0;
  for (int i = 2; i < 8; i++) {
    phRawAvg += phRawValues[i];
  }

  // ESP32 ADC is 12-bit (0-4095) with a 3.3V reference
  float phVoltage = ((float)phRawAvg / 6.0) * 3.3 / 4095.0;
  // Default conversion formula preserved from repository template.
  // Replace with your calibrated slope/offset if different in your bench sketch.
  float phValue = 3.5 * phVoltage;
  if (phValue > 14.0) phValue = 14.0;
  if (phValue < 0.0) phValue = 0.0;

  // 3. READ ANALOG TDS SENSOR
  int tdsRawValues[10];

  // Sample 10 readings for stability
  for (int i = 0; i < 10; i++) {
    tdsRawValues[i] = analogRead(TDS_PIN);
    delay(20);
  }

  // Sort values
  for (int i = 0; i < 9; i++) {
    for (int j = i + 1; j < 10; j++) {
      if (tdsRawValues[i] > tdsRawValues[j]) {
        temp = tdsRawValues[i];
        tdsRawValues[i] = tdsRawValues[j];
        tdsRawValues[j] = temp;
      }
    }
  }

  // Average middle 6 readings
  long tdsRawAvg = 0;
  for (int i = 2; i < 8; i++) {
    tdsRawAvg += tdsRawValues[i];
  }

  float tdsVoltage = ((float)tdsRawAvg / 6.0) * 3.3 / 4095.0;
  // Convert voltage to TDS value (PPM) at standard 25C (no DS18B20 installed)
  float compensationCoefficient = 1.0;
  float compensativeVoltage = tdsVoltage / compensationCoefficient;
  float tdsValue = (133.33 * compensativeVoltage * compensativeVoltage * compensativeVoltage
                    - 255.86 * compensativeVoltage * compensativeVoltage
                    + 857.39 * compensativeVoltage) * 0.5;
  if (tdsValue < 0) tdsValue = 0;

  // 4. DISPLAY EXACT VALUES ON 16x2 I2C LCD
  // Line 1: pH and TDS   -> e.g. "pH:6.20 TDS:850 "
  // Line 2: Water Level  -> e.g. "WL:75%  24.8cm  "
  lcd.setCursor(0, 0);
  lcd.print("pH:");
  lcd.print(phValue, 2);
  lcd.print(" TDS:");
  lcd.print(tdsValue, 0);
  lcd.print("   ");

  lcd.setCursor(0, 1);
  if (hasValidDistance) {
    lcd.print("WL:");
    lcd.print(waterLevel);
    lcd.print("% ");
    lcd.print(distance, 1);
    lcd.print("cm    ");
  } else {
    lcd.print("WL:ERR (No Echo)");
  }

  // 5. PRINT THE EXACT SAME VALUES AS JSON LINES TO SERIAL INTERFACE
  // Format: {"ph":6.20,"tds":850.0,"waterLevel":75,"distance":24.75}
  Serial.print("{\"ph\":");
  Serial.print(phValue, 2);
  Serial.print(",\"tds\":");
  Serial.print(tdsValue, 1);
  if (hasValidDistance) {
    Serial.print(",\"waterLevel\":");
    Serial.print(waterLevel);
    Serial.print(",\"distance\":");
    Serial.print(distance, 2);
  }
  Serial.println("}"); // Newline '\n' terminates the JSON line

  // Wait 1 second before sending the next telemetry reading
  delay(1000);
}
