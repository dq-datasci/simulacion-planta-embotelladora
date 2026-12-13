# ======================================================================
# PEB · Modelo de simulación de eventos discretos (traducción exacta de modelo.js)
# Línea de embotellado y despacho. Planta ilustrativa, parámetros supuestos.
# Misma semilla ⇒ mismos resultados que la simulación 3D.
# ======================================================================
import heapq
import math
from collections import deque

# ---------- U2 · Generador Blum, Blum y Shub ----------
BBS_P, BBS_Q = 20543, 20663
BBS_M = BBS_P * BBS_Q            # 424 480 009
SEMILLA_BASE = 1886              # año de fundación de la PEB
DESCARTE = 10                    # calentamiento del generador, como en la U3


class BBS:
    """X_{i+1} = X_i² mod m,  r_i = X_i / (m − 1)."""

    def __init__(self, x0):
        x = x0 % BBS_M
        while x < 2 or math.gcd(x, BBS_M) != 1:
            x += 1
        self.x0 = x
        self.x = x
        for _ in range(DESCARTE):
            self.x = self.x * self.x % BBS_M
        self.n = 0
        self.z2 = None

    def r(self):
        self.x = self.x * self.x % BBS_M
        self.n += 1
        return self.x / (BBS_M - 1)


def semilla_corriente(replica, fuente, base=SEMILLA_BASE):
    """Una corriente por fuente aleatoria y por réplica (números aleatorios comunes entre escenarios)."""
    return base + 7919 * fuente + 104729 * replica


# ---------- U5 · Generación de variables aleatorias ----------
class Gen:
    @staticmethod
    def exponencial(g, media):                      # transformada inversa
        return -media * math.log(1 - g.r())

    @staticmethod
    def weibull(g, k, eta):                         # transformada inversa
        return eta * math.pow(-math.log(1 - g.r()), 1 / k)

    @staticmethod
    def loglogistica(g, alfa, beta):                # transformada inversa
        r = g.r()
        return beta * math.pow(r / (1 - r), 1 / alfa)

    @staticmethod
    def normal(g, mu, sigma):                       # Box-Muller (usa el seno en la llamada siguiente)
        if g.z2 is not None:
            z = g.z2
            g.z2 = None
            return mu + sigma * z
        r1, r2 = g.r(), g.r()
        rad, ang = math.sqrt(-2 * math.log(r1)), 2 * math.pi * r2
        g.z2 = rad * math.sin(ang)
        return mu + sigma * rad * math.cos(ang)

    @staticmethod
    def lognormal(g, media, desv):
        s2 = math.log(1 + (desv / media) ** 2)
        return math.exp(math.log(media) - s2 / 2 + math.sqrt(s2) * Gen.normal(g, 0, 1))

    @staticmethod
    def erlang(g, k, media):                        # convolución
        s = 0.0
        for _ in range(k):
            s += Gen.exponencial(g, media / k)
        return s

    @staticmethod
    def triangular(g, a, c, b):                     # transformada inversa por tramos
        r = g.r()
        F = (c - a) / (b - a)
        return a + math.sqrt(r * (b - a) * (c - a)) if r < F else b - math.sqrt((1 - r) * (b - a) * (b - c))

    @staticmethod
    def remuestreo(g, datos):                       # «Datos cargados»: remuestreo empírico
        return datos[min(len(datos) - 1, math.floor(g.r() * len(datos)))]

    @staticmethod
    def bernoulli(g, p):
        return 1 if g.r() < p else 0

    @staticmethod
    def empirica(g, tabla):                         # inversa sobre la acumulada empírica
        r, F = g.r(), 0.0
        for x, p in tabla:
            F += p
            if r < F:
                return x
        return tabla[-1][0]


