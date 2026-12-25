#include <BLEDevice.h>
#include <BLE2902.h>
#include <DHT.h>

DHT dht(4, DHT11);
BLECharacteristic *temperature;
BLECharacteristic *humidity;

class WeatherServerCallbacks : public BLEServerCallbacks {
  void onDisconnect(BLEServer *server) override {
    server->startAdvertising();
  }
};

void setup() {
  dht.begin();
  BLEDevice::init("ESP32 Weather Station");
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new WeatherServerCallbacks());
  BLEService *service = server->createService(BLEUUID((uint16_t)0x181A));
  const uint32_t properties = BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY;
  temperature = service->createCharacteristic(BLEUUID((uint16_t)0x2A6E), properties);
  humidity = service->createCharacteristic(BLEUUID((uint16_t)0x2A6F), properties);
  temperature->addDescriptor(new BLE2902());
  humidity->addDescriptor(new BLE2902());
  service->start();
  BLEAdvertising *advertising = BLEDevice::getAdvertising();
  advertising->addServiceUUID(BLEUUID((uint16_t)0x181A));
  advertising->start();
}

void writeReading(BLECharacteristic *characteristic, uint16_t value) {
  uint8_t bytes[] = { static_cast<uint8_t>(value), static_cast<uint8_t>(value >> 8) };
  characteristic->setValue(bytes, sizeof(bytes));
  characteristic->notify();
}

void loop() {
  const float t = dht.readTemperature();
  const float h = dht.readHumidity();
  if (!isnan(t) && !isnan(h)) {
    writeReading(temperature, static_cast<int16_t>(lroundf(t * 100)));
    writeReading(humidity, static_cast<uint16_t>(lroundf(h * 100)));
  }
  delay(2000);
}
