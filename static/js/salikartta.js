// Salikartta: salin piirto (vaihe 5) ja paikkanappien toiminta (vaihe 6).
// Sama ?v=-versio kuin tällä tiedostolla, jotta tiedostot ovat aina samasta julkaisusta.
const { haeEdustajat, haePuolueet, haeVaalipiirit, haeSali, haeKuvalista } =
  await import(`./api.js${new URL(import.meta.url).search}`);

const PUHEMIESPAIKKA = 0;

// Sovelluksen tila yhdessä paikassa.
const tila = {
  edustajat: [],          // paikkajärjestyksessä
  puolueet: new Map(),    // koodi -> { nimi, lyhenne, vari, hallitus, paikat }
  kuvat: new Set(),       // personNumberit, joilla on kuva
  valittu: null,          // valittu edustaja
  // Suodattimet (vaihe 7). Muuta näitä vain asetaSuodatin()-funktiolla.
  puolue: null,           // puoluekoodi, esim. 'sd', tai null = kaikki
  vaalipiiri: '',         // '' = kaikki
  vainMinisterit: false,
  haku: '',               // nimihaku, kirjainkoolla ei väliä
  // Kassun sorttaustyökalun ehdot (sorttaus.py)
  sukupuoli: '',          // 'mies' | 'nainen' | ''
  ikaMin: null,           // numero tai null
  ikaMax: null,
  koulutus: '',           // osa tutkinnon tai oppilaitoksen nimestä
  ammatti: '',            // osa ammatin nimestä
  // Edustajalistan järjestys
  lajittelu: 'sukunimi',
  laskeva: false,
};

const OLETUSSUODATTIMET = {
  puolue: null, vaalipiiri: '', vainMinisterit: false, haku: '',
  sukupuoli: '', ikaMin: null, ikaMax: null, koulutus: '', ammatti: '',
};

const $ = (id) => document.getElementById(id);
const onMobiili = () => matchMedia('(max-width: 720px)').matches; // sama raja kuin style.css

/* ---------------- Geometria ---------------- */

/**
 * Rivien paikkamäärät edestä taakse. Päätelty mps.json-datasta: paikat 1–199
 * kulkevat rivi kerrallaan vasemmalta oikealle, ja jokaisella rivillä puolueet
 * ovat järjestyksessä vasemmistosta oikeistoon (vas, sd, vihr, kesk, r, kd, kok, ps).
 * Uusi rivi alkaa siitä, missä järjestys "hyppää" takaisin vasemmalle.
 */
export const RIVIT = [16, 22, 26, 32, 30, 29, 26, 18];

/**
 * Laskee sijainnit paikoille puoliympyrän riveille.
 * Palauttaa listan, jonka indeksi = paikkanumero - 1: ensin eturivi
 * vasemmalta oikealle, sitten seuraava rivi jne.
 * left/top ovat prosentteja salikartan laatikosta.
 */
export function laskePaikat(rivit = RIVIT) {
  const paikat = [];
  rivit.forEach((n, k) => {
    const r = 0.36 + k * (0.64 / (rivit.length - 1)); // säde: eturivi sisimpänä
    for (let j = 0; j < n; j++) {
      const t = Math.PI * (1 - j / (n - 1)); // vasemmalta (π) oikealle (0)
      paikat.push({ rivi: k + 1, left: 50 + r * Math.cos(t) * 44, top: 90 - r * Math.sin(t) * 86 });
    }
  });
  return paikat;
}

/* ---------------- Apufunktiot ---------------- */

const puolueOf = (e) =>
  tila.puolueet.get(e.party) ?? { nimi: e.party, lyhenne: e.party.toUpperCase(), vari: '#8A93A3' };

const koko_nimi = (e) => `${e.first} ${e.last}`;
/** Edustajan kuva, tai sukupuolen mukainen tyhjä kuva, tai null (nimikirjaimet). */
function kuvaOsoite(e) {
  if (tila.kuvat.has(e.personNumber)) return `kuvat/edustajat/${e.personNumber}.jpg`;
  return { mies: 'kuvat/tyhja-mies.jpg', nainen: 'kuvat/tyhja-nainen.jpg' }[e.sukupuoli] ?? null;
}

