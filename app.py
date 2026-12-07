"""Salikartta – Flask-palvelin ja REST-rajapinta kansanedustajien dataan.

Käynnistys:  flask --app app run
"""
import json
from pathlib import Path

from flask import Flask, abort, jsonify, request

from sorttaus import filter_members, sort_members  # Kassun lajittelutyökalu

HAKEMISTO = Path(__file__).parent
DATA = HAKEMISTO / "data"

app = Flask(__name__, static_folder="static", static_url_path="")
app.json.ensure_ascii = False  # ääkköset sellaisenaan JSON-vastauksiin

with open(DATA / "mps.json", encoding="utf-8") as f:
    EDUSTAJAT = json.load(f)

# Kassun työkalun Wikidatasta hakemat lisätiedot (python sorttaus.py).
# Sivu toimii myös ilman tiedostoa, silloin lisätiedot ovat tyhjiä.
LISATIETOTIEDOSTO = DATA / "seating_enriched.json"
LISATIEDOT = {}
if LISATIETOTIEDOSTO.exists():
    with open(LISATIETOTIEDOSTO, encoding="utf-8") as f:
        LISATIEDOT = {m["hetekaId"]: m for m in json.load(f)}

for e in EDUSTAJAT:
    lisa = LISATIEDOT.get(e["personNumber"], {})
    e["sukupuoli"] = lisa.get("sukupuoli")
    e["syntymaaika"] = lisa.get("syntymaaika")
    e["ika"] = lisa.get("ika")
    e["koulutus"] = lisa.get("koulutus") or []
    e["ammatti"] = lisa.get("ammatti") or []

LAJITTELUT = {"paikka", "sukunimi", "ika", "sukupuoli", "puolue", "vaalipiiri"}

# Puoluekoodi -> {nimi, lyhenne, vari}. Sama tiedosto on käytössä myös
# selaimessa, kun sivua katsotaan ilman palvelinta (ks. static/js/api.js).
with open(DATA / "puolueet.json", encoding="utf-8") as f:
    PUOLUEET = json.load(f)
TUNTEMATON_VARI = "#8A93A3"

# Hallituspuolue = puolue, jolla on vähintään yksi ministeri.
HALLITUS = {e["party"] for e in EDUSTAJAT if e["minister"]}

PUHEMIESPAIKKA = 0
ENEMMISTORAJA = len(EDUSTAJAT) // 2 + 1


def puolue_tiedot(koodi):
    """Puolueen nimi, lyhenne ja väri. Tuntematon koodi ei kaada sovellusta."""
    tiedot = PUOLUEET.get(koodi, {"nimi": koodi, "lyhenne": koodi.upper(), "vari": TUNTEMATON_VARI})
    return {"koodi": koodi, **tiedot, "hallitus": koodi in HALLITUS}


def tyokalumuoto(e):
    """Edustaja siinä muodossa, jota sorttaus.py käyttää (firstname, lastname, vaalipiiri...).

    Vaalipiiri otetaan kurssin datasta: Wikidatassa se voi olla myöhemmältä vaalikaudelta.
    """
    return {**e, "firstname": e["first"], "lastname": e["last"], "vaalipiiri": e["constituency"]}


@app.get("/")
def etusivu():
    """Jaminan etusivu. Salikartta on osoitteessa /index.html."""
    return app.send_static_file("etusivu.html")


@app.get("/api/edustajat")
def edustajat():
    """Kaikki edustajat paikkanumerojärjestyksessä.

    Valinnaiset suodattimet: ?puolue=sd&vaalipiiri=Helsinki&ministeri=1
      &sukupuoli=nainen&ika_min=30&ika_max=50&koulutus=maisteri&ammatti=opettaja&haku=nimi
    Lajittelu: ?lajittelu=ika&laskeva=1
    """
    a = request.args
    lajittelu = a.get("lajittelu", "paikka")
    if lajittelu not in LAJITTELUT:
        return jsonify({"virhe": f"Tuntematon lajittelu. Käytä: {', '.join(sorted(LAJITTELUT))}"}), 400

    tulos = EDUSTAJAT
    if puolue := request.args.get("puolue"):
        tulos = [e for e in tulos if e["party"] == puolue]
    if vaalipiiri := request.args.get("vaalipiiri"):
        tulos = [e for e in tulos if e["constituency"] == vaalipiiri]
    if request.args.get("ministeri") == "1":
        tulos = [e for e in tulos if e["minister"]]

    loydetyt = filter_members(
        [tyokalumuoto(e) for e in tulos],
        gender=a.get("sukupuoli"),
        min_age=a.get("ika_min", type=int),
        max_age=a.get("ika_max", type=int),
        education_query=a.get("koulutus"),
        occupation_query=a.get("ammatti"),
        name_query=a.get("haku"),
    )
    jarjestetyt = sort_members(loydetyt, sort_by=lajittelu, descending=a.get("laskeva") == "1")
    kaikki = {e["personNumber"]: e for e in EDUSTAJAT}
    return jsonify([kaikki[m["personNumber"]] for m in jarjestetyt])


@app.get("/api/edustajat/<int:nro>")
def edustaja(nro):
    """Yksi edustaja personNumberin perusteella, tai 404."""
    for e in EDUSTAJAT:
        if e["personNumber"] == nro:
            return jsonify(e)
    abort(404)


@app.get("/api/puolueet")
def puolueet():
    """Puolueet paikkamäärineen suurimmasta pienimpään."""
    paikat = {}
    for e in EDUSTAJAT:
        paikat[e["party"]] = paikat.get(e["party"], 0) + 1
    tulos = [{**puolue_tiedot(k), "paikat": n} for k, n in paikat.items()]
    tulos.sort(key=lambda p: (-p["paikat"], p["koodi"]))
    return jsonify(tulos)


@app.get("/api/vaalipiirit")
def vaalipiirit():
    """Vaalipiirit aakkosjärjestyksessä (suodatinvalikkoa varten)."""
    return jsonify(sorted({e["constituency"] for e in EDUSTAJAT}))


@app.get("/api/sali")
def sali():
    """Hallitus vs. oppositio ja puhemies."""
    hallitus = sum(1 for e in EDUSTAJAT if e["party"] in HALLITUS)
    puhemies = next((e for e in EDUSTAJAT if e["seatNumber"] == PUHEMIESPAIKKA), None)
    return jsonify({
        "yhteensa": len(EDUSTAJAT),
        "hallitus": hallitus,
        "oppositio": len(EDUSTAJAT) - hallitus,
        "enemmistoraja": ENEMMISTORAJA,
        "hallituspuolueet": [puolue_tiedot(k) for k in sorted(HALLITUS)],
        "puhemies": puhemies,
    })


@app.errorhandler(404)
def ei_loydy(_virhe):
    if request.path.startswith("/api/"):
        return jsonify({"virhe": "Ei löydy"}), 404
    return "Sivua ei löydy", 404


if __name__ == "__main__":
    app.run(debug=True)
