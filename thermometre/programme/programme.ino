/* Thermomètre d'Ebi : ESP32 + sonde étanche DS18B20.
   Branchement : rouge sur 3V3, noir sur GND, signal sur D4.
   Une mesure par minute, envoyée à la sauvegarde d'Ebi. Le code secret et le Wi-Fi ne sont enregistrés que dans la carte.
   Garder le bouton BOOT appuyé 5 secondes, carte allumée : tout oublier et recommencer le réglage. */
#include <WiFi.h>
#include <WiFiManager.h>
#include <NetworkClientSecure.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <esp_task_wdt.h>
#include "racines.h"

const char *VERSION = "1.0.0";
const char *ADRESSE = "https://uvocjuqxsgweucitnomg.supabase.co/rest/v1/rpc/probe_push";
const char *CLE_PUBLIQUE = "sb_publishable_lL_MUW7wypEH5mq6fy_jmQ_ibSnYioW"; // publique par nature, comme dans l'appli
const int SONDE = 4, LED = 2, BOUTON = 0;
const unsigned long PAUSE = 60000;

OneWire fil(SONDE);
DallasTemperature sonde(&fil);
Preferences memoire;
String code;
unsigned long dernier = 0, appui = 0, perdu = 0;
bool premier = true;

void clignote(int n, int ms) { for (int i = 0; i < n; i++) { digitalWrite(LED, HIGH); delay(ms); digitalWrite(LED, LOW); delay(ms); } }

String propre(const char *s) { // le code sans tirets ni espaces
  String o; for (; *s; s++) if (isalnum((unsigned char)*s)) o += (char)toupper((unsigned char)*s); return o;
}

// trois lectures, on garde celle du milieu ; NAN si la sonde ne répond pas
float mesure() {
  float v[3]; int n = 0;
  for (int essai = 0; essai < 6 && n < 3; essai++) {
    sonde.requestTemperatures();
    float t = sonde.getTempCByIndex(0);
    if (t == DEVICE_DISCONNECTED_C) { sonde.begin(); delay(200); continue; }
    if (t > 84.9 || t < -20) { delay(200); continue; } // 85 : valeur de démarrage, pas une mesure
    v[n++] = t;
  }
  if (n < 3) return NAN;
  float lo = min(v[0], min(v[1], v[2])), hi = max(v[0], max(v[1], v[2]));
  return v[0] + v[1] + v[2] - lo - hi;
}

// 1 : reçu, 0 : pas de réseau, -1 : code refusé
int envoie(float t) {
  NetworkClientSecure tls; tls.setCACert(RACINES); tls.setHandshakeTimeout(15);
  HTTPClient web; web.setConnectTimeout(10000); web.setTimeout(10000);
  if (!web.begin(tls, ADRESSE)) return 0;
  web.addHeader("Content-Type", "application/json");
  web.addHeader("apikey", CLE_PUBLIQUE);
  String corps = "{\"p_key\":\"" + code + "\",\"p_c\":" + (isnan(t) ? String("null") : String(t, 2)) + "}";
  int r = web.POST(corps);
  String dit = r > 0 ? web.getString() : "";
  web.end();
  Serial.printf("[ebi] envoi : %d %s\n", r, dit.c_str());
  if (r != 200) return 0;
  return dit.indexOf("true") >= 0 ? 1 : -1;
}

void oublie() {
  Serial.println("[ebi] remise à zéro");
  clignote(10, 60);
  memoire.clear(); WiFiManager wm; wm.resetSettings(); delay(300); ESP.restart();
}

void reglage(bool force) {
  esp_task_wdt_delete(NULL); // la page de réglage peut rester ouverte longtemps
  digitalWrite(LED, HIGH);
  WiFiManager wm;
  WiFiManagerParameter champ("code", "Code du thermomètre (dans Ebi)", code.c_str(), 20, "autocapitalize=\"characters\" autocomplete=\"off\"");
  bool garde = false;
  wm.addParameter(&champ);
  wm.setTitle("Ebi");
  wm.setShowInfoUpdate(false);
  const char *menu[] = {"wifi"};
  wm.setMenu(menu, 1);
  wm.setBreakAfterConfig(true);
  wm.setSaveConfigCallback([&garde]() { garde = true; });
  wm.setConnectTimeout(25);
  wm.setConnectRetries(3);
  wm.setConfigPortalTimeout(300); // puis on réessaie : une box qui redémarre ne bloque pas la carte
  bool ok = force ? wm.startConfigPortal("Ebi-Thermo") : wm.autoConnect("Ebi-Thermo");
  if (garde) { String c = propre(champ.getValue()); if (c.length() == 12) { code = c; memoire.putString("code", code); } }
  digitalWrite(LED, LOW);
  if (!ok) { Serial.println("[ebi] pas de Wi-Fi, on recommence"); delay(1000); ESP.restart(); }
  esp_task_wdt_add(NULL);
}

void setup() {
  Serial.begin(115200); delay(200);
  Serial.printf("\n[ebi] thermomètre %s\n", VERSION);
  pinMode(LED, OUTPUT); pinMode(BOUTON, INPUT_PULLUP);
  esp_task_wdt_config_t chien = {.timeout_ms = 90000, .idle_core_mask = 0, .trigger_panic = true};
  if (esp_task_wdt_reconfigure(&chien) != ESP_OK) esp_task_wdt_init(&chien); // carte bloquée : elle redémarre seule
  esp_task_wdt_add(NULL);
  sonde.begin(); sonde.setResolution(12);
  Serial.printf("[ebi] sondes trouvées : %d\n", sonde.getDeviceCount());
  memoire.begin("ebi", false); code = memoire.getString("code", "");
  WiFi.mode(WIFI_STA); WiFi.setHostname("ebi-thermo"); WiFi.setAutoReconnect(true);
  reglage(code.length() != 12);
  Serial.println("[ebi] Wi-Fi connecté");
}

void loop() {
  esp_task_wdt_reset();
  if (digitalRead(BOUTON) == LOW) { if (!appui) appui = millis(); else if (millis() - appui > 5000) oublie(); } else appui = 0;
  if (WiFi.status() != WL_CONNECTED) { // la box a redémarré : on attend, puis on relance la carte
    if (!perdu) perdu = millis(); else if (millis() - perdu > 600000) ESP.restart();
    delay(100); return;
  }
  perdu = 0;
  if (premier || millis() - dernier >= PAUSE) {
    premier = false; dernier = millis();
    if (code.length() != 12) { clignote(6, 120); reglage(true); return; }
    float t = mesure();
    Serial.printf("[ebi] %.2f °C\n", t);
    int r = envoie(t);
    if (r == 1 && !isnan(t)) clignote(1, 80); // un éclair : tout va bien
    else if (r == 1) clignote(2, 250);        // deux : la sonde ne répond pas
    else if (r == 0) clignote(3, 250);        // trois : pas de réseau
    else clignote(6, 120);                    // six : code refusé, refaire le réglage
  }
  delay(50);
}
