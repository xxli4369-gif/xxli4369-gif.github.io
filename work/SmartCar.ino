#include <IRremote.hpp>

const int IR_PIN = 21;
const int LINE_PIN = 34; // 模块检测到黑线时输出 LOW
const int LEFT_1 = 26, LEFT_2 = 27, LEFT_PWM = 25;
const int RIGHT_1 = 18, RIGHT_2 = 19, RIGHT_PWM = 23;
const int STBY_PIN = 4;
const int CAR_SPEED = 165;  // 0–255

int left = 0, right = 0;

void motor(int in1, int in2, int pwm, int direction) {
  digitalWrite(in1, direction > 0 ? HIGH : LOW);
  digitalWrite(in2, direction < 0 ? HIGH : LOW);
  analogWrite(pwm, direction == 0 ? 0 : CAR_SPEED);
}

void setup() {
  pinMode(LINE_PIN, INPUT);
  const int outputs[] = {LEFT_1, LEFT_2, LEFT_PWM, RIGHT_1, RIGHT_2, RIGHT_PWM, STBY_PIN};
  for (int pin : outputs) {
    pinMode(pin, OUTPUT);
  }
  digitalWrite(STBY_PIN, HIGH);
  IrReceiver.begin(IR_PIN, DISABLE_LED_FEEDBACK);
}

void loop() {
  if (IrReceiver.decode()) {
    switch (IrReceiver.decodedIRData.command) {
      case 0x18: left = 1; right = 1; break;   // 前进
      case 0x52: left = -1; right = -1; break; // 后退
      case 0x08: left = -1; right = 1; break;  // 左转
      case 0x5A: left = 1; right = -1; break;  // 右转
      case 0x1C: left = 0; right = 0; break;   // 停车
    }
    IrReceiver.resume();
  }
  if (digitalRead(LINE_PIN) == LOW && left > 0 && right > 0) {
    left = 0;
    right = 0;
  }
  motor(LEFT_1, LEFT_2, LEFT_PWM, left);
  motor(RIGHT_1, RIGHT_2, RIGHT_PWM, right);
}