# ---------- Parámetros (supuestos didácticos) ----------
ESTACIONES = [
    dict(id="despal", nombre="Despaletizadora", s=1 / 62, T=0.5, falla=("exp", 120), rep=("exp", 2)),
    dict(id="lavad", nombre="Lavadora de botellas", s=1 / 60, T=12, falla=("exp", 480), rep=("logn", 15, 6)),
    dict(id="ebi", nombre="Inspector de vacías (EBI)", s=1 / 62, T=0.2, falla=("exp", 300), rep=("exp", 2)),
    dict(id="llen", nombre="Llenadora-coronadora", s=1 / 50, T=1.5, falla=("weib", 1.6, 150), rep=("llog", 2.71, 10.68)),
    dict(id="paste", nombre="Pasteurizador de túnel", s=1 / 58, T=45, falla=("exp", 600), rep=("logn", 20, 8)),
    dict(id="etiq", nombre="Etiquetadora", s=1 / 56, T=0.5, falla=("exp", 20), rep=("logn", 1.5, 1)),
    dict(id="fbi", nombre="Inspector de llenado (FBI)", s=1 / 62, T=0.2, falla=("exp", 300), rep=("exp", 2)),
    dict(id="empac", nombre="Encajonadora", s=1 / 58, T=0.5, falla=("exp", 90), rep=("exp", 3)),
    dict(id="palet", nombre="Paletizadora", s=1 / 60, T=0.5, falla=("exp", 240), rep=("tri", 1, 3, 8)),   # despeje manual: triangular
]
BUFFERS = [40, 60, 120, 60, 80, 60, 60, 40, 180]

PARAMETROS_BASE = dict(
    duracion=480, cajasPorPallet=80, botellasPorCaja=12,
    pEBI=0.005,                                   # D2
    contenido=(622, 2), limites=(617, 627),       # C5
    llegadaCamion=1.60,                           # C1
    carga=(11.97, 1.01),                          # C2
    pedido=[(40, 0.25), (60, 0.30), (80, 0.25), (120, 0.15), (160, 0.05)],   # D8
    andenes=12, montacargasDespacho=9, montacargasInternos=3,
    viajeInterno=(2, 1.8), stockInicial=8000,
    llenadoraK=1.6, llenadoraEta=150,             # C4
    reparacion=(2.71, 10.68),                     # C3
)
ESCENARIOS = {
    "base": dict(nombre="A · Operación actual", cambios={}),
    "preventivo": dict(nombre="B · Mantenimiento preventivo de la llenadora", cambios=dict(llenadoraEta=270)),
    "montacargas": dict(nombre="C · Un montacargas más en despacho", cambios=dict(montacargasDespacho=10)),
    "velocidad": dict(nombre="E · Llenadora más rápida (55 cajas/min)", cambios=dict(velLlenadora=55)),
    "demanda": dict(nombre="D · Demanda alta de camiones", cambios=dict(llegadaCamion=1.45)),
}
FUENTE = dict(camion=0, carga=1, pedido=2, contenido=3, ebi=4, interno=5, falla=10, rep=30)
ENTRADA, SALIDA, FALLA, REPARA, CAMION, FIN_CARGA, LLEGA_PALLET, VUELVE_MONT, MUESTRA = range(1, 10)
PROC, HAMBRE, BLOQ, ENFALLA = range(4)
NOMBRE_ESTADO = ["Procesando", "Sin cajas", "Bloqueada", "En falla"]


class Maquina:
    def __init__(self, i, d, rep, s=None, base=SEMILLA_BASE):
        self.i, self.d = i, d
        self.s = s if s is not None else d["s"]   # escenario propio: velocidad de la llenadora
        self.K = math.ceil(d["T"] / self.s) + 1
        self.dentro, self.cabeza = [], 0
        self.arriba, self.epoca = True, 0
        self.proxima_entrada, self.entrada_prog, self.bloqueada = 0.0, False, False
        self.inicio_falla = 0.0
        self.estado, self.desde = HAMBRE, 0.0
        self.t_estado = [0.0, 0.0, 0.0, 0.0]
        self.fallas, self.t_falla, self.procesadas = 0, 0.0, 0
        self.g_falla = BBS(semilla_corriente(rep, FUENTE["falla"] + i, base))
        self.g_rep = BBS(semilla_corriente(rep, FUENTE["rep"] + i, base))

    @property
    def n_dentro(self):
        return len(self.dentro) - self.cabeza


class Buffer:
    def __init__(self, cap):
        self.cap, self.n, self.cajas, self.max, self.area, self.ult = cap, 0, deque(), 0, 0.0, 0.0


