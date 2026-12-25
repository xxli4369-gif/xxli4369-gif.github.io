function instantiate(info) {
  var bufferView;
  var base64ReverseLookup = new Uint8Array(123/*'z'+1*/);
  for (var i = 25; i >= 0; --i) {
    base64ReverseLookup[48+i] = 52+i; // '0-9'
    base64ReverseLookup[65+i] = i; // 'A-Z'
    base64ReverseLookup[97+i] = 26+i; // 'a-z'
  }
  base64ReverseLookup[43] = 62; // '+'
  base64ReverseLookup[47] = 63; // '/'
  /** @noinline Inlining this function would mean expanding the base64 string 4x times in the source code, which Closure seems to be happy to do. */
  function base64DecodeToExistingUint8Array(uint8Array, offset, b64) {
    var b1, b2, i = 0, j = offset, bLength = b64.length, end = offset + (bLength*3>>2) - (b64[bLength-2] == '=') - (b64[bLength-1] == '=');
    for (; i < bLength; i += 4) {
      b1 = base64ReverseLookup[b64.charCodeAt(i+1)];
      b2 = base64ReverseLookup[b64.charCodeAt(i+2)];
      uint8Array[j++] = base64ReverseLookup[b64.charCodeAt(i)] << 2 | b1 >> 4;
      if (j < end) uint8Array[j++] = b1 << 4 | b2 >> 2;
      if (j < end) uint8Array[j++] = b2 << 6 | base64ReverseLookup[b64.charCodeAt(i+3)];
    }
  }
function initActiveSegments(imports) {
  base64DecodeToExistingUint8Array(bufferView, 1048576, "W0RIVDExXSDor7vlj5blpLHotKXvvIzmo4Dmn6UgREFUQS0+R1BJTzTjgIEzVjMg5L6b55S15ZKM5LiK5ouJ55S16Zi7AE9MRUQgMHgAcmVhZCBlcnJvcgBFU1AzMiBXRUFUSEVSIFNUQVRJT04A5pyq5om+5YiwIE9MRUTvvIzmo4Dmn6UgU0RBLT5EMjEsIFNDTC0+RDIyLCBWQ0MtPjNWMywgR05ELT5HTkQARVNQMzIgKyBESFQxMQAgJQBSSCA=");
  base64DecodeToExistingUint8Array(bufferView, 1048784, "MDEyMzQ1Njc4OUFCQ0RFRg==");
  base64DecodeToExistingUint8Array(bufferView, 1048816, "AQAAAAQAAAA8");
}
function asmFunc(imports) {
 var buffer = new ArrayBuffer(1114112);
 var HEAP8 = new Int8Array(buffer);
 var HEAP16 = new Int16Array(buffer);
 var HEAP32 = new Int32Array(buffer);
 var HEAPU8 = new Uint8Array(buffer);
 var HEAPU16 = new Uint16Array(buffer);
 var HEAPU32 = new Uint32Array(buffer);
 var HEAPF32 = new Float32Array(buffer);
 var HEAPF64 = new Float64Array(buffer);
 var Math_imul = Math.imul;
 var Math_fround = Math.fround;
 var Math_abs = Math.abs;
 var Math_clz32 = Math.clz32;
 var Math_min = Math.min;
 var Math_max = Math.max;
 var Math_floor = Math.floor;
 var Math_ceil = Math.ceil;
 var Math_trunc = Math.trunc;
 var Math_sqrt = Math.sqrt;
 var env = imports.env;
 var fimport$0 = env.weather_i2c_ack;
 var fimport$1 = env.weather_clear;
 var fimport$2 = env.weather_line;
 var fimport$3 = env.weather_circle;
 var fimport$4 = env.weather_text;
 var fimport$5 = env.weather_show;
 var fimport$6 = env.weather_delay;
 var fimport$7 = env.weather_i2c_begin;
 var fimport$8 = env.weather_serial;
 var fimport$9 = env.weather_millis;
 var fimport$10 = env.weather_sensor;
 var fimport$11 = env.weather_serial_values;
 var global$0 = 1048576;
 // EMSCRIPTEN_START_FUNCS
;
 function $0($0_1, $1_1, $2_1) {
  var $3_1 = 0, $4 = 0;
  $4 = global$0 - 16 | 0;
  global$0 = $4;
  fimport$1();
  HEAP32[262202] = 0;
  HEAP32[262203] = 0;
  HEAP32[262204] = 1;
  $1(1048665);
  fimport$2(0, 11, 128);
  block1 : {
   if ($2_1) {
    HEAP32[262202] = 2;
    HEAP32[262203] = 20;
    HEAP32[262204] = 3;
    $2($0_1, 1);
    $3_1 = HEAP16[524404];
    $2_1 = HEAP16[524406];
    fimport$3($3_1 + 5 | 0, $2_1 + 5 | 0, 3);
    HEAP32[262203] = $2_1;
    $3_1 = $3_1 + 13 | 0;
    HEAP32[262202] = $3_1;
    HEAP8[$4 + 15 | 0] = 67;
    fimport$4($3_1 | 0, $2_1 | 0, HEAP32[262204], $4 + 15 | 0, 1);
    HEAP32[262204] = 2;
    HEAP32[262202] = 2;
    HEAP32[262203] = 48;
    $1(1048767);
    $2($1_1, 0);
    $1(1048764);
    break block1;
   }
   HEAP32[262202] = 2;
   HEAP32[262203] = 22;
   HEAP32[262204] = 2;
   $1(1048758);
   HEAP32[262202] = 2;
   HEAP32[262203] = 44;
   $1(1048654);
   HEAP32[262203] = HEAP32[262203] + (HEAP32[262204] << 3);
   HEAP32[262202] = 0;
  }
  fimport$5(HEAP32[262201]);
  global$0 = $4 + 16 | 0;
 }
 
 function $1($0_1) {
  var $1_1 = 0, $2_1 = 0, $3_1 = 0;
  $1_1 = -6;
  while (1) {
   $1_1 = $1_1 + 6 | 0;
   $3_1 = $0_1 + $2_1 | 0;
   $2_1 = $2_1 + 1 | 0;
   if (HEAPU8[$3_1 | 0]) {
    continue
   }
   break;
  };
  fimport$4(HEAP32[262202], HEAP32[262203], HEAP32[262204], $0_1 | 0, $2_1 - 1 | 0);
  HEAP32[262202] = HEAP32[262202] + Math_imul(HEAP32[262204], $1_1);
 }
 
 function $2($0_1, $1_1) {
  var $2_1 = 0, $3_1 = 0, $4 = 0.0, $5 = 0;
  $2_1 = global$0 - 16 | 0;
  global$0 = $2_1;
  if ($0_1 < Math_fround(0.0)) {
   HEAP8[$2_1 + 13 | 0] = 45;
   fimport$4(HEAP32[262202], HEAP32[262203], HEAP32[262204], $2_1 + 13 | 0, 1);
   HEAP32[262202] = HEAP32[262202] + Math_imul(HEAP32[262204], 6);
   $0_1 = Math_fround(-$0_1);
  }
  $3_1 = ($1_1 | 0) == 1 ? 10 : 1;
  $4 = +$0_1 * +($3_1 >>> 0) + .5;
  if ($4 < 4294967295.0 & $4 >= 0.0) {
   $5 = ~~$4 >>> 0
  } else {
   $5 = 0
  }
  $3(($5 >>> 0) / ($3_1 >>> 0) | 0, 10);
  if (($1_1 | 0) == 1) {
   HEAP8[$2_1 + 14 | 0] = 46;
   fimport$4(HEAP32[262202], HEAP32[262203], HEAP32[262204], $2_1 + 14 | 0, 1);
   $1_1 = HEAP32[262204];
   $3_1 = HEAP32[262202] + Math_imul($1_1, 6) | 0;
   HEAP32[262202] = $3_1;
   HEAP8[$2_1 + 15 | 0] = ($5 >>> 0) % 10 | 48;
   fimport$4($3_1 | 0, HEAP32[262203], $1_1 | 0, $2_1 + 15 | 0, 1);
   HEAP32[262202] = HEAP32[262202] + Math_imul(HEAP32[262204], 6);
  }
  global$0 = $2_1 + 16 | 0;
 }
 
 function $3($0_1, $1_1) {
  var $2_1 = 0, $3_1 = 0, $4 = 0, $5 = 0, $6_1 = 0;
  $2_1 = global$0 - 16 | 0;
  global$0 = $2_1;
  while (1) {
   $4 = ($0_1 >>> 0) / ($1_1 >>> 0) | 0;
   HEAP8[($3_1 + $2_1 | 0) + 15 | 0] = HEAPU8[($0_1 - Math_imul($4, $1_1) | 0) + 1048784 | 0];
   $3_1 = $3_1 - 1 | 0;
   $5 = $5 + 6 | 0;
   $6_1 = $0_1 >>> 0 >= $1_1 >>> 0;
   $0_1 = $4;
   if ($6_1) {
    continue
   }
   break;
  };
  fimport$4(HEAP32[262202], HEAP32[262203], HEAP32[262204], ($3_1 + $2_1 | 0) + 16 | 0, 0 - $3_1 | 0);
  HEAP32[262202] = HEAP32[262202] + Math_imul(HEAP32[262204], $5);
  global$0 = $2_1 + 16 | 0;
 }
 
 function $6() {
  var $0_1 = 0;
  fimport$6(300);
  fimport$7(21, 22);
  HEAP32[262209] = 60;
  block : {
   if (fimport$0(60) | 0) {
    break block
   }
   HEAP32[262209] = 61;
   if (!(fimport$0(61) | 0)) {
    break block
   }
   HEAP8[1048824] = 61;
  }
  $0_1 = HEAPU8[1048824];
  HEAP32[262209] = $0_1;
  if (!(fimport$0($0_1 | 0) | 0)) {
   fimport$8(1048687, 62)
  }
  $0_1 = HEAPU8[1048824];
  HEAP32[262201] = $0_1;
  if (fimport$0($0_1 | 0) | 0) {
   HEAP8[1048828] = 1;
   fimport$1();
   HEAP32[262202] = 0;
   HEAP32[262203] = 0;
   HEAP32[262204] = 1;
   $1(1048750);
   HEAP32[262202] = 0;
   HEAP32[262203] = 14;
   $1(1048646);
   $3(HEAPU8[1048824], 16);
   fimport$5(HEAP32[262201]);
  }
  fimport$6(1500);
 }
 
 function $7() {
  var $0_1 = Math_fround(0), $1_1 = Math_fround(0), wasm2js_i32$0 = 0, wasm2js_i32$1 = 0;
  __inlined_func$5$1 : {
   if ((fimport$9() | 0) - HEAP32[262208] >>> 0 < 2e3) {
    break __inlined_func$5$1
   }
   (wasm2js_i32$0 = 1048832, wasm2js_i32$1 = fimport$9() | 0), HEAP32[wasm2js_i32$0 >> 2] = wasm2js_i32$1;
   $0_1 = Math_fround(fimport$10(HEAP32[262205], 1));
   $1_1 = Math_fround(fimport$10(HEAP32[262205], 0));
   if (!(!(!($0_1 <= Math_fround(100.0)) | $1_1 != $1_1 | (!($0_1 >= Math_fround(0.0)) | !($1_1 < Math_fround(60.0))) | $0_1 != $0_1) & $1_1 > Math_fround(-10.0))) {
    fimport$8(1048576, 69);
    if (HEAPU8[1048828] != 1) {
     break __inlined_func$5$1
    }
    $0(Math_fround(0.0), Math_fround(0.0), 0);
    break __inlined_func$5$1;
   }
   fimport$11(+$1_1, +$0_1);
   if (HEAPU8[1048828] != 1) {
    break __inlined_func$5$1
   }
   $0($1_1, $0_1, 1);
  }
 }
 
 // EMSCRIPTEN_END_FUNCS
;
 bufferView = HEAPU8;
 initActiveSegments(imports);
 function __wasm_memory_size() {
  return buffer.byteLength / 65536 | 0;
 }
 
 function __wasm_memory_grow(pagesToAdd) {
  pagesToAdd = pagesToAdd | 0;
  var oldPages = __wasm_memory_size() | 0;
  var newPages = oldPages + pagesToAdd | 0;
  if ((oldPages < newPages) && (newPages < 65536)) {
   var newBuffer = new ArrayBuffer(Math_imul(newPages, 65536));
   var newHEAP8 = new Int8Array(newBuffer);
   newHEAP8.set(HEAP8);
   HEAP8 = new Int8Array(newBuffer);
   HEAP16 = new Int16Array(newBuffer);
   HEAP32 = new Int32Array(newBuffer);
   HEAPU8 = new Uint8Array(newBuffer);
   HEAPU16 = new Uint16Array(newBuffer);
   HEAPU32 = new Uint32Array(newBuffer);
   HEAPF32 = new Float32Array(newBuffer);
   HEAPF64 = new Float64Array(newBuffer);
   buffer = newBuffer;
   bufferView = HEAPU8;
  }
  return oldPages;
 }
 
 return {
  "memory": Object.create(Object.prototype, {
   "grow": {
    "value": __wasm_memory_grow
   }, 
   "buffer": {
    "get": function () {
     return buffer;
    }
    
   }
  }), 
  "weather_boot": $6, 
  "weather_loop": $7
 };
}

  return asmFunc(info);
}
