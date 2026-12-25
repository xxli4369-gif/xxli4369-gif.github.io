#pragma once

using uint8_t = __UINT8_TYPE__;
using uint32_t = __UINT32_TYPE__;
using int16_t = __INT16_TYPE__;

#define F(text) text
constexpr int HEX = 16;
constexpr int DHT11 = 11;
constexpr int SSD1306_WHITE = 1;
constexpr int SSD1306_SWITCHCAPVCC = 2;

extern "C" {
#define WEATHER_IMPORT(name) __attribute__((import_module("env"), import_name(#name)))
WEATHER_IMPORT(weather_i2c_begin) void weather_i2c_begin(int sda, int scl);
WEATHER_IMPORT(weather_i2c_ack) int weather_i2c_ack(int address);
WEATHER_IMPORT(weather_delay) void weather_delay(uint32_t ms);
WEATHER_IMPORT(weather_millis) uint32_t weather_millis();
WEATHER_IMPORT(weather_sensor) float weather_sensor(int pin, int humidity);
WEATHER_IMPORT(weather_serial) void weather_serial(const char* text, int length);
WEATHER_IMPORT(weather_serial_values) void weather_serial_values(double temperature, double humidity);
WEATHER_IMPORT(weather_clear) void weather_clear();
WEATHER_IMPORT(weather_text) void weather_text(int x, int y, int size, const char* text, int length);
WEATHER_IMPORT(weather_line) void weather_line(int x, int y, int width);
WEATHER_IMPORT(weather_circle) void weather_circle(int x, int y, int radius);
WEATHER_IMPORT(weather_show) void weather_show(int address);
#undef WEATHER_IMPORT
}

inline bool isnan(float value) { return __builtin_isnan(value); }
inline uint32_t millis() { return weather_millis(); }
inline void delay(uint32_t duration) { weather_delay(duration); }

inline int textLength(const char* text) {
    int length = 0;
    while (text[length]) ++length;
    return length;
}

struct PreviewSerial {
    void begin(int) const {}
    void println(const char* text) const { weather_serial(text, textLength(text)); }
    void printf(const char*, double temperature, double humidity) const {
        weather_serial_values(temperature, humidity);
    }
};
inline PreviewSerial Serial;

struct TwoWire {
    int address = 0;
    void begin(int sda, int scl) const { weather_i2c_begin(sda, scl); }
    void setClock(uint32_t) const {}
    void beginTransmission(int nextAddress) { address = nextAddress; }
    int endTransmission() const { return weather_i2c_ack(address) ? 0 : 2; }
};
inline TwoWire Wire;

class DHT {
    int pin;
public:
    constexpr DHT(int inputPin, int) : pin(inputPin) {}
    void begin() const {}
    float readHumidity() const { return weather_sensor(pin, 1); }
    float readTemperature() const { return weather_sensor(pin, 0); }
};

class Adafruit_SSD1306 {
    int address = 0;
    int x = 0, y = 0, size = 1;
    void emit(const char* text, int length) {
        weather_text(x, y, size, text, length);
        x += length * size * 6;
    }
    void emitNumber(unsigned value, unsigned radix) {
        constexpr char digits[] = "0123456789ABCDEF";
        char buffer[16];
        int pos = sizeof(buffer);
        do {
            buffer[--pos] = digits[value % radix];
            value /= radix;
        } while (value);
        emit(buffer + pos, sizeof(buffer) - pos);
    }
public:
    constexpr Adafruit_SSD1306(int, int, TwoWire*, int) {}
    bool begin(int, int nextAddress) {
        address = nextAddress;
        return weather_i2c_ack(address) != 0;
    }
    void setTextColor(int) {}
    void setTextSize(int scale) { size = scale; }
    void setCursor(int nextX, int nextY) { x = nextX; y = nextY; }
    int16_t getCursorX() const { return x; }
    int16_t getCursorY() const { return y; }
    void clearDisplay() const { weather_clear(); }
    void drawFastHLine(int atX, int atY, int width, int) const { weather_line(atX, atY, width); }
    void drawCircle(int atX, int atY, int radius, int) const { weather_circle(atX, atY, radius); }
    void print(const char* text) { emit(text, textLength(text)); }
    void println(const char* text) {
        print(text);
        x = 0;
        y += size * 8;
    }
    void print(char ch) { emit(&ch, 1); }
    void print(uint8_t value, int radix) { emitNumber(value, radix); }
    void print(float value, int decimals) {
        if (value < 0) { print('-'); value = -value; }
        const unsigned factor = decimals == 1 ? 10 : 1;
        const auto scaled = static_cast<unsigned>(static_cast<double>(value) * factor + 0.5);
        emitNumber(scaled / factor, 10);
        if (decimals == 1) {
            print('.');
            print(static_cast<char>('0' + scaled % 10));
        }
    }
    void display() const { weather_show(address); }
};