class Modelo:
    def __init__(self, replica=0, parametros=None, horizonte=None):
        self.p = dict(PARAMETROS_BASE)
        self.p.update(parametros or {})
        p = self.p
        self.replica = replica
        self.horizonte = horizonte if horizonte is not None else p["duracion"]
        base = p.get("semilla") or SEMILLA_BASE
        self.E = p.get("empiricos") or {}               # datos cargados por variable (remuestreo)
        self.g = {k: BBS(semilla_corriente(replica, v, base)) for k, v in FUENTE.items() if v < 10}
        self.t, self.fel, self.seq, self.eventos = 0.0, [], 0, 0
        vel = p.get("velLlenadora")
        self.m = [Maquina(i, d, replica, 1 / vel if (i == 3 and vel) else None, base) for i, d in enumerate(ESTACIONES)]
        f = p.get("factorCintas") or 1
        self.b = [Buffer(max(5, math.floor(c * f + 0.5)) if (i < 8 and f != 1) else c) for i, c in enumerate(BUFFERS)]
        self.caja_id = 0
        self.cajas_prod = self.botellas_ok = 0
        self.ml_ok = 0.0
        self.rech_ebi = self.rech_fbi = self.botellas_llenadas = 0
        self.pallets_formados, self.stock, self.stock_min = 0, p["stockInicial"], p["stockInicial"]
        self.mont_int_libres = p["montacargasInternos"]
        self.andenes_libres, self.mont_des_libres = p["andenes"], p["montacargasDespacho"]
        self.anden_uso = [False] * p["andenes"]
        self.cola, self.camiones, self.camion_id = deque(), {}, 0
        self.esperas, self.atendidos, self.cola_max, self.area_cola, self.ult_cola = [], 0, 0, 0.0, 0.0
        self.pallets_despachados, self.area_des, self.ult_des = 0, 0.0, 0.0
        self.serie_hora, self._prod_hora, self._ml_hora = [], 0, 0.0
        for mq in self.m:
            self.programar_falla(mq)
        self.push(Gen.exponencial(self.g["camion"], p["llegadaCamion"]), CAMION)
        self.push(60, MUESTRA)
        self.intentar_entrada(0)

    def push(self, t, tipo, a=None, b=None):
        heapq.heappush(self.fel, (t, self.seq, tipo, a, b))
        self.seq += 1

    # ---- estados ----
    def actualizar_estado(self, mq):
        if not mq.arriba:
            e = ENFALLA
        elif mq.bloqueada:
            e = BLOQ
        elif mq.i > 0 and self.b[mq.i - 1].n == 0 and mq.n_dentro == 0:
            e = HAMBRE
        else:
            e = PROC
        if e != mq.estado:
            mq.t_estado[mq.estado] += self.t - mq.desde
            mq.estado, mq.desde = e, self.t

    def buffer_cambio(self, b):
        b.area += b.n * (self.t - b.ult)
        b.ult = self.t

    def uso_des(self):                                  # ocupación del despacho
        self.area_des += (self.p["montacargasDespacho"] - self.mont_des_libres) * (self.t - self.ult_des)
        self.ult_des = self.t

    def emp(self, k, g, teorica):
        d = self.E.get(k)
        return Gen.remuestreo(g, d) if d else teorica()

    # ---- fallas ----
    def programar_falla(self, mq):
        f = mq.d["falla"]
        if f[0] == "exp":
            tbf = Gen.exponencial(mq.g_falla, f[1])
        else:
            tbf = self.emp("tbfLlen", mq.g_falla, lambda: Gen.weibull(mq.g_falla, self.p["llenadoraK"], self.p["llenadoraEta"]))
        self.push(self.t + tbf, FALLA, mq.i)

    def duracion_reparacion(self, mq):
        r = mq.d["rep"]
        if mq.d["id"] == "lavad":
            return self.emp("repLav", mq.g_rep, lambda: Gen.lognormal(mq.g_rep, r[1], r[2]))
        if mq.d["id"] == "palet":
            return self.emp("repPal", mq.g_rep, lambda: Gen.triangular(mq.g_rep, r[1], r[2], r[3]))
        if r[0] == "exp":
            return Gen.exponencial(mq.g_rep, r[1])
        if r[0] == "logn":
            return Gen.lognormal(mq.g_rep, r[1], r[2])
        return self.emp("repLlen", mq.g_rep, lambda: Gen.loglogistica(mq.g_rep, *self.p["reparacion"]))

    def fallar(self, mq):
        mq.arriba = False
        mq.epoca += 1
        mq.inicio_falla = self.t
        mq.fallas += 1
        mq.entrada_prog = False
        d = self.duracion_reparacion(mq)
        self.push(self.t + d, REPARA, mq.i)
        self.actualizar_estado(mq)

    def reparar(self, mq):
        D = self.t - mq.inicio_falla
        mq.t_falla += D
        mq.arriba = True
        mq.epoca += 1
        for k in range(mq.cabeza, len(mq.dentro)):
            mq.dentro[k][1] += D
        mq.proxima_entrada += D
        self.actualizar_estado(mq)
        self.programar_falla(mq)
        self.programar_salida(mq)
        self.intentar_entrada(mq.i)

    # ---- entradas ----
    def intentar_entrada(self, i):
        mq = self.m[i]
        if not mq.arriba or mq.entrada_prog:
            return
        if mq.n_dentro >= mq.K:
            return
        if i > 0 and self.b[i - 1].n == 0:
            self.actualizar_estado(mq)
            return
        if self.t < mq.proxima_entrada:
            mq.entrada_prog = True
            self.push(mq.proxima_entrada, ENTRADA, i, mq.epoca)
            return
        if i == 0:
            self.caja_id += 1
            caja = dict(id=self.caja_id, bot=self.p["botellasPorCaja"], ml=0.0, t0=self.t, cont=None)
        else:
            b = self.b[i - 1]
            self.buffer_cambio(b)
            caja = b.cajas.popleft()
            b.n -= 1
            self.reintentar_salida(i - 1)
        self.procesar_atributos(i, caja)
        mq.dentro.append([caja, self.t + mq.d["T"]])
        if mq.n_dentro == 1:
            self.programar_salida(mq)
        mq.proxima_entrada = self.t + mq.s
        self.actualizar_estado(mq)
        mq.entrada_prog = True
        self.push(mq.proxima_entrada, ENTRADA, i, mq.epoca)

    def procesar_atributos(self, i, caja):
        p, ident = self.p, ESTACIONES[i]["id"]
        if ident == "ebi":                                     # D2
            for _ in range(p["botellasPorCaja"]):
                if Gen.bernoulli(self.g["ebi"], p["pEBI"]):
                    caja["bot"] -= 1
                    self.rech_ebi += 1
        elif ident == "llen":                                  # C5
            caja["cont"] = [Gen.normal(self.g["contenido"], *p["contenido"]) for _ in range(caja["bot"])]
            self.botellas_llenadas += caja["bot"]
        elif ident == "fbi":
            ok, ml = 0, 0.0
            for v in caja["cont"]:
                if p["limites"][0] <= v <= p["limites"][1]:
                    ok += 1
                    ml += v
                else:
                    self.rech_fbi += 1
            caja["bot"], caja["ml"], caja["cont"] = ok, ml, None

    # ---- salidas ----
    def programar_salida(self, mq):
        if mq.n_dentro == 0 or not mq.arriba:
            return
        self.push(max(self.t, mq.dentro[mq.cabeza][1]), SALIDA, mq.i, mq.epoca)

    def reintentar_salida(self, i):
        mq = self.m[i]
        if mq.bloqueada and mq.arriba:
            mq.bloqueada = False
            self.salida(mq)

    def salida(self, mq):
        i, b = mq.i, self.b[mq.i]
        if b.n >= b.cap:
            mq.bloqueada = True
            self.actualizar_estado(mq)
            return
        caja = mq.dentro[mq.cabeza][0]
        mq.cabeza += 1
        if mq.cabeza > 512:
            del mq.dentro[:mq.cabeza]
            mq.cabeza = 0
        mq.procesadas += 1
        self.buffer_cambio(b)
        b.cajas.append(caja)
        b.n += 1
        b.max = max(b.max, b.n)
        mq.bloqueada = False
        self.actualizar_estado(mq)
        self.programar_salida(mq)
        if i < len(self.m) - 1:
            self.intentar_entrada(i + 1)
        else:
            self.paletizar()
        self.intentar_entrada(i)
        if i < len(self.m) - 1:
            self.actualizar_estado(self.m[i + 1])

    # ---- pallets ----
    def paletizar(self):
        b, p = self.b[-1], self.p
        while b.n >= p["cajasPorPallet"] and self.mont_int_libres > 0:
            self.buffer_cambio(b)
            bot, ml = 0, 0.0
            for _ in range(p["cajasPorPallet"]):
                c = b.cajas.popleft()
                bot += c["bot"]
                ml += c["ml"]
            b.n -= p["cajasPorPallet"]
            self.cajas_prod += p["cajasPorPallet"]
            self.botellas_ok += bot
            self.ml_ok += ml
            self._prod_hora += p["cajasPorPallet"]
            self._ml_hora += ml
            self.pallets_formados += 1
            self.uso_mi()
            self.mont_int_libres -= 1
            ida = self.emp("viaje", self.g["interno"], lambda: Gen.erlang(self.g["interno"], *p["viajeInterno"]))
            self.push(self.t + ida, LLEGA_PALLET, self.pallets_formados)
            self.push(self.t + 2 * ida, VUELVE_MONT, self.pallets_formados)
            self.reintentar_salida(len(self.m) - 1)

    # ---- despacho ----
    def registrar_cola(self):
        self.area_cola += len(self.cola) * (self.t - self.ult_cola)
        self.ult_cola = self.t

    def llega_camion(self):
        p = self.p
        self.camion_id += 1
        c = dict(id=self.camion_id, llega=self.t, pedido=Gen.empirica(self.g["pedido"], p["pedido"]), anden=-1)
        self.registrar_cola()
        self.cola.append(c)
        self.camiones[c["id"]] = c
        self.cola_max = max(self.cola_max, len(self.cola))
        self.push(self.t + Gen.exponencial(self.g["camion"], p["llegadaCamion"]), CAMION)
        self.cargar()

    def cargar(self):
        p = self.p
        while self.cola and self.andenes_libres > 0 and self.mont_des_libres > 0 and self.stock >= self.cola[0]["pedido"]:
            self.registrar_cola()
            c = self.cola.popleft()
            self.uso_des()
            self.andenes_libres -= 1
            self.mont_des_libres -= 1
            self.stock -= c["pedido"]
            self.stock_min = min(self.stock_min, self.stock)
            d = self.emp("carga", self.g["carga"], lambda: Gen.normal(self.g["carga"], *p["carga"]))
            if d < 0.5:
                d = 0.5
            k = self.anden_uso.index(False)
            self.anden_uso[k] = True
            c["anden"] = k
            self.esperas.append(self.t - c["llega"])
            self.push(self.t + d, FIN_CARGA, c["id"])

    def fin_carga(self, ident):
        c = self.camiones.pop(ident)
        self.anden_uso[c["anden"]] = False
        self.uso_des()
        self.andenes_libres += 1
        self.mont_des_libres += 1
        self.atendidos += 1
        self.pallets_despachados += c["pedido"]
        self.cargar()

    # ---- motor ----
    def avanzar_hasta(self, t_fin):
        fel = self.fel
        while fel and fel[0][0] <= t_fin:
            t, _, tipo, a, b = heapq.heappop(fel)
            self.t = t
            self.eventos += 1
            if tipo == ENTRADA:
                mq = self.m[a]
                if b == mq.epoca:
                    mq.entrada_prog = False
                    self.intentar_entrada(a)
            elif tipo == SALIDA:
                mq = self.m[a]
                if b == mq.epoca and mq.arriba and mq.n_dentro and mq.dentro[mq.cabeza][1] <= self.t + 1e-12:
                    self.salida(mq)
            elif tipo == FALLA:
                self.fallar(self.m[a])
            elif tipo == REPARA:
                self.reparar(self.m[a])
            elif tipo == CAMION:
                self.llega_camion()
            elif tipo == FIN_CARGA:
                self.fin_carga(a)
            elif tipo == LLEGA_PALLET:
                self.stock += self.p["cajasPorPallet"]
                self.cargar()
            elif tipo == VUELVE_MONT:
                self.uso_mi()
                self.mont_int_libres += 1
                self.paletizar()
            elif tipo == MUESTRA:
                self.serie_hora.append(dict(hora=len(self.serie_hora) + 1, cajas=self._prod_hora, hl=self._ml_hora / 1e5,
                                            stock=self.stock, cola=len(self.cola)))
                self._prod_hora, self._ml_hora = 0, 0.0
                self.push(self.t + 60, MUESTRA)
        self.t = max(self.t, t_fin)

    def correr(self):
        self.avanzar_hasta(self.horizonte)
        return self.resultados()

    def uso_mi(self):
        # ocupación de montacargas internos (área bajo la curva de montacargas ocupados)
        self.area_mi = getattr(self, "area_mi", 0.0) + (self.p["montacargasInternos"] - self.mont_int_libres) * (self.t - getattr(self, "ult_mi", 0.0))
        self.ult_mi = self.t

    def resultados(self):
        T = self.t
        self.uso_mi()
        uso_mont_int = self.area_mi / (self.p["montacargasInternos"] * T) if T > 0 else 0.0
        self.uso_des()
        uso_despacho = self.area_des / (self.p["montacargasDespacho"] * T) if T > 0 else 0.0
        for b in self.b:
            self.buffer_cambio(b)

        def cola_entrada(i):   # Lq = área/T; Wq por la ley de Little (Wq = Lq/λ)
            if i == 0:
                return dict(Lq=0.0, Wq=0.0)
            mq, a = self.m[i], self.b[i - 1].area
            ent = mq.procesadas + mq.n_dentro
            return dict(Lq=a / T, Wq=a / ent if ent else 0.0)
        for mq in self.m:
            mq.t_estado[mq.estado] += T - mq.desde
            mq.desde = T
        self.registrar_cola()
        ll = self.m[3]
        nominal = 1 / ll.s
        disp = 1 - ll.t_estado[ENFALLA] / T
        operando = T - ll.t_estado[ENFALLA]
        rend = ll.procesadas / (nominal * operando) if operando > 0 else 0
        calidad = 1 - self.rech_fbi / self.botellas_llenadas if self.botellas_llenadas else 1
        wq = sum(self.esperas) / len(self.esperas) if self.esperas else 0
        return dict(
            replica=self.replica + 1, cajas=self.cajas_prod, botellas=self.botellas_ok, hl=self.ml_ok / 1e5,
            oee=disp * rend * calidad, disponibilidad=disp, rendimiento=rend, calidad=calidad,
            paradasLlenadora=ll.fallas, minParadaLlenadora=ll.t_estado[ENFALLA],
            rechazoEBI=self.rech_ebi, rechazoFBI=self.rech_fbi,
            camionesAtendidos=self.atendidos, esperaCamion=wq, colaMax=self.cola_max, colaMedia=self.area_cola / T,
            stockFinal=self.stock, stockMin=self.stock_min, eventos=self.eventos,
            usoMontInt=uso_mont_int,
            maquinas=[dict(nombre=mq.d["nombre"], procesadas=mq.procesadas, fallas=mq.fallas,
                           pct=[x / T for x in mq.t_estado], rho=mq.t_estado[PROC] / T, **cola_entrada(mq.i)) for mq in self.m],
            serieHora=list(self.serie_hora), usoDespacho=uso_despacho,
            lotes=self.pallets_formados, lqLlenadora=cola_entrada(3)["Lq"], wqLlenadora=cola_entrada(3)["Wq"],
            cajasDespachadas=self.pallets_despachados,
        )


def parametros_escenario(clave, extra=None):
    d = dict(ESCENARIOS[clave]["cambios"])
    d.update(extra or {})
    return d


def correr_replicas(clave, r, extra=None):
    return [Modelo(replica=j, parametros=parametros_escenario(clave, extra)).correr() for j in range(r)]


def corrida_larga(horas, extra=None, replica=0):
    m = Modelo(replica=replica, parametros=dict(extra or {}), horizonte=horas * 60)
    m.correr()
    return m.serie_hora
