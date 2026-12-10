# status.mordas.lt – MORDAS paslaugų būsena

**Būsena:** vietinė realizacija baigta ir išbandyta. **Nieko nediegta, DNS nekeistas, mokamų paslaugų nėra.** Diegimas, DNS ir mokamos paslaugos – tik gavus steigėjo patvirtinimą (žr. `docs/STATUS-DEPLOYMENT-PLAN.md`).

Vieša svetainė, rodanti tikrą MORDAS produktų būklę iš automatinių patikrų: 7 būsenos, 90 dienų istorija, incidentai, planuoti darbai, nemokama el. pašto prenumerata, RSS. Dizainas, komponentai ir technologijos – tos pačios kaip mordas.lt (Next.js 16, Tailwind 4, tamsi tema, žvaigždėtas dangus ir kalnas).

## Taisyklės

- Rodyti tik tikrus duomenis. Nėra duomenų → „No data yet“. Neprijungta → „Not Monitored“. Pasenę → „Unknown“. Niekada nerašomas išgalvotas uptime.
- Svetainė ir patikros turi veikti nepriklausomai nuo stebimų serverių (todėl **ne** tame pačiame Hostinger plane).
- Be slapukų, analitikos ir trečiųjų šalių išteklių.
- Naujos administratorių autentifikacijos nekuriame.

## Komandos

```bash
npm install
npm test                   # 31 testai: būsenos, incidentai, prenumerata, saugumas, simuliuoti sutrikimai
npm run probe              # vienas tikras ciklas (patikros -> būsenos -> incidentai -> viešas API)
node engine/cli.mjs watch  # ciklai kas 5 min (vietiniam bandymui)
npm run publish-data       # viešas API iš išsaugotų duomenų
npm run dev                # http://localhost:3100
npm run build              # publish + next build + guard -> out/
node engine/cli.mjs validate | audit-verify
```

Vizualiam bandymui su simuliuotais sutrikimais (niekada produkcijai; žymima raudona juosta ir `guard` neleidžia kompiliuoti):

```bash
node engine/sim.mjs --data <laikinas-aplankas> --out public
```

Vietinė prenumeratos API bandymui (`.env.local`: `NEXT_PUBLIC_SUBSCRIBE_API=http://127.0.0.1:3101`):

```bash
STATUS_DATA_DIR=<laikinas-aplankas> node engine/subscribe-api.mjs
```

## Struktūra

```
registry/services.json   Service Registry: kas stebima ir kaip
engine/                  Variklis (Node.js, be priklausomybių): checks, evaluate, availability, incidents,
                         notify, subscribers, audit, publish, cycle; cli.mjs, sim.mjs, subscribe-api.mjs
data/                    Vykdymo duomenys: checks/, state/, outbox/, subscribers/ (nekeliama į saugyklą);
                         incidents/, maintenance/, audit/, daily/ (saugomi)
src/                     Svetainė (EN, LT): app/, components/, views/, content/ (tekstai), lib/
public/                  logo, hero, api/v1/*.json ir feed.xml (generuojama)
tests/                   31 testai (node --test)
docs/                    9 dokumentai (vidiniai; į viešą saugyklą nekeliami): architektūra, kontraktas, patikros, incidentai, API, pranešimai,
                         saugumas, diegimo planas, priėmimo sąrašas)
```

## Diegimas (pasirinkta: GitHub Pages + Actions, dar nevykdyta)

```
.github/workflows/   probe.yml (kas 5 min: patikros -> šaka data -> viešas API į gh-pages), site.yml (build), compact.yml (savaitinis suspaudimas)
ci/                  probe.sh, site.sh, compact.sh, bootstrap.sh (vienkartinis paruošimas), lib.sh
```

Šakos: `main` – kodas, `data` – matavimai, incidentai, priežiūra, auditas (be paslapčių), `gh-pages` – sukompiliuota svetainė ir viešas API. `docs/` į viešą saugyklą nekeliamas (`.gitignore`). Žingsniai ir patvirtinimai – `docs/STATUS-DEPLOYMENT-PLAN.md`.

## Kaip valdyti turinį

| Ką | Kur |
|---|---|
| Stebimos paslaugos, patikros | `registry/services.json` (po pakeitimo `validate`) |
| Planuoti darbai | `data/maintenance/<id>.json` (pavyzdys: INCIDENT-LIFECYCLE ir `engine/lib/maintenance.mjs`) |
| Incidento priežastis, sprendimas, pranešimai | `data/incidents/<id>.json` → `manual` dalis (INCIDENT-LIFECYCLE §2) |
| Sąsajos tekstai | `src/content/i18n.ts` |
| Rekvizitai | `src/content/site.ts` |

## Dar reikia (žr. `docs/STATUS-ACCEPTANCE-CHECKLIST.md` §B)

Talpinimo, DNS ir taikinių aktyvavimo patvirtinimas; laiškų tiekėjas; privatumo pranešimo teisinė peržiūra ir tvarkytojo pavadinimas (`[UŽPILDYTI]`); ACTNORTH pavadinimo klausimas; CORE skaitymo modelis vidinėms paslaugoms.
