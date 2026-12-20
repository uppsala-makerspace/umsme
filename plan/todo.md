# Att göra – ärenden och rutiner

Underlag: presentationen "Att göra – ärendehantering"
(https://claude.ai/artifact/15MrzZJoZManuV99kvQXHL). Genomförs på grenen `todo` i fyra faser.

## Väntar till senare

- Schemalagda ärenden och regler för automatisk paus
- Favoritrutiner
- Aviseringar (push och Slack/managerEvents)
- Automatiskt släpp av gamla förslag och tagna ärenden (ca 4 veckor)
- "Får man handla, och för hur mycket"
- Sök i vyn Klara
- E2e-tester

## Beslut utöver presentationen

### Steg och övergångar

Ärendets steg: utkast → föreslaget → öppet → pågående → att bekräfta → klart,
plus stängt (behövs inte längre) och avslaget förslag.

- Nytt ärende: lägg ut (öppet), gör själv (pågående hos mig), föreslå.
- Från rutin: Ta (pågående) eller Gjort (klart direkt).
- Öppet: Ta, Gjort (bara om bekräftelse inte krävs).
- Pågående: Klar (→ att bekräfta om bekräftelse krävs, annars klart), Släpp (→ öppet).
- Att bekräfta: Bekräfta (→ klart), Komplettera (→ pågående hos utföraren).
- Föreslaget: Godkänn, Avslå (med kommentar).
- Gruppen kan Stänga ett öppet eller pågående ärende. Ett utkast kan tas bort av den
  som skrivit det. En rutin kan arkiveras av gruppen.
- Förslag: den som föreslår kryssar i "Jag vill göra det själv". Godkänt går det
  då till pågående hos hen, annars till öppet.
- Rutin: spärrad för Ta medan ett ärende från den är pågående (eller att bekräfta);
  Gjort går fortfarande.
- Rutiner har samma livscykel för utkast, förslag och publicering; publicerad rutin
  är tillgänglig tills den arkiveras.

### Behörigheter

- Ta, Gjort, föreslå: aktiva medlemmar. Övriga ser men kan inte ta.
- Krav för att ta: certifikat och/eller grupp, kontrolleras vid Ta och Gjort.
- Ändra, publicera, godkänna, avslå, bekräfta, komplettera, stänga, arkivera:
  medlemmar i ansvarig grupp, och för en ansvarsgrupp även styrgruppen ovanför.
- Övriga: från en publicerad rutin åt sig själva; ett eget ärende blir alltid
  utkast eller förslag.
- Ospecificerade förslag fördelas till en grupp av rollen `board`.
- Kommentar i loggen utan övergång: den som tagit, utfört eller föreslagit, plus gruppen.
- Admin och board har full åtkomst i admin-appen.

### Fält

- Namn, instruktion, uppskattad tid, nivå krävs alltid för att spara (även utkast).
- Uppskattad tid: fasta steg 5 min, 15 min, 30 min, 1 h, 2 h, halvdag, heldag, flera dagar.
- Nivå: Passar alla (kräver checklista), Kräver vana (kräver vad klart betyder),
  Eget upplägg (kräver vad klart betyder och kontaktperson) – minimikrav för att publicera.
- Bild som visar vad som ska göras; checklista med moment (visas bara, bockas inte av).
- Ansvarig grupp, verkstad/intresseområde (visas vid), rum (Spaces).
- Vad klart betyder; kontaktperson: medlem i ansvarig grupp (och styrgrupp),
  admin och board kan välja vilken medlem som helst.
- Krav: certifikat och/eller grupp.
- Bekräftelse: ingen eller efteråt.
- Bild på resultatet: ingen, valfri eller krävs – eget fält, oberoende av bekräftelse.
- Ärende från rutin ärver rutinens fält; ändrat fält gäller bara ärendet.
- Bilder lagras via `imageStore` lokalt (egen mapp i settings).

### Gränssnitt

- Fliken Att göra ersätter Karta i bottenraden; kartan flyttar till hamburgermenyn.
- Siffran på fliken: mina pågående + det som väntar på min bekräftelse eller mitt godkännande.
- Översikt med korten i presentationen; alla leder till samma lista med förvalda filter.
- Klara: senaste 30 dagarna, ladda fler.
- Sektion Att göra på verkstadssidan, intresseområdets sida och gruppsidan.
- Admin: fullt CRUD, som för aktiviteter.

## Faser

1. **Datamodell och regler**: kollektioner `Routines`, `Tasks`, `TaskEvents` med scheman;
   `common/lib/todoRules.js` (steg, övergångar, behörighet, minimikrav, arv) med
   enhetstester; servermetoder och publikationer i `common/server/todo/` där varje
   övergång loggas; bilder via imageStore; seed med rutiner och ärenden i alla steg.
2. **Appen – läsa och göra**: fliken, siffran, översikt, vyerna Alla, Öppna, Mina,
   Pågående, Klara; Ta, Gjort, Klar, Släpp med formulär; ärendesida med logg och
   kommentarer; Storybook.
3. **Appen – skapa och redigera**: nytt ärende och ny rutin, utkast, förslag,
   godkänn/avslå, publicering med minimikrav, arv, ändra, stäng, arkivera; vyn
   Föreslagna och fördelning för board.
4. **Bekräfta, sektioner, admin**: Att bekräfta, Bekräfta/Komplettera; sektioner på
   verkstad, intresseområde och grupp; admin-CRUD; CLAUDE.md.

Verifiering: enhetstester av reglerna, Storybook, seed och demo (användaren livetestar).
