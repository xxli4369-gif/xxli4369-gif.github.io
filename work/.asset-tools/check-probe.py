"""Run the locally generated files from check-hardware with stub modules on the host."""
import contextlib
import io
from pathlib import Path
import sys
import time
import types

class Done(Exception):
    pass

def wait(seconds):
    global ticks
    assert seconds == 2
    if ticks:
        raise Done()
    ticks += 1

class Bus:
    def __init__(self, sda, scl, freq):
        assert (sda, scl, freq) == (21, 22, 100000)

    def scan(self):
        return [address] if address else []

class Sensor:
    def __init__(self, pin):
        assert pin == 4

    def measure(self):
        if failure:
            raise OSError("sensor missing")

    def temperature(self):
        return 25

    def humidity(self):
        return 65

class Screen:
    def __init__(self, w, h, bus, addr):
        assert (w, h, addr) == (128, 64, address)

    def fill(self, value):
        assert value == 0

    def text(self, s, x, y):
        drawn.append(s)

    def show(self):
        drawn.append('show')

sys.modules.update(machine=types.SimpleNamespace(Pin=int, SoftI2C=Bus),
                   dht=types.SimpleNamespace(DHT11=Sensor),
                   ssd1306=types.SimpleNamespace(SSD1306_I2C=Screen))
time.sleep = wait
for which in ['probe', 'weather']:
    path = Path(__file__).parent / 'cache' / ('check_' + which + '.py')
    src = compile(path.read_text(encoding='utf-8'), which, 'exec')
    for address in [60, 61, None]:
        for failure in [True, False]:
            ticks, drawn, buf = 0, [], io.StringIO()
            try:
                with contextlib.redirect_stdout(buf):
                    exec(src, {})
            except Done:
                pass
            except RuntimeError as exc:
                assert which == 'weather' and address is None and 'No OLED' in str(exc)
                continue
            raw = buf.getvalue().strip()
            if which == 'probe':
                a = '0x%02X' % address if address else 'NONE'
                assert raw == 'OLED=' + a + (' T=nan H=nan' if failure else ' T=25.0 H=65.0'), raw
            elif failure:
                assert drawn == ['DHT read error', 'show'], drawn
            else:
                assert drawn == ['Weather station', 'Temp 25.0 C', 'RH 65.0 %', 'show'], drawn
                assert raw == 'OLED=0x%02X T=25.0 H=65.0' % address
print('12 host-side Python probe and weather cases passed using mock sensors, GPIO and OLED.')
