import sys, time, threading, queue
import os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import maquina_test as mt

logs = []
log = lambda who, msg: logs.append(f"[{who}] {msg}")

class DeadPort:
    """Simula USB movido: read/write lanzan excepcion."""
    def read(self, n): raise OSError("ClearCommError failed (Acceso denegado)")
    def write(self, d): raise OSError("Acceso denegado")
    def close(self): pass

class GoodPort:
    def __init__(self): self.rx = queue.Queue(); self.sent = []
    def read(self, n):
        try: return self.rx.get(timeout=0.05)
        except queue.Empty: return b""
    def write(self, d): self.sent.append(d)
    def close(self): pass

mt.MotorLink.RECONNECT_EVERY = 0.1
good = GoodPort()
attempts = {"n": 0}
def reopen():
    attempts["n"] += 1
    if attempts["n"] < 3:
        raise OSError("puerto no disponible")
    return good

m = mt.MotorLink(DeadPort(), log, True, reopen=reopen)
time.sleep(1.0)
assert m.connected, "debe haber reconectado"
assert attempts["n"] == 3, attempts
assert m.send(b"\xAA\x06\x01\x01\x01\x0A\xBB") is True
assert good.sent, "la orden debe llegar al puerto nuevo"
assert any("desconectada" in l for l in logs), logs
assert any("reconectada" in l for l in logs), logs
m.close()

# Sin reopen: envio devuelve False, no lanza excepcion
m2 = mt.MotorLink(DeadPort(), log, True, reopen=None)
time.sleep(0.2)
assert m2.send(b"\xAA") is False
m2.close()
print("reconnect OK")