/** Puolueen tunnus. Koristeellinen: puolueen nimi on aina tekstinä vieressä. */
function puoluelogo(koodi) {
  const img = document.createElement('img');
  img.className = 'logo-kuva';
  img.src = `kuvat/puolueet/${koodi}.jpg`;
  img.alt = '';
  img.addEventListener('error', () => img.remove());
  return img;
}

const nimikirjaimet = (e) => `${e.first[0] ?? ''}${e.last[0] ?? ''}`.toUpperCase();

/** Tumma vai valkoinen teksti taustavärin päälle (WCAG-suhteellinen kirkkaus). */
function tekstivari(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.25 ? '#14181F' : '#FFFFFF';
}

function paikanNimi(e) {
  const p = puolueOf(e);
  const paikka = e.seatNumber === PUHEMIESPAIKKA ? 'Puhemies' : `Paikka ${e.seatNumber}`;
  return `${paikka}: ${koko_nimi(e)} (${p.lyhenne})`;
}

/** Osuuko edustaja nykyisiin suodattimiin. */
function osuu(e) {
  const haku = tila.haku.trim().toLocaleLowerCase('fi');
  const sisaltaa = (lista, hakusana) => {
    const h = hakusana.trim().toLocaleLowerCase('fi');
    return !h || lista.some((x) => x.toLocaleLowerCase('fi').includes(h));
  };
  return (
    (!tila.puolue || e.party === tila.puolue) &&
    (!tila.vaalipiiri || e.constituency === tila.vaalipiiri) &&
    (!tila.vainMinisterit || e.minister) &&
    (!haku || koko_nimi(e).toLocaleLowerCase('fi').includes(haku)) &&
    (!tila.sukupuoli || e.sukupuoli === tila.sukupuoli) &&
    (tila.ikaMin === null || (e.ika !== null && e.ika >= tila.ikaMin)) &&
    (tila.ikaMax === null || (e.ika !== null && e.ika <= tila.ikaMax)) &&
    sisaltaa(e.koulutus, tila.koulutus) &&
    sisaltaa(e.ammatti, tila.ammatti)
  );
}

/* ---------------- Suodatus (vaihe 7) ---------------- */

/**
 * Yhteinen rajapinta suodattimille. Sivun omat kontrollit ja Kassun
 * sort-työkalu kutsuvat tätä, jolloin kaikki ohjaavat samaa salia.
 *
 *   asetaSuodatin({ puolue: 'sd' })
 *   asetaSuodatin({ vaalipiiri: 'Helsinki', vainMinisterit: true })
 *   asetaSuodatin({ haku: 'marin' })
 *   asetaSuodatin({ sukupuoli: 'nainen', ikaMin: 30, ikaMax: 40, ammatti: 'opettaja' })
 *
 * Annetut kentät muuttuvat, muut pysyvät ennallaan. Palauttaa osumien määrän.
 */
export function asetaSuodatin(muutokset = {}) {
  for (const avain of Object.keys(muutokset)) {
    if (!(avain in OLETUSSUODATTIMET)) {
      console.warn(`asetaSuodatin: tuntematon suodatin "${avain}"`);
      continue;
    }
    tila[avain] = muutokset[avain] ?? OLETUSSUODATTIMET[avain];
  }
  paivitaSuodatinKontrollit();
  const osumia = paivitaSali();
  piirraLista();
  return osumia;
}

/** Palauttaa kaikki suodattimet oletuksiin. */
export function tyhjennaSuodattimet() {
  return asetaSuodatin({ ...OLETUSSUODATTIMET });
}

/** Nykyiset suodattimet (kopio) ja niihin osuvat edustajat. */
export function haeSuodatus() {
  const suodattimet = Object.fromEntries(Object.keys(OLETUSSUODATTIMET).map((k) => [k, tila[k]]));
  return { suodattimet, osumat: tila.edustajat.filter(osuu) };
}

