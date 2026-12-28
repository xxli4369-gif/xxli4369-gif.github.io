  // Only the bundled sketch is compiled. Keep comments and formatting editable.
  function weatherTokens(source) {
    return source
      .replace(/^\s*\x60{3}[^\r\n]*\r?\n|\r?\n\x60{3}\s*$/g, "")
      .replace(/&#x20;/gi, " ")
      .replace(/\\([#<>])/g, "$1")
      .replace(/\\[ \t]*$/gm, "")
      .match(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|[A-Za-z_]\w*|[0-9]+(?:\.[0-9]+)?[A-Za-z0-9]*|[^\s]/gu)
      ?.filter((token) => !token.startsWith("//") && !token.startsWith("/*"))
      .join("\u0000");
  }

  const weatherSignature = weatherTokens(weatherSketch);
  function matchesWeather(source) { return weatherTokens(source) === weatherSignature; }

  function weatherAddress() { return Number(find("[data-weather-address]").value); }

  function wired(board, module, connections) {
    const connected = circuitGraph();
    const boardPins = parts.get(board)?.model.contacts || [];
    return Object.entries(connections).every(([port,boardPin]) => boardPins.some(([name]) =>
      pinName({id:name}) === boardPin && connected(board,name,module,port)));
  }

  function connectsOled(board, module, {sda,scl}) {
    return wired(board, module, { VCC:"3V3", GND:"GND", SDA:sda, SCL:scl });
  }

  function weatherFrameText(commands) {
    const rows = new Map();
    for (const {kind,y,text,radius} of commands) {
      if (kind === "text") rows.set(y,(rows.get(y) || "") + text);
      if (kind === "circle" && radius===3 && rows.has(y - 5)) rows.set(y - 5,rows.get(y - 5) + " °");
    }
    return [...rows.values()].join("\n");
  }

  function drawWeatherFrame(commands) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns,"svg");
    svg.setAttribute("viewBox","0 0 128 64");
    svg.setAttribute("preserveAspectRatio","none");
    svg.setAttribute("aria-hidden","true");
    for (const { kind, x, y, size, text, width, height, radius, x2, y2, color, filled } of commands) {
      const shape = document.createElementNS(ns,kind==="pixel"?"rect":kind);
      const paint=color===0?"black":"currentColor";
      const attributes = kind === "text" ? {
        x, y: y + size * 7, "font-size": size * 8, "font-family":"monospace", fill:paint,
        textLength: size * 6 * text.length, lengthAdjust:"spacingAndGlyphs", "xml:space":"preserve",
      } : kind === "line" ? { x1:x, y1:y, x2:x2??(x + width), y2:y2??y, stroke:paint } :
        kind==="pixel"?{x,y,width:1,height:1,fill:paint}:
        kind==="rect"?{x,y,width,height,rx:radius,fill:filled?paint:"none",stroke:paint}:
        { cx:x, cy:y, r:radius, fill:filled?paint:"none", stroke:paint };
      for (const [key,value] of Object.entries(attributes)) shape.setAttribute(key,value);
      if (kind === "text") shape.textContent = text;
      svg.append(shape);
    }
    return svg;
  }

  function stopFirmware(config) {
    if (!config) return;
    clearInterval(config.timer);
    config.timer = null;
    config.running = false;
  }

  function startWeather(board, config) {
    const decoder = new TextDecoder();
    const start = performance.now();
    const elapsed = () => Math.floor(performance.now() - start);
    let afterSetup = 0;
    let commands = [];
    let dirty = false;
    let engine;
    config.frame = config.serial = config.readings = null;
    config.history = [];
    const readString = (pointer,length) => decoder.decode(new Uint8Array(engine.memory.buffer,pointer,length));
    const env = {
      weather_i2c_begin(sda,scl) { config.sda = getGpio(sda); config.scl = getGpio(scl); },
      weather_i2c_ack(address) {
        return Number(address === weatherAddress() && [...parts.values()].some((part) =>
          part.screen && connectsOled(board,part.id,config)));
      },
      weather_delay(duration) { afterSetup += duration; },
      weather_millis: elapsed,
      weather_sensor(gpio,humidity) {
        const connected = [...parts.values()].find((part) => part.model.key === "dht11" &&
          wired(board,part.id,{ VDD:"3V3", GND:"GND", DATA:getGpio(gpio) }));
        if(connected&&stageClimate.has(connected.id))return stageClimate.get(connected.id)[humidity?"rh":"temp"];
        const input = find(humidity ? "[data-weather-humidity]" : "[data-weather-temperature]");
        return connected && input.validity.valid ? input.valueAsNumber : NaN;
      },
      weather_serial(pointer,length) {
        config.serial = readString(pointer,length);
        config.readings = null;
        dirty = true;
      },
      weather_serial_values(temperature,humidity) {
        const t = temperature.toFixed(1) + " °C";
        const h = humidity.toFixed(1) + " %";
        config.serial = "串口 · 温度 " + t + "，湿度 " + h;
        config.readings = [["温度",t],["相对湿度",h]];
        config.history.push({ at:Date.now(), metrics:[
          { name:"温度", value:Number(temperature.toFixed(1)), unit:"°C" },
          { name:"相对湿度", value:Number(humidity.toFixed(1)), unit:"%" },
        ] });
        if (config.history.length > 60) config.history.shift();
        dirty = true;
      },
      weather_clear() { commands = []; },
      weather_text(x,y,size,pointer,length) { commands.push({ kind:"text", x, y, size, text:readString(pointer,length) }); },
      weather_line(x,y,width) { commands.push({ kind:"line", x, y, width }); },
      weather_circle(x,y,radius) { commands.push({ kind:"circle", x, y, radius }); },
      weather_show(address) { config.frame = { address, commands:commands.slice() }; dirty = true; },
    };
    engine = instantiateWeather({env});
    engine.weather_boot();
    config.timer = setInterval(() => {
      if (elapsed() < afterSetup) return;
      dirty = false;
      engine.weather_loop();
      if (dirty) updateDisplays();
    }, 80);
  }
