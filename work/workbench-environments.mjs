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
  bsp: tools("嵌入式 Linux · BSP SDK","main.c","使用板厂 Linux SDK 的交叉编译器与 sysroot · 用户态程序",c),
  linux: tools("Raspberry Pi OS · Python","app.py","Python 3 · 树莓派 Linux 系统",python),
  linuxC: tools("Raspberry Pi OS · GCC","main.c","Raspberry Pi OS · gcc",'#include <stdio.h>\n\nint main(void) {\n    puts("Hello, workbench");\n    return 0;\n}\n'),
  linuxCpp: tools("Raspberry Pi OS · G++","main.cpp","Raspberry Pi OS · g++",'#include <iostream>\n\nint main() {\n    std::cout << "Hello, workbench" << std::endl;\n}\n'),
  c51: tools("Keil µVision · C51","main.c","C51 · 选择 AT89S52，配置晶振与 HEX 输出","#include <REG52.H>\n\nvoid main(void) {\n    P1 = 0xFF;\n    while (1) {}\n}\n"),
  sdcc: tools("SDCC · MCS-51","main.c","sdcc -mmcs51 main.c · 输出 Intel HEX (.ihx)","#include <8052.h>\n\nvoid main(void) {\n    P1 = 0xFF;\n    while (1) {}\n}\n"),
  ew51: tools("IAR EW8051","main.c","IAR 8051 · 选择兼容的 8052 内核与存储模型","void main(void) {\n    while (1) {}\n}\n"),
  cubeclt: tools("STM32CubeCLT","Core/Src/main.c","STM32CubeMX 生成 CMake 工程 · CubeCLT 工具链",c),
  stmduino: tools("Arduino IDE · STM32duino","sketch.ino","STM32 MCU based boards · 核对具体板型和上传方式",arduino),
  ccs: tools("Code Composer Studio · MSP430","main.c","TI MSP430 CGT · 新建对应器件工程","#include <msp430.h>\n\nint main(void) {\n    WDTCTL = WDTPW | WDTHOLD;\n    for (;;) {}\n}\n"),
  ew430: tools("IAR EW430","main.c","IAR MSP430 · 核对器件头文件与链接配置","#include <io430.h>\n\nint main(void) {\n    WDTCTL = WDTPW | WDTHOLD;\n    for (;;) {}\n}\n"),
  xc32: tools("MPLAB X · PIC32","main.c","Microchip XC32 · PIC32 器件包与配置位","#include <xc.h>\n\n"+c),
  mcux: tools("MCUXpresso IDE","source/main.c","NXP MCUXpresso SDK · 导入目标板工程，核对启动介质",c),
  fsp: tools("e² studio · Renesas RA","src/hal_entry.c","RA FSP · 裸机工程，生成配置后替换 hal_entry","#include \"hal_data.h\"\n\nvoid hal_entry(void) {\n    for (;;) {}\n}\n"),
  rv: tools("RISC-V GNU Toolchain","main.c","按内核选择 RISC-V GCC 的 ISA、ABI、启动文件和链接脚本",c),
  nuclei: tools("Nuclei Studio · GD32VF103","main.c","Nuclei SDK · 选择 GD32VF103 对应开发板",c),
  arm: tools("Arm GNU Toolchain · CMake","main.c","arm-none-eabi-gcc · 芯片启动文件与链接脚本",c),
};

const languages={arduino:"C++",platformio:"C++",micropython:"MicroPython",circuitpython:"CircuitPython",linux:"Python 3",linuxCpp:"C++"};
for(const [id,env] of Object.entries(environments))env.language=languages[id]||"C";
const piTools=["linux","linuxC","linuxCpp"];
export const boardEnvironments = {
  at89s52:["c51","sdcc","ew51"], msp430:["ccs","ew430"], pic32:["xc32"],
  fe310:["rv"], k210:["rv"], bl702:["rv"],
  esp:["arduino","platformio","espidf","pioEspidf","micropython"],
  huzzah32:["arduino","platformio","espidf","pioEspidf","micropython"],
  "huzzah32-breakout":["arduino","platformio","espidf","pioEspidf","micropython"],
  "stm32f405-feather":["cube","keil","iar","arm","cubeclt","arduino","platformio","circuitpython"],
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
  "samd21-qtpy":["arduino","platformio","circuitpython","keil","iar","arm"],
  zero:piTools, "zero-w":piTools, zero2:piTools, pi3:piTools, pi4:piTools, pi5:piTools,
};