/** Pitää sivupalkin kontrollit samassa tilassa kuin suodattimet. */
function paivitaSuodatinKontrollit() {
  for (const nappi of $('puoluelista').querySelectorAll('.puolue')) {
    nappi.setAttribute('aria-pressed', String(nappi.dataset.koodi === tila.puolue));
  }
  $('vaalipiiri').value = tila.vaalipiiri;
  $('vainMinisterit').checked = tila.vainMinisterit;
  for (const id of ['haku', 'sukupuoli', 'koulutus', 'ammatti', 'ikaMin', 'ikaMax']) {
    const arvo = String(tila[id] ?? '');
    if ($(id).value !== arvo) $(id).value = arvo;
  }
}

function kytkeSuodattimet() {
  $('puoluelista').addEventListener('click', (t) => {
    const nappi = t.target.closest('.puolue');
    if (!nappi) return;
    const koodi = nappi.dataset.koodi;
    asetaSuodatin({ puolue: tila.puolue === koodi ? null : koodi }); // toinen klikkaus poistaa
  });
  $('vaalipiiri').addEventListener('change', (t) => asetaSuodatin({ vaalipiiri: t.target.value }));
  $('vainMinisterit').addEventListener('change', (t) => asetaSuodatin({ vainMinisterit: t.target.checked }));
  $('haku').addEventListener('input', (t) => asetaSuodatin({ haku: t.target.value }));
  $('sukupuoli').addEventListener('change', (t) => asetaSuodatin({ sukupuoli: t.target.value }));
  for (const id of ['koulutus', 'ammatti']) {
    $(id).addEventListener('input', (t) => asetaSuodatin({ [id]: t.target.value }));
  }
  for (const id of ['ikaMin', 'ikaMax']) {
    // change eikä input: puoliksi kirjoitettu luku ei suodata kesken kirjoittamisen
    $(id).addEventListener('change', (t) =>
      asetaSuodatin({ [id]: t.target.value === '' ? null : Number(t.target.value) }));
  }
  $('tyhjenna').addEventListener('click', tyhjennaSuodattimet);
  $('lajittelu').addEventListener('change', (t) => { tila.lajittelu = t.target.value; piirraLista(); });
  $('suunta').addEventListener('click', () => { tila.laskeva = !tila.laskeva; piirraLista(); });
  $('edustajalista').addEventListener('click', (t) => {
    const nappi = t.target.closest('button[data-nro]');
    if (!nappi) return;
    valitse(Number(nappi.dataset.nro));
    if (!onMobiili()) $('paneeli').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}

/* ---------------- Salin piirto ---------------- */

function luoSali() {
  const sali = $('salikartta');
  sali.replaceChildren();

  const salissa = tila.edustajat.filter((e) => e.seatNumber !== PUHEMIESPAIKKA);
  const sijainnit = laskePaikat();
  if (sijainnit.length !== salissa.length) {
    console.warn(`Rivien paikkamäärä (${sijainnit.length}) ≠ edustajia salissa (${salissa.length})`);
  }

  salissa.forEach((e, i) => {
    const s = sijainnit[i];
    if (!s) return;
    const nappi = document.createElement('button');
    nappi.type = 'button';
    nappi.className = 'paikka';
    nappi.dataset.nro = e.personNumber;
    nappi.style.left = `${s.left.toFixed(2)}%`;
    nappi.style.top = `${s.top.toFixed(2)}%`;
    nappi.style.background = puolueOf(e).vari;
    nappi.setAttribute('aria-label', paikanNimi(e));
    nappi.setAttribute('aria-pressed', 'false');
    nappi.title = paikanNimi(e);
    sali.append(nappi);
  });

  const puhemies = tila.edustajat.find((e) => e.seatNumber === PUHEMIESPAIKKA);
  if (puhemies) {
    const nappi = document.createElement('button');
    nappi.type = 'button';
    nappi.className = 'puhemies';
    nappi.dataset.nro = puhemies.personNumber;
    nappi.setAttribute('aria-label', paikanNimi(puhemies));
    nappi.setAttribute('aria-pressed', 'false');
    nappi.title = paikanNimi(puhemies);
    const koroke = document.createElement('span');
    koroke.className = 'koroke';
    const teksti = document.createElement('span');
    teksti.className = 'teksti';
    teksti.textContent = 'Puhemies';
    nappi.append(koroke, teksti);
    sali.append(nappi);
  }
}

/** Päivittää valinnan ja himmennykset ilman että nappeja luodaan uudelleen. */
function paivitaSali() {
  let nakyvissa = 0;
  for (const nappi of $('salikartta').querySelectorAll('button')) {
    const e = tila.edustajat.find((x) => x.personNumber === Number(nappi.dataset.nro));
    const ok = osuu(e);
    if (ok) nakyvissa++;
    nappi.classList.toggle('himmea', !ok);
    nappi.setAttribute('aria-pressed', String(tila.valittu?.personNumber === e.personNumber));
  }
  $('nakyvissa').textContent = nakyvissa;
  $('yhteensa').textContent = tila.edustajat.length;
  return nakyvissa;
}

/* ---------------- Valittu edustaja -paneeli ---------------- */

function paivitaPaneeli() {
  const e = tila.valittu;
  $('paneeli').classList.toggle('auki', Boolean(e)); // mobiilin alakortti
  $('paneeliTyhja').hidden = Boolean(e);
  $('paneeliSisalto').hidden = !e;
  if (!e) return;

  const p = puolueOf(e);
  const kuva = $('pKuva');
  // Nimikirjaimet puolueen värillä näkyvät, jos kuvaa ei ole tai se ei lataudu.
  kuva.textContent = nimikirjaimet(e);
  kuva.style.background = p.vari;
  kuva.style.color = tekstivari(p.vari);

  const osoite = kuvaOsoite(e);
  if (osoite) {
    const img = document.createElement('img');
    img.src = osoite;
    img.alt = '';
    img.addEventListener('error', () => img.remove());
    kuva.append(img);
  }

  $('pNimi').textContent = koko_nimi(e);
  $('pPuolue').replaceChildren(puoluelogo(e.party), p.nimi);

  const puhemies = e.seatNumber === PUHEMIESPAIKKA;
  $('pMinisteri').hidden = !(e.minister || puhemies);
  $('pMinisteriTeksti').textContent = puhemies ? 'Puhemies' : 'Ministeri';

  $('pVaalipiiri').textContent = e.constituency;
  $('pPaikka').textContent = puhemies ? 'Puhemies' : e.seatNumber;
  // Wikidatan syntymäaika on tarkempi kuin kurssin datan pelkkä vuosi
  $('pVuosi').textContent = e.syntymaaika?.slice(0, 4) ?? e.bornYear;
  $('pIka').textContent = `${e.ika ?? new Date().getFullYear() - e.bornYear} v`;
  $('pAmmatti').textContent = ammatit(e) || '–';
  $('pKoulutus').textContent = e.koulutus.join(', ') || 'Ei tiedossa';

  const tw = $('pTwitter');
  const twOk = /^https:\/\/(www\.)?(twitter|x)\.com\//.test(e.twitter ?? '');
  tw.hidden = !twOk;
  if (twOk) tw.href = e.twitter;
}

/** Mobiilissa alakortti voi peittää salin: vieritetään sali kortin yläpuolelle. */
function vieritaSaliEsiin() {
  if (!onMobiili()) return;
  const peitto = $('salikartta').getBoundingClientRect().bottom + 8 - $('paneeli').getBoundingClientRect().top;
  if (peitto > 0) window.scrollBy({ top: peitto });
}

function valitse(personNumber) {
  tila.valittu = tila.edustajat.find((e) => e.personNumber === personNumber) ?? null;
  paivitaSali();
  paivitaPaneeli();
  if (tila.valittu) vieritaSaliEsiin();
}

/**
 * Puhelimessa paikat ovat pieniä, joten ohi osunut napautus valitsee
 * lähimmän paikan (enintään `sade` pikselin päästä). Käytössä vain kapealla näytöllä.
 */
function lahinPaikka(x, y, sade = 18) {
  let paras = null;
  let pieninEtaisyys = sade;
  for (const nappi of $('salikartta').querySelectorAll('.paikka')) {
    const r = nappi.getBoundingClientRect();
    const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    if (d <= pieninEtaisyys) { pieninEtaisyys = d; paras = nappi; }
  }
  return paras;
}

/* ---------------- Edustajalista (lajittelu kuten sorttaus.py) ---------------- */

const vertaaTekstia = (a, b) => a.localeCompare(b, 'fi');
const nimenMukaan = (a, b) => vertaaTekstia(a.last, b.last) || vertaaTekstia(a.first, b.first);

const LAJITTELUT = {
  sukunimi: nimenMukaan,
  ika: (a, b) => a.ika - b.ika || nimenMukaan(a, b),
  sukupuoli: (a, b) => vertaaTekstia(a.sukupuoli ?? '', b.sukupuoli ?? '') || nimenMukaan(a, b),
  puolue: (a, b) => vertaaTekstia(puolueOf(a).lyhenne, puolueOf(b).lyhenne) || nimenMukaan(a, b),
  vaalipiiri: (a, b) => vertaaTekstia(a.constituency, b.constituency) || nimenMukaan(a, b),
  paikka: (a, b) => a.seatNumber - b.seatNumber,
};

/** Väliotsikko, kun lista on lajiteltu ryhmittäin. */
const RYHMAT = {
  vaalipiiri: (e) => e.constituency,
  puolue: (e) => puolueOf(e).nimi,
  sukupuoli: (e) => ({ mies: 'Miehet', nainen: 'Naiset' })[e.sukupuoli] ?? 'Ei tiedossa',
};

/** "poliitikko" on kaikilla, joten se näytetään vain jos muuta ei ole. */
function ammatit(e) {
  const muut = e.ammatti.filter((x) => x !== 'poliitikko');
  return (muut.length ? muut : e.ammatti).join(', ');
}

function piirraLista() {
  const osumat = tila.edustajat.filter(osuu).sort(LAJITTELUT[tila.lajittelu]);
  if (tila.laskeva) osumat.reverse();

  $('suunta').textContent = tila.laskeva ? '↓ Laskeva' : '↑ Nouseva';

  const iat = osumat.map((e) => e.ika).filter((x) => x !== null);
  const keskiIka = iat.length ? (iat.reduce((s, x) => s + x, 0) / iat.length).toFixed(1).replace('.', ',') : '–';
  const naisia = osumat.filter((e) => e.sukupuoli === 'nainen').length;
  const miehia = osumat.filter((e) => e.sukupuoli === 'mies').length;
  const ministereita = osumat.filter((e) => e.minister).length;
  $('listaTilasto').textContent =
    `${osumat.length} edustajaa · keski-ikä ${keskiIka} v · naisia ${naisia}, miehiä ${miehia} · ministereitä ${ministereita}`;

  const el = (tagi, luokka, teksti) => Object.assign(document.createElement(tagi), { className: luokka, textContent: teksti ?? '' });
  const palat = [];
  let ryhma = null;
  for (const e of osumat) {
    const nimi = RYHMAT[tila.lajittelu]?.(e);
    if (nimi && nimi !== ryhma) {
      ryhma = nimi;
      const lkm = osumat.filter((x) => RYHMAT[tila.lajittelu](x) === nimi).length;
      const otsikko = el('h3', 'listaryhma', `${nimi} (${lkm})`);
      if (tila.lajittelu === 'puolue') otsikko.prepend(puoluelogo(e.party));
      palat.push(otsikko);
    }
    const p = puolueOf(e);
    const nappi = el('button', 'edustajarivi');
    nappi.type = 'button';
    nappi.dataset.nro = e.personNumber;
    const pallo = el('span', 'pallo');
    pallo.style.background = p.vari;
    pallo.setAttribute('aria-hidden', 'true');
    nappi.append(
      pallo,
      el('span', 'r-nimi', `${e.last}, ${e.first}${e.minister ? ' ★' : ''}`),
      el('span', 'r-puolue', p.lyhenne),
      el('span', 'r-ika', e.ika === null ? '–' : `${e.ika} v`),
      el('span', 'r-piiri', e.constituency),
      el('span', 'r-ammatti', ammatit(e)),
    );
    palat.push(nappi);
  }
  if (!osumat.length) palat.push(el('p', 'hiljainen', 'Ei osumia näillä ehdoilla.'));
  $('edustajalista').replaceChildren(...palat);
}

function piirraAmmattiehdotukset() {
  const kaikki = new Set(tila.edustajat.flatMap((e) => e.ammatti));
  $('ammattilista').replaceChildren(...[...kaikki].sort(vertaaTekstia).map((a) => new Option('', a)));
}

/* ---------------- Sivupalkki ja voimasuhteet ---------------- */

function piirraPuolueet() {
  const lista = $('puoluelista');
  lista.replaceChildren();
  for (const [koodi, p] of tila.puolueet) {
    const nappi = document.createElement('button');
    nappi.type = 'button';
    nappi.className = 'puolue';
    nappi.dataset.koodi = koodi;
    nappi.setAttribute('aria-pressed', 'false');
    nappi.title = p.hallitus ? `${p.nimi} (hallitus)` : `${p.nimi} (oppositio)`;

    const pallo = document.createElement('span');
    pallo.className = 'pallo';
    pallo.style.background = p.vari;
    pallo.setAttribute('aria-hidden', 'true');
    const lyhenne = Object.assign(document.createElement('span'), { className: 'lyhenne', textContent: p.lyhenne });
    const nimi = Object.assign(document.createElement('span'), { className: 'nimi', textContent: p.nimi });
    const lkm = Object.assign(document.createElement('span'), { className: 'lkm', textContent: p.paikat });
    nappi.append(pallo, puoluelogo(koodi), lyhenne, nimi, lkm);
    lista.append(nappi);
  }
}

function piirraVaalipiirit(vaalipiirit) {
  const valikko = $('vaalipiiri');
  for (const v of vaalipiirit) valikko.append(new Option(v, v));
}

function piirraVoimasuhteet(sali) {
  $('hallitusLkm').textContent = sali.hallitus;
  $('oppositioLkm').textContent = sali.oppositio;
  $('hallitusPalkki').style.width = `${(sali.hallitus / sali.yhteensa) * 100}%`;
  const puolueet = sali.hallituspuolueet.map((p) => p.lyhenne).join(', ');
  $('hallitusTeksti').textContent = `Hallituspuolueet: ${puolueet} · enemmistöraja ${sali.enemmistoraja}`;
}

/* ---------------- Käynnistys ---------------- */

async function kaynnista() {
  try {
    const [edustajat, puolueet, vaalipiirit, sali, kuvalista] = await Promise.all([
      haeEdustajat(), haePuolueet(), haeVaalipiirit(), haeSali(), haeKuvalista(),
    ]);
    tila.kuvat = new Set(kuvalista);
    tila.edustajat = edustajat;
    tila.puolueet = new Map(puolueet.map((p) => [p.koodi, p]));

    piirraPuolueet();
    piirraVaalipiirit(vaalipiirit);
    piirraVoimasuhteet(sali);
    luoSali();
    kytkeSuodattimet();
    paivitaSuodatinKontrollit();
    paivitaSali();
    paivitaPaneeli();
    piirraAmmattiehdotukset();
    piirraLista();
    // Etusivun napit: index.html#edustajat ja #suodattimet
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  } catch (virhe) {
    console.error(virhe);
    const el = $('virhe');
    el.textContent = 'Tietojen haku epäonnistui. Päivitä sivu (Ctrl/Cmd + Shift + R).';
    el.hidden = false;
  }

  // Yksi kuuntelija koko salille (event delegation): klikkaus ja Enter/välilyönti.
  $('salikartta').addEventListener('click', (tapahtuma) => {
    const nappi = tapahtuma.target.closest('button[data-nro]')
      ?? (onMobiili() ? lahinPaikka(tapahtuma.clientX, tapahtuma.clientY) : null);
    if (nappi) valitse(Number(nappi.dataset.nro));
  });

  // Mobiilin alakortin sulkeminen: kohdistus palaa valittuun paikkaan.
  $('sulje').addEventListener('click', () => {
    const paikka = $('salikartta').querySelector('button[aria-pressed="true"]');
    valitse(null);
    paikka?.focus({ preventScroll: true });
  });
}

// Muut skriptit (esim. Kassun sort-työkalu) voivat käyttää suodatusta myös
// ilman importia: window.salikartta.asetaSuodatin({ puolue: 'kok' })
window.salikartta = { asetaSuodatin, tyhjennaSuodattimet, haeSuodatus };

kaynnista();
