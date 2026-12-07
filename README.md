# Salikartta – eduskunta_koodaus

Ryhmän yhteinen repo, johon tallennetaan Tietojärjestelmien kehittäminen -kurssilla (TX00CN62-3012) tehtävän ryhmätyön osuudet.

**Salikartta** on selaimessa toimiva sovellus, joka näyttää eduskunnan 200 kansanedustajaa täysistuntosalin kartalla. Paikkaa klikkaamalla näkee edustajan tiedot, ja edustajia voi suodattaa puolueen, vaalipiirin, ministeriyden ja nimen mukaan.

## ▶ Katso projektia

**https://jamina9.github.io/eduskunta_koodaus/**

Linkki näyttää aina `main`-haaran uusimman version, eikä sen katsomiseen tarvitse asentaa mitään. Ilman Flask-palvelinta sivu lukee datan suoraan `mps.json`- ja `puolueet.json`-tiedostoista.

> Sivu julkaistaan GitHub Pagesilla (`main`, kansio `/ (root)`) ja päivittyy 1–2 minuutissa, kun `main` muuttuu.

### Demo: Tilastot-sivu

**https://claude.ai/artifact/UGq4NhE1pxHE858CSQtVcZ**

Kokeilu tulevasta Tilastot-sivusta (sprintti 4): äänestykset salikartalla, puolueiden samanmielisyys, läsnäolo, puheenvuorot, ikä ja sukupuoli. Data on haettu Eduskunnan avoimesta datasta (avoindata.eduskunta.fi, CC BY 4.0) vaalikaudelta 2019–2023. Demo ei vielä ole osa sovellusta.

## Tiimi

Roolit vaihtuvat sprinteittäin. Sprintti 3 (30.11.–6.12.2026):

| Rooli | Nimi |
|---|---|
| Product Owner | Aleksi Manssila |
| Scrum Master | Julia Nirhamo |
| Kehittäjät | Edla Vensu, Jamina Mäkinen, Kasperi Toivio |

Aiemmin: sprintti 1 PO Kasperi Toivio, SM Jamina Mäkinen; sprintti 2 PO Julia Nirhamo, SM Kasperi Toivio.

Product backlog, sprint backlogit ja retrot ovat tiimin Excelissä *Scrum pohjat.xlsx*.

## Tiedostot

```
eduskunta_koodaus/
├── index.html            # ohjaa etusivulle (GitHub Pages)
├── app.py                # Flask-palvelin + REST-rajapinta
├── test_app.py           # rajapinnan testit
├── requirements.txt
├── data/mps.json              # DATA: 200 kansanedustajaa (kurssin datapaketti)
├── data/puolueet.json         # puolueiden nimet, lyhenteet ja värit
├── data/seating.json          # istumajärjestys mps.json:sta johdettuna
├── sorttaus.py           # Kassun haku- ja lajittelutyökalu (myös komentorivillä)
├── data/seating_enriched.json # sorttaus.py:n Wikidatasta hakemat lisätiedot
├── static/
│   ├── kuvat/            # puoluetunnukset, edustajakuvat, tyhjät kuvat
│   ├── etusivu.html      # Jaminan etusivu
│   ├── index.html        # Salikartta-sivu
│   ├── css/style.css
│   └── js/
│       ├── api.js        # datan haku (Flask-rajapinta tai suoraan tiedostoista)
│       └── salikartta.js # salin piirto, paikkanapit, suodattimet
└── docs/
    └── aleksi-sprint2.md # Aleksin sprintti 2 -devausvaiheet
```

## Data

