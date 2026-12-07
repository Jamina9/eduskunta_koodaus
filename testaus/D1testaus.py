import pytest


def hae_edustajat_puolueittain_ja_piireittain(edustajat, haettu_puolue):
    puolue_norm = haettu_puolue.strip().lower()
    tulos = {}

    for edustaja in edustajat:
        if edustaja["puolue"].strip().lower() == puolue_norm:
            piiri = edustaja["vaalipiiri"]
            tulos.setdefault(piiri, []).append(edustaja["nimi"])

    return tulos


@pytest.fixture
def testidata():
    return [
        {"nimi": "Aino Virtanen", "puolue": "Puolue A", "vaalipiiri": "Helsinki"},
        {"nimi": "Mikko Korhonen", "puolue": "Puolue A", "vaalipiiri": "Uusimaa"},
        {"nimi": "Liisa Nieminen", "puolue": "Puolue A", "vaalipiiri": "Helsinki"},
        {"nimi": "Juha Mäkinen", "puolue": "Puolue B", "vaalipiiri": "Helsinki"},
        {"nimi": "Sari Koskinen", "puolue": "Puolue C", "vaalipiiri": "Pirkanmaa"},
    ]


def test_haku_luokittelee_edustajat_vaalipiireittain(testdata):

    tulos = hae_edustajat_puolueittain_ja_piireittain(testdata, "Puolue A")


    assert set(tulos.keys()) == {"Helsinki", "Uusimaa"}
    assert tulos["Helsinki"] == ["Aino Virtanen", "Liisa Nieminen"]
    assert tulos["Uusimaa"] == ["Mikko Korhonen"]


def test_haku_tuntemattomalla_puolueella_palauttaa_tyhjan(testdata):
    tulos = hae_edustajat_puolueittain_ja_piireittain(testdata, "Olematon Puolue")
    assert tulos == {}


def test_haku_on_kirjainkoosta_riippumaton(testdata):
    tulos = hae_edustajat_puolueittain_ja_piireittain(testdata, "  puolue a  ")
    assert "Helsinki" in tulos
    assert "Uusimaa" in tulos