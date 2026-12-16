/*
 * FareFlow — Virtual ESP32 Payment Confirmation Beacon (Wokwi Demo Firmware)
 * ---------------------------------------------------------------------------
 * Target Wokwi Project: https://wokwi.com/projects/482391944466963457
 *
 * Wiring (matches diagram.json):
 *   - Board:  ESP32 DevKitC v4
 *   - OLED:   SSD1306 128x64 I2C (0x3C) -> SDA = GPIO 21, SCL = GPIO 22, VCC = 3V3, GND = GND
 *   - Buzzer: Piezo Buzzer               -> Signal = GPIO 26, GND = GND
 *   - LED:    Onboard Status LED         -> GPIO 2
 *
 * Libraries required (libraries.txt):
 *   - Adafruit SSD1306
 *   - Adafruit GFX Library
 *
 * Automated Hackathon Demo Sequence (runs automatically on Start Simulation):
 *   1. Boots into READY / Broadcasting state for KK-829 (ENU82932)
 *   2. After 5 seconds, simulates verified Fiber NGN payment:
 *        - Passenger: Samson Gbenga
 *        - Driver:    Victor Okenwa (KK-829 / ENU82932)
 *        - Amount:    NGN 500.00
 *      -> Updates OLED, sounds 3-tone chime on GPIO 26, lights LED for 8s,
 *         then returns to READY standby.
 *
 * Also supports Serial Monitor commands (115200 baud):
 *   - CONFIRM|<VEHICLE_CODE>|<AMOUNT>|<PAYER_OR_REF>
 *   - FAIL|<REASON>
 *   - PING
 */

#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
#define OLED_ADDRESS 0x3C

const int BUZZER_PIN = 26;
const int LED_PIN = 2; // ESP32 onboard LED

// Audible piezoelectric chime frequencies (Hz)
const int CHIME_TONE_1 = 1047; // C6
const int CHIME_TONE_2 = 1319; // E6
const int CHIME_TONE_3 = 1568; // G6
const int FAIL_TONE = 330;     // E4

const unsigned long DEMO_DELAY_MS = 5000;
const unsigned long CONFIRM_DISPLAY_MS = 8000;
const unsigned long FAIL_DISPLAY_MS = 4000;

// Demo vehicle & fare details
const char* DEMO_VEHICLE_CODE = "KK-829";
const char* DEMO_PLATE_NUMBER = "ENU82932";
const char* DEMO_PAYER_NAME   = "Samson Gbenga";
const char* DEMO_AMOUNT       = "NGN 500.00";

Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);

enum BeaconState {
  STATE_STANDBY = 0,
  STATE_CONFIRMED = 1,
  STATE_FAILED = 2
};

BeaconState currentState = STATE_STANDBY;
unsigned long stateEnteredAtMs = 0;
unsigned long bootAtMs = 0;
bool demoTriggered = false;

void renderStandbyScreen() {
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);

  // Header
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.println("FareFlow Beacon");
  display.drawLine(0, 11, 127, 11, SSD1306_WHITE);

  // Main state
  display.setTextSize(2);
  display.setCursor(0, 18);
  display.println("READY");

  // Broadcasting details
  display.setTextSize(1);
  display.setCursor(0, 40);
  display.print("Broadcasting: ");
  display.println(DEMO_VEHICLE_CODE);
  display.setCursor(0, 52);
  display.print("Plate: ");
  display.println(DEMO_PLATE_NUMBER);

  display.display();
}

void renderConfirmedScreen(const String& vehicleCode, const String& amount, const String& payerOrRef) {
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);

  // Inverted banner header
  display.fillRect(0, 0, 128, 13, SSD1306_WHITE);
  display.setTextColor(SSD1306_BLACK);
  display.setTextSize(1);
  display.setCursor(6, 3);
  display.println("FARE VERIFIED");

  // Main amount
  display.setTextColor(SSD1306_WHITE);
  display.setTextSize(2);
  display.setCursor(0, 18);
  display.println(amount);

  // Payer & Vehicle details
  display.setTextSize(1);
  display.setCursor(0, 40);
  display.print("From: ");
  display.println(payerOrRef);

  display.setCursor(0, 52);
  display.print("Veh: ");
  display.print(vehicleCode);
  display.print(" | ");
  display.println(DEMO_PLATE_NUMBER);

  display.display();
}

void renderFailedScreen(const String& reason) {
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);

  display.setTextSize(1);
  display.setCursor(0, 0);
  display.println("FareFlow Alert");
  display.drawLine(0, 11, 127, 11, SSD1306_WHITE);

  display.setTextSize(2);
  display.setCursor(0, 19);
  display.println("UNVERIFIED");

  display.setTextSize(1);
  display.setCursor(0, 46);
  display.println(reason.substring(0, 21));

  display.display();
}

void playSuccessChime() {
  tone(BUZZER_PIN, CHIME_TONE_1);
  delay(120);
  noTone(BUZZER_PIN);
  delay(20);

  tone(BUZZER_PIN, CHIME_TONE_2);
  delay(120);
  noTone(BUZZER_PIN);
  delay(20);

  tone(BUZZER_PIN, CHIME_TONE_3);
  delay(240);
  noTone(BUZZER_PIN);
}

void playFailTone() {
  tone(BUZZER_PIN, FAIL_TONE);
  delay(180);
  noTone(BUZZER_PIN);
  delay(40);

  tone(BUZZER_PIN, FAIL_TONE);
  delay(220);
  noTone(BUZZER_PIN);
}

void triggerConfirmed(const String& vehicleCode, const String& amount, const String& payerOrRef) {
  currentState = STATE_CONFIRMED;
  stateEnteredAtMs = millis();

  digitalWrite(LED_PIN, HIGH);
  renderConfirmedScreen(vehicleCode, amount, payerOrRef);
  playSuccessChime();

  Serial.print("ACK|CONFIRM|");
  Serial.print(vehicleCode);
  Serial.print("|");
  Serial.print(amount);
  Serial.print("|");
  Serial.println(payerOrRef);
}

void triggerFailed(const String& reason) {
  currentState = STATE_FAILED;
  stateEnteredAtMs = millis();

  digitalWrite(LED_PIN, LOW);
  renderFailedScreen(reason);
  playFailTone();

  Serial.print("ACK|FAIL|");
  Serial.println(reason);
}

void handleSerialCommand(String line) {
  line.trim();
  if (line.length() == 0) return;

  if (line.equalsIgnoreCase("PING")) {
    Serial.println("PONG|FAREFLOW_BEACON_READY");
    return;
  }

  if (line.startsWith("CONFIRM|")) {
    int p1 = line.indexOf('|');
    int p2 = line.indexOf('|', p1 + 1);
    int p3 = line.indexOf('|', p2 + 1);

    String code = (p1 != -1 && p2 != -1) ? line.substring(p1 + 1, p2) : DEMO_VEHICLE_CODE;
    String amount = (p2 != -1 && p3 != -1) ? line.substring(p2 + 1, p3) : (p2 != -1 ? line.substring(p2 + 1) : DEMO_AMOUNT);
    String payerOrRef = (p3 != -1) ? line.substring(p3 + 1) : DEMO_PAYER_NAME;

    code.trim();
    amount.trim();
    payerOrRef.trim();

    triggerConfirmed(code, amount, payerOrRef);
    return;
  }

  if (line.startsWith("FAIL|")) {
    String reason = line.substring(5);
    reason.trim();
    if (reason.length() == 0) reason = "Not confirmed";
    triggerFailed(reason);
    return;
  }

  Serial.print("ERR|UNKNOWN_CMD|");
  Serial.println(line);
}

void setup() {
  Serial.begin(115200);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  if (!display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDRESS)) {
    Serial.println("SSD1306 initialization failed!");
    for (;;) {
      delay(1000);
    }
  }

  bootAtMs = millis();
  renderStandbyScreen();
  Serial.println("FAREFLOW_BEACON_READY|KK-829|ENU82932");
}

void loop() {
  // Automated 5-second hackathon demo trigger: Samson Gbenga -> Victor Okenwa (KK-829)
  if (!demoTriggered && (millis() - bootAtMs >= DEMO_DELAY_MS)) {
    demoTriggered = true;
    triggerConfirmed(DEMO_VEHICLE_CODE, DEMO_AMOUNT, DEMO_PAYER_NAME);
  }

  if (Serial.available() > 0) {
    String incoming = Serial.readStringUntil('\n');
    handleSerialCommand(incoming);
  }

  unsigned long elapsed = millis() - stateEnteredAtMs;
  if (currentState == STATE_CONFIRMED && elapsed >= CONFIRM_DISPLAY_MS) {
    currentState = STATE_STANDBY;
    digitalWrite(LED_PIN, LOW);
    noTone(BUZZER_PIN);
    renderStandbyScreen();
  } else if (currentState == STATE_FAILED && elapsed >= FAIL_DISPLAY_MS) {
    currentState = STATE_STANDBY;
    digitalWrite(LED_PIN, LOW);
    noTone(BUZZER_PIN);
    renderStandbyScreen();
  }
}