- **`mps.json`** on kurssin datapaketti (https://users.metropolia.fi/~peterh/mps.json). Kentät: `personNumber, seatNumber, first, last, party, minister, picture, twitter, bornYear, constituency`.
- Data on **vaalikaudelta 2019–2023**, joten hallituspuolueet ovat SDP, KESK, VIHR, VAS ja RKP. Hallitusta ei ole kovakoodattu, vaan se päätellään datasta: hallituspuolue on puolue, jolla on vähintään yksi ministeri.
- `seatNumber` 0 on puhemies. Paikat 1–199 kulkevat salissa rivi kerrallaan edestä taakse ja vasemmalta oikealle.
- Kuvat: 129 edustajalla on kuva (Edlan paketti, yhdistetty `personNumber`illa ja pienennetty). Muille 71:lle näytetään tyhjä kuva sukupuolen mukaan. Paketti on nykyiseltä vaalikaudelta, joten kaikkia 2019–2023 edustajia siinä ei ole.

- **`seating_enriched.json`** on Kassun `sorttaus.py`:n tuottama: `sukupuoli, syntymaaika, ika, vaalipiiri, koulutus, ammatti` (Wikidata, haettu 30.11.2026). Ikä on hakupäivän ikä, joten päivitä tiedosto tarvittaessa: `python sorttaus.py` → valinta 10.
- Vaalipiiri näytetään aina kurssin datasta, koska Wikidatassa se voi olla myöhemmältä vaalikaudelta. Koulutus puuttuu Wikidatasta 115 edustajalta, ja muu ammatti kuin poliitikko löytyy 70:ltä.

## Aja omalla koneella

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
flask --app app run                # http://127.0.0.1:5000
python -m unittest -v              # testit
```

### REST-rajapinta

| Endpoint | Palauttaa |
|---|---|
| `GET /api/edustajat` | kaikki edustajat paikkajärjestyksessä; suodattimet `?puolue=sd&vaalipiiri=Helsinki&ministeri=1&sukupuoli=nainen&ika_min=30&ika_max=50&ammatti=opettaja&koulutus=maisteri&haku=nimi`; järjestys `?lajittelu=ika&laskeva=1` (`paikka, sukunimi, ika, sukupuoli, puolue, vaalipiiri`) |
| `GET /api/edustajat/<personNumber>` | yksi edustaja tai 404 |
| `GET /api/puolueet` | `koodi, nimi, lyhenne, vari, paikat, hallitus` |
| `GET /api/vaalipiirit` | vaalipiirit aakkosjärjestyksessä |
| `GET /api/sali` | hallitus/oppositio-paikat, enemmistöraja, hallituspuolueet, puhemies |

### Suodatus muista skripteistä

```js
window.salikartta.asetaSuodatin({ puolue: 'kok', vaalipiiri: 'Uusimaa' }); // palauttaa osumien määrän
window.salikartta.haeSuodatus().osumat;                                     // suodatetut edustajat
window.salikartta.tyhjennaSuodattimet();
```

## Työtapa

1. `git pull` ja oma haara: `git checkout -b <nimi>/<ominaisuus>`
2. Commitit pieninä ja kuvaavina
3. Pull request → yksi tiimiläinen katselmoi → merge `main`-haaraan
4. Merkitse tehtävä Exceliin tilaan *Done*

## Tilanne

| Ominaisuus | User story | Tila |
|---|---|---|
| Datan integrointi (Flask + REST) | – | ✅ |
| Salikartta paikkanumeron mukaan | ID 14 | ✅ |
| Hallitus/oppositio salikartassa | ID 9 (salikarttaosuus) | ✅ |
| Ministerit listana ("Vain ministerit" -suodatin) | ID 9 | ✅ |
| Edustajalista vaalipiireittäin, puolueen mukaan rajattuna | ID 1 | ✅ |
| Suodattimet: puolue, vaalipiiri, ikä, sukupuoli, nimi | ID 3 | ✅ |
| Ammattihaku | ID 11 | ✅ |
| Jaminan etusivu | – | ✅ |
| Mobiilinäkymä | – | ✅ |
| Edustajien kuvat ja puoluetunnukset | ID 5 / ID 12 (osittain) | ✅ |
| Kahden edustajan vertailu | ID 10 | 🔜 sprintti 3 |
