const c = '#include <stdint.h>\n\nint main(void) {\n    for (;;) {\n        // 在这里编写控制逻辑。\n    }\n}\n';
const python = 'def main():\n    print("Hello, workbench")\n\nmain()\n';
const pico = '#include "pico/stdlib.h"\n\nint main(void) {\n    stdio_init_all();\n    while (true) {\n        sleep_ms(1000);\n    }\n}\n';
const zephyr = '#include <zephyr/kernel.h>\n\nint main(void) {\n    printk("Hello, Zephyr\\n");\n    return 0;\n}\n';
const esp = '#include <stdio.h>\n\nvoid app_main(void) {\n    printf("Hello, ESP-IDF\\n");\n}\n';
const arduino = 'void setup() {\n  Serial.begin(115200);\n  Serial.println("Hello, workbench");\n}\n\nvoid loop() {}\n';
const avr = '#include <avr/io.h>\n\nint main(void) {\n    for (;;) {}\n}\n';
const tools = (name,file,build,source) => ({name,file,build,source});

export const environments = {
  arduino: tools("Arduino IDE","sketch.ino","Arduino CLI · 板卡核心与库",arduino),
  platformio: tools("PlatformIO · Arduino","src/main.cpp","PlatformIO Core · Arduino 框架",'#include <Arduino.h>\n\n'+arduino),
  espidf: tools("ESP-IDF","main/main.c","Espressif IDF · idf.py build",esp),
  pioEspidf: tools("PlatformIO · ESP-IDF","src/main.c","PlatformIO Core · Espressif IDF 框架",esp),
  cube: tools("STM32CubeIDE","Core/Src/main.c","STM32Cube · 生成工程与 ARM GCC",c),
  keil: tools("Keil MDK","main.c","Arm Compiler 6 · Keil 器件支持包",c),
  iar: tools("IAR Embedded Workbench","main.c","IAR EWARM · 工程与目标配置",c),
  pico: tools("Pico SDK · CMake","main.c","Raspberry Pi Pico SDK · CMake",pico),
  zephyr: tools("Zephyr · west","src/main.c","Zephyr SDK · west build",zephyr),
  nrf: tools("nRF Connect SDK","src/main.c","Nordic nRF Connect SDK · west",zephyr),
  micropython: tools("MicroPython · Thonny","main.py","MicroPython 固件 · 通过 REPL 写入脚本",python),
  circuitpython: tools("CircuitPython","code.py","CircuitPython 固件 · CIRCUITPY 文件系统",python),
  microchip: tools("Microchip Studio · AVR","main.c","AVR 工程 · AVR-GCC",avr),
  mplab: tools("MPLAB X IDE · AVR","main.c","MPLAB X · XC8 或 AVR-GCC",avr),
  avr: tools("AVR-GCC","main.c","avr-gcc · AVR 目标配置",avr),
  linux: tools("Raspberry Pi OS · Python","app.py","Python 3 · 树莓派 Linux 系统",python),
  linuxC: tools("Raspberry Pi OS · GCC","main.c","Raspberry Pi OS · gcc",'#include <stdio.h>\n\nint main(void) {\n    puts("Hello, workbench");\n    return 0;\n}\n'),
  linuxCpp: tools("Raspberry Pi OS · G++","main.cpp","Raspberry Pi OS · g++",'#include <iostream>\n\nint main() {\n    std::cout << "Hello, workbench" << std::endl;\n}\n'),
  arm: tools("Arm GNU Toolchain · CMake","main.c","arm-none-eabi-gcc · 芯片启动文件与链接脚本",c),
};

const languages={arduino:"C++",platformio:"C++",micropython:"MicroPython",circuitpython:"CircuitPython",linux:"Python 3",linuxCpp:"C++"};
for(const [id,env] of Object.entries(environments))env.language=languages[id]||"C";
const piTools=["linux","linuxC","linuxCpp"];
export const boardEnvironments = {
  esp:["arduino","platformio","espidf","pioEspidf","micropython"],
  huzzah32:["arduino","platformio","espidf","pioEspidf","micropython"],
  "huzzah32-breakout":["arduino","platformio","espidf","pioEspidf","micropython"],
  "stm32f405-feather":["cube","keil","iar","arm","arduino","platformio","circuitpython"],
  pico:["pico","micropython","circuitpython","arduino","platformio","zephyr","arm"],
  picow:["pico","micropython","circuitpython","arduino","platformio","zephyr","arm"],
  pico2:["pico","micropython","circuitpython","arduino","zephyr","arm"],
  rp2040:["pico","arm"],
  atmega:["avr","microchip","mplab","arduino","platformio"],
  uno:["arduino","platformio","microchip","mplab","avr"],
  mega:["arduino","platformio","microchip","mplab","avr"],
  metro:["arduino","platformio","microchip","mplab","avr"],
  "nrf52832-feather":["nrf","zephyr","arduino","platformio","keil","iar","arm"],
  "nrf52840-feather":["nrf","zephyr","arduino","platformio","keil","iar","circuitpython","arm"],
  "samd21-qtpy":["arduino","platformio","circuitpython","mplab","keil","iar","arm"],
  zero:piTools, "zero-w":piTools, zero2:piTools, pi3:piTools, pi4:piTools, pi5:piTools,
};
