#include "WeatherStation.ino"

extern "C" void weather_boot() { setup(); }
extern "C" void weather_loop() { loop(); }
