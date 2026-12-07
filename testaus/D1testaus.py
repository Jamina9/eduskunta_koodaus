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

from __future__ import annotations

import pytest
import eduskunta


@pytest.fixture
def sample_members() -> list[dict]:
    return [
        {
            "hetekaId": 101,
            "firstname": "Matti",
            "lastname": "Meikäläinen",
            "party": "KOK",
            "seatNumber": 12,
            "minister": False,
            "sukupuoli": "mies",
            "syntymaaika": "1980-05-10",
            "ika": 46,
            "vaalipiiri": "Uudenmaan vaalipiiri",
            "koulutus": ["filosofian maisteri"],
            "ammatti": ["ekonomisti"],
        },
        {
            "hetekaId": 102,
            "firstname": "Aino",
            "lastname": "Virtanen",
            "party": "KOK",
            "seatNumber": 45,
            "minister": True,
            "sukupuoli": "nainen",
            "syntymaaika": "1975-02-20",
            "ika": 51,
            "vaalipiiri": "Helsingin vaalipiiri",
            "koulutus": ["oikeustieteen kandidaatti"],
            "ammatti": ["juristi"],
        },
        {
            "hetekaId": 103,
            "firstname": "Pekka",
            "lastname": "Korhonen",
            "party": "KOK",
            "seatNumber": 88,
            "minister": False,
            "sukupuoli": "mies",
            "syntymaaika": "1990-11-01",
            "ika": 36,
            "vaalipiiri": "Helsingin vaalipiiri",
            "koulutus": [],
            "ammatti": [],
        },
        {
            "hetekaId": 104,
            "firstname": "Sanna",
            "lastname": "Lahtinen",
            "party": "SDP",
            "seatNumber": 5,
            "minister": False,
            "sukupuoli": "nainen",
            "syntymaaika": "1985-07-15",
            "ika": 41,
            "vaalipiiri": "Pirkanmaan vaalipiiri",
            "koulutus": ["valtiotieteiden maisteri"],
            "ammatti": ["tutkija"],
        },
        {
            "hetekaId": 105,
            "firstname": "Juha",
            "lastname": "Nieminen",
            "party": "KOK",
            "seatNumber": 199,
            "minister": False,
            "sukupuoli": None,
            "syntymaaika": None,
            "ika": None,
            "vaalipiiri": None,
            "koulutus": [],
            "ammatti": [],
        },
    ]


@pytest.mark.parametrize("party_input", ["KOK", "kok", "  KoK  "])
def test_filter_members_by_party_is_case_and_whitespace_insensitive(sample_members, party_input):
    result = eduskunta.filter_members(sample_members, parties=[party_input])

    assert len(result) == 4
    assert all(m["party"] == "KOK" for m in result)


def test_filter_members_by_party_and_district_substring(sample_members):
    result = eduskunta.filter_members(
        sample_members,
        parties=["KOK"],
        districts=["helsingin"],
    )

    assert len(result) == 2
    assert {m["lastname"] for m in result} == {"Virtanen", "Korhonen"}


def test_sort_members_by_district_orders_alphabetically_and_puts_none_last(sample_members):
    kok_members = eduskunta.filter_members(sample_members, parties=["KOK"])
    sorted_members = eduskunta.sort_members(kok_members, sort_by="vaalipiiri", descending=False)

    districts = [m.get("vaalipiiri") for m in sorted_members]
    assert districts == [
        "Helsingin vaalipiiri",
        "Helsingin vaalipiiri",
        "Uudenmaan vaalipiiri",
        None,
    ]

    # Saman vaalipiirin sisällä aakkosjärjestys sukunimen mukaan (Korhonen ennen Virtanen)
    helsinki_lastnames = [m["lastname"] for m in sorted_members[:2]]
    assert helsinki_lastnames == ["Korhonen", "Virtanen"]


def test_sort_members_by_district_descending_still_keeps_none_last(sample_members):
    kok_members = eduskunta.filter_members(sample_members, parties=["KOK"])
    sorted_members = eduskunta.sort_members(kok_members, sort_by="vaalipiiri", descending=True)

    districts = [m.get("vaalipiiri") for m in sorted_members]
    assert districts == [
        "Uudenmaan vaalipiiri",
        "Helsingin vaalipiiri",
        "Helsingin vaalipiiri",
        None,
    ]


@pytest.mark.parametrize("invalid_party", ["VIHR", "OLEMATON", "", "   "])
def test_filter_members_unknown_or_blank_party(sample_members, invalid_party):
    result = eduskunta.filter_members(sample_members, parties=[invalid_party])

    # Huom: tyhjä merkkijono listassa ohitetaan filter_membersissä, jolloin palautuu kaikki
    if not invalid_party.strip():
        assert len(result) == len(sample_members)
    else:
        assert result == []


def test_empty_input_list_works_without_errors():
    filtered = eduskunta.filter_members([], parties=["KOK"])
    sorted_result = eduskunta.sort_members(filtered, sort_by="vaalipiiri")
    assert sorted_result == []


def test_invalid_sort_key_raises_value_error(sample_members):
    with pytest.raises(ValueError):
        eduskunta.sort_members(sample_members, sort_by="maakunta")

import eduskunta

test_data = [
    {"firstname": "Aino", "lastname": "Virtanen", "party": "KOK", "vaalipiiri": "Helsingin vaalipiiri"},
    {"firstname": "Pekka", "lastname": "Korhonen", "party": "KOK", "vaalipiiri": "Helsingin vaalipiiri"},
    {"firstname": "Matti", "lastname": "Meikäläinen", "party": "KOK", "vaalipiiri": "Uudenmaan vaalipiiri"},
    {"firstname": "Juha", "lastname": "Nieminen", "party": "KOK", "vaalipiiri": None},
    {"firstname": "Sanna", "lastname": "Lahtinen", "party": "SDP", "vaalipiiri": "Pirkanmaan vaalipiiri"},
]

# 1. Puoluehaku (isot/pienet kirjaimet ja välilyönnit)
kok = eduskunta.filter_members(test_data, parties=["  KoK  "])
assert len(kok) == 4

# 2. Vaalipiirien mukainen lajittelu + sama vaalipiiri sukunimen mukaan + None loppuun
jarjestetty = eduskunta.sort_members(kok, sort_by="vaalipiiri")
assert [m["vaalipiiri"] for m in jarjestetty] == [
    "Helsingin vaalipiiri",
    "Helsingin vaalipiiri",
    "Uudenmaan vaalipiiri",
    None,
]
assert [m["lastname"] for m in jarjestetty[:2]] == ["Korhonen", "Virtanen"]

# 3. Laskeva järjestys (None pysyy silti lopussa)
laskeva = eduskunta.sort_members(kok, sort_by="vaalipiiri", descending=True)
assert [m["vaalipiiri"] for m in laskeva] == [
    "Uudenmaan vaalipiiri",
    "Helsingin vaalipiiri",
    "Helsingin vaalipiiri",
    None,
]

# 4. Puolue + vaalipiirisuodatus yhdessä
helsinki_kok = eduskunta.filter_members(test_data, parties=["KOK"], districts=["helsingin"])
assert [m["lastname"] for m in helsinki_kok] == ["Virtanen", "Korhonen"]

# 5. Tuntematon puolue ja tyhjä lista
assert eduskunta.filter_members(test_data, parties=["EIOLE"]) == []
assert eduskunta.sort_members([], sort_by="vaalipiiri") == []

print("Kaikki testit läpi!")

