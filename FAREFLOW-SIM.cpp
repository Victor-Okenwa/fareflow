/*
 * FareFlow — Virtual ESP32 Payment Confirmation Beacon (Wokwi Firmware)
 * ----------------------------------------------------------------------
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
 * Supported Serial Commands (115200 baud, newline-terminated):
 *   - CONFIRM|<VEHICLE_CODE>|<AMOUNT>|<RECEIPT_REF>
 *       Example: CONFIRM|KK-482KK|NGN 200.00|FF-1A2B3C
 *   - FAIL|<REASON>
 *       Example: FAIL|Payment not verified
 *   - PING
 *       Replies: PONG|FAREFLOW_BEACON_READY
 *
 * NOTE: BLE discovery is simulated inside the FareFlow web app because Wokwi
 * does not emulate ESP32 BLE radio advertising. Payment settlement runs on the
 * FareFlow server via Fiber Network RPC before emitting CONFIRM| payloads.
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

const unsigned long CONFIRM_DISPLAY_MS = 8000;
const unsigned long FAIL_DISPLAY_MS = 4000;

Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);

enum BeaconState {
  STATE_STANDBY = 0,
  STATE_CONFIRMED = 1,
  STATE_FAILED = 2
};

BeaconState currentState = STATE_STANDBY;
unsigned long stateEnteredAtMs = 0;

String activeVehicleCode = "READY";
String activeAmount = "";
String activeRef = "";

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
  display.setCursor(0, 20);
  display.println("READY");

  // Footer
  display.setTextSize(1);
  display.setCursor(0, 44);
  display.println("Waiting for verified");
  display.setCursor(0, 54);
  display.println("Fiber NGN fare...");

  display.display();
}

void renderConfirmedScreen(const String& vehicleCode, const String& amount, const String& ref) {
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
  display.setCursor(0, 19);
  display.println(amount);

  // Vehicle short code & receipt ref
  display.setTextSize(1);
  display.setCursor(0, 42);
  display.print("Vehicle: ");
  display.println(vehicleCode);

  display.setCursor(0, 54);
  display.print("Ref: ");
  display.println(ref);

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

    String code = (p1 != -1 && p2 != -1) ? line.substring(p1 + 1, p2) : "VEHICLE";
    String amount = (p2 != -1 && p3 != -1) ? line.substring(p2 + 1, p3) : (p2 != -1 ? line.substring(p2 + 1) : "PAID");
    String ref = (p3 != -1) ? line.substring(p3 + 1) : "VERIFIED";

    code.trim();
    amount.trim();
    ref.trim();

    activeVehicleCode = code;
    activeAmount = amount;
    activeRef = ref;

    currentState = STATE_CONFIRMED;
    stateEnteredAtMs = millis();

    digitalWrite(LED_PIN, HIGH);
    renderConfirmedScreen(activeVehicleCode, activeAmount, activeRef);
    playSuccessChime();

    Serial.print("ACK|CONFIRM|");
    Serial.print(activeVehicleCode);
    Serial.print("|");
    Serial.print(activeAmount);
    Serial.print("|");
    Serial.println(activeRef);
    return;
  }

  if (line.startsWith("FAIL|")) {
    String reason = line.substring(5);
    reason.trim();
    if (reason.length() == 0) reason = "Not confirmed";

    currentState = STATE_FAILED;
    stateEnteredAtMs = millis();

    digitalWrite(LED_PIN, LOW);
    renderFailedScreen(reason);
    playFailTone();

    Serial.print("ACK|FAIL|");
    Serial.println(reason);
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

  renderStandbyScreen();
  Serial.println("FAREFLOW_BEACON_READY|115200");
}

void loop() {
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
