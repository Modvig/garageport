#include <Arduino.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>

#ifndef WIFI_SSID
#error "WIFI_SSID missing. Copy .env.example to .env and rebuild."
#endif

static const uint32_t WIFI_RETRY_MS = 5000;
static const uint32_t POLL_INTERVAL_MS = 1000;
static const uint32_t PULSE_MS = 400;
static const uint32_t PULSE_COOLDOWN_MS = 60000;

static uint32_t lastPollAt = 0;
static uint32_t lastPulseAt = 0;
static String lastCommandId;

static void setRelay(bool closed) {
  const bool activeLow = RELAY_ACTIVE_LOW == 1;
  const int level = closed ? (activeLow ? LOW : HIGH) : (activeLow ? HIGH : LOW);
  digitalWrite(RELAY_PIN, level);
}

static void holdRelayOpen() {
  pinMode(RELAY_PIN, OUTPUT);
  setRelay(false);
}

static bool wifiReady() {
  return WiFi.status() == WL_CONNECTED;
}

static void connectWifi() {
  if (wifiReady()) {
    return;
  }
  Serial.printf("WiFi: connecting to %s\n", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  const uint32_t start = millis();
  while (!wifiReady() && millis() - start < 15000) {
    delay(250);
  }
  if (wifiReady()) {
    Serial.printf("WiFi: connected, IP %s\n", WiFi.localIP().toString().c_str());
  } else {
    Serial.println("WiFi: connection failed");
  }
}

static bool tlsClient(WiFiClientSecure &client) {
  client.useBuiltinCACertBundle();
  client.setTimeout(8);
  return true;
}

static int requestJson(const char *method, const String &url, const String &body, String &response) {
  WiFiClientSecure client;
  tlsClient(client);

  HTTPClient http;
  if (!http.begin(client, url)) {
    Serial.println("HTTP: begin failed");
    return -1;
  }
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("User-Agent", "GaragePort-ESP32");
  http.setTimeout(8000);

  int status = -1;
  if (strcmp(method, "GET") == 0) {
    status = http.GET();
  } else {
    status = http.POST(body);
  }
  response = http.getString();
  http.end();
  return status;
}

static void ackCommand(const String &commandId, bool ok, const char *error) {
  JsonDocument doc;
  doc["commandId"] = commandId;
  doc["ok"] = ok;
  doc["dryRun"] = DRY_RUN == 1;
  if (error != nullptr) {
    doc["error"] = error;
  }
  String body;
  serializeJson(doc, body);

  String response;
  const int status = requestJson("POST", String(WORKER_URL) + "/device/ack", body, response);
  Serial.printf("ACK: status=%d body=%s\n", status, response.c_str());
}

static void pulseRelay(const String &commandId) {
  if (commandId == lastCommandId) {
    Serial.println("Pulse: duplicate command ignored");
    ackCommand(commandId, true, nullptr);
    return;
  }
  if (lastPulseAt != 0 && millis() - lastPulseAt < PULSE_COOLDOWN_MS) {
    Serial.println("Pulse: cooldown active");
    ackCommand(commandId, false, "cooldown");
    return;
  }

  lastCommandId = commandId;
  lastPulseAt = millis();

  if (DRY_RUN == 1) {
    Serial.printf("Pulse: DRY RUN for command %s\n", commandId.c_str());
    ackCommand(commandId, true, nullptr);
    return;
  }

  Serial.printf("Pulse: closing relay for %lu ms\n", static_cast<unsigned long>(PULSE_MS));
  setRelay(true);
  delay(PULSE_MS);
  setRelay(false);
  ackCommand(commandId, true, nullptr);
}

static void pollWorker() {
  String response;
  const int status = requestJson("GET", String(WORKER_URL) + "/device/poll", "", response);
  if (status != 200) {
    Serial.printf("Poll: status=%d body=%s\n", status, response.c_str());
    return;
  }

  JsonDocument doc;
  const DeserializationError error = deserializeJson(doc, response);
  if (error) {
    Serial.printf("Poll: JSON error %s\n", error.c_str());
    return;
  }

  if (doc["command"].isNull()) {
    return;
  }

  const char *commandId = doc["command"]["id"] | "";
  const char *action = doc["command"]["action"] | "";
  if (strlen(commandId) == 0 || strcmp(action, "pulse") != 0) {
    Serial.println("Poll: ignored unknown command");
    return;
  }

  pulseRelay(String(commandId));
}

void setup() {
  holdRelayOpen();
  Serial.begin(115200);
  delay(200);
  Serial.println();
  Serial.println("GaragePort ESP32 starting");
  Serial.printf("DRY_RUN=%d RELAY_PIN=%d\n", DRY_RUN, RELAY_PIN);
  connectWifi();
}

void loop() {
  if (!wifiReady()) {
    connectWifi();
    delay(WIFI_RETRY_MS);
    return;
  }

  if (millis() - lastPollAt >= POLL_INTERVAL_MS) {
    lastPollAt = millis();
    pollWorker();
  }
}
