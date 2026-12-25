#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <DHT.h>

#define I2C_SDA_PIN 21      // D21
#define I2C_SCL_PIN 22      // D22
#define DHT_PIN      4      // D4
#define DHT_TYPE     DHT11

#define SCREEN_W 128
#define SCREEN_H 64
#define OLED_RESET -1

Adafruit_SSD1306 oled(SCREEN_W, SCREEN_H, &Wire, OLED_RESET);
DHT dht(DHT_PIN, DHT_TYPE);

bool oledOK = false;
uint8_t oledAddr = 0x3C;
uint32_t lastRead = 0;
const uint32_t READ_INTERVAL = 2000;

bool i2cPing(uint8_t addr) {
  Wire.beginTransmission(addr);
  return (Wire.endTransmission() == 0);
}

void drawScreen(float t, float h, bool valid) {
  oled.clearDisplay();
  oled.setTextColor(SSD1306_WHITE);
  oled.setTextSize(1);
  oled.setCursor(0, 0);
  oled.print(F("ESP32 WEATHER STATION"));
  oled.drawFastHLine(0, 11, SCREEN_W, SSD1306_WHITE);

  if (valid) {
    oled.setTextSize(3);
    oled.setCursor(2, 20);
    oled.print(t, 1);
    int16_t cx = oled.getCursorX();
    int16_t cy = oled.getCursorY();
    oled.drawCircle(cx + 5, cy + 5, 3, SSD1306_WHITE);  // 度符号
    oled.setCursor(cx + 13, cy);
    oled.print('C');

    oled.setTextSize(2);
    oled.setCursor(2, 48);
    oled.print(F("RH "));
    oled.print(h, 0);
    oled.print(F(" %"));
  } else {
    oled.setTextSize(2);
    oled.setCursor(2, 22);
    oled.println(F("DHT11"));
    oled.setCursor(2, 44);
    oled.println(F("read error"));
  }
  oled.display();
}

void setup() {
  Serial.begin(115200);
  delay(300);

  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
  Wire.setClock(100000);

  if (!i2cPing(0x3C) && i2cPing(0x3D)) oledAddr = 0x3D;
  if (!i2cPing(oledAddr)) {
    Serial.println(F("未找到 OLED，检查 SDA->D21, SCL->D22, VCC->3V3, GND->GND"));
  }

  if (oled.begin(SSD1306_SWITCHCAPVCC, oledAddr)) {
    oledOK = true;
    oled.clearDisplay();
    oled.setTextColor(SSD1306_WHITE);
    oled.setTextSize(1);
    oled.setCursor(0, 0);
    oled.print(F("ESP32 + DHT11"));
    oled.setCursor(0, 14);
    oled.print(F("OLED 0x"));
    oled.print(oledAddr, HEX);
    oled.display();
  }

  dht.begin();
  delay(1500);            // DHT11 上电稳定
}

void loop() {
  if (millis() - lastRead < READ_INTERVAL) return;
  lastRead = millis();

  float h = dht.readHumidity();
  float t = dht.readTemperature();

  bool ok = !isnan(t) && !isnan(h) &&
            t > -10.0f && t < 60.0f &&
            h >= 0.0f  && h <= 100.0f;

  if (!ok) {
    Serial.println(F("[DHT11] 读取失败，检查 DATA->GPIO4、3V3 供电和上拉电阻"));
    if (oledOK) drawScreen(0, 0, false);
    return;
  }

  Serial.printf("温度 %.1f C   湿度 %.1f %%\n", t, h);
  if (oledOK) drawScreen(t, h, true);
}
