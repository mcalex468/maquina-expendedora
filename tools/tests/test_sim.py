import sys, time, queue, threading, tempfile
import os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import maquina_test as mt

# --- unit checks
assert mt.lane_to_tray(101) == 1 and mt.lane_to_tray(110) == 10 and mt.lane_to_tray(201) == 11 and mt.lane_to_tray(510) == 50
assert mt.build_deliver(1, 10, "a").hex() == "aa0601010 10abb".replace(" ", "")
assert mt.build_vend_request(500, 1) == "130001F40001"
assert mt.normalize_mdb(b"3030200D0A") == "3030200D0A"
assert mt.normalize_mdb(b"00 \r\n") == "00"
assert mt.normalize_mdb(bytes([0x10, 0x05, 0x01, 0xF4])) == "100501F4"
r = mt.interpret_mdb("010109720102070D94")
assert r["scale"] == 1 and r["decimals"] == 2, r
assert mt.euros_to_units(5.0, 1, 2) == 500
p = mt.MotorFrameParser()
fr = p.feed(bytes.fromhex("00AA0B010001010000000 0BB".replace(" ", "")) + bytes.fromhex("AA0F0301") + bytes(10) + b"\xBB")
assert len(fr) == 2, fr
d = mt.describe_motor_frame(fr[0]); assert d["tray"] == 1 and d["drop"] == 1, d
print("unit OK")

# --- fake serial ports with simulated devices
class FakePort:
    def __init__(self, device_fn):
        self.rx = queue.Queue(); self.device_fn = device_fn
    def write(self, data): threading.Thread(target=self.device_fn, args=(data, self), daemon=True).start()
    def push(self, data):
        for b in data: self.rx.put(b)
    def read(self, n):
        out = bytearray()
        try:
            out.append(self.rx.get(timeout=0.05))
            while len(out) < n: out.append(self.rx.get_nowait())
        except queue.Empty: pass
        return bytes(out)
    def close(self): pass

def motor_dev(drop):
    def fn(data, port):
        if data[0] == 0xAA and data[2] == 0x01:
            tray = data[4]
            port.push(bytes([0xAA,0x0B,0x01,0x00,tray,0,0,0,0,0,0xBB]))
            time.sleep(0.3)
            port.push(bytes([0xAA,0x0B,0x01,0x02 if drop else 0x03,tray,1 if drop else 0,0,0,0,0,0xBB]))
    return fn

def nayax_dev(approve, ascii_mode):
    def fn(data, port):
        h = data.hex().upper()
        def send(hx):
            port.push((hx + "\r\n").encode() if ascii_mode else bytes.fromhex(hx))
        if h.startswith("1300"):
            send("00"); time.sleep(0.5)
            send("1005" + h[4:8] if approve else "1006")
        else:
            send("00")
    return fn

logs = []
log = lambda who, msg: logs.append(f"[{who}] {msg}")
for approve, drop, ascii_mode, expect in [(True, True, False, "ok"), (True, False, True, "fallo_dispensado"), (False, True, True, "denegado")]:
    logs.clear()
    m = mt.MotorLink(FakePort(motor_dev(drop)), log)
    n = mt.MdbLink(FakePort(nayax_dev(approve, ascii_mode)), log)
    res = mt.run_sale(m, n, 101, 1.0, log, motor_timeout=2, pay_timeout=5)
    m.close(); n.close()
    print(approve, drop, ascii_mode, "->", res)
    assert res == expect, "\n".join(logs)
    sent = [l for l in logs if ">>" in l]
    if expect == "ok": assert any("13020065" in l for l in sent), sent
    if expect == "fallo_dispensado": assert any("13030065" in l for l in sent), sent
print("\n".join(logs))
# heartbeat auto reply
logs.clear(); fp = FakePort(lambda d,p: None); m = mt.MotorLink(fp, log)
fp.push(bytes.fromhex("AA0F0301") + bytes(10) + b"\xBB"); time.sleep(0.3); m.close()
assert any("AA 06 03 02 00 BB" in l for l in logs), logs
print("ALL OK")
