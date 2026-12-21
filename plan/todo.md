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
- Nivå: Nybörjare (kräver checklista), Van medlem (kräver vad klart betyder),
  Självgående (kräver vad klart betyder och kontaktperson) – minimikrav för att publicera.
  Namnen svarar alla på vem ärendet passar för (beslutat i fas 2).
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

### Beslut under fas 2

- Översiktens kort har korta namn (Öppna, Mina …); vyns rubrik det långa (Mina ärenden …)
  och är en väljare mellan vyerna, med antal och röda siffror. Byte i väljaren ersätter
  vyn i historiken, så tillbakapilen leder till översikten. Toppfältet visar bara
  tillbakapilen, som på appens andra undersidor.
- Att bekräfta syns alltid; den som inte bekräftar ser där alla ärenden som väntar, utan
  knappar. Röda siffror på korten Mina, Att bekräfta och Föreslagna, som summerar fliken.
- Nivåerna heter Nybörjare, Van medlem, Självgående (alla svarar på vem det passar).
- En knapp per rad: Gjort på rutiner som inte bekräftas efteråt, Ta på allt annat;
  övriga handlingar på detaljsidan (Gjort först, sedan Ta, Lägg ut).
- Lägg ut (en rutin som öppet ärende) får alla aktiva medlemmar, med valfri kommentar;
  en åt gången per rutin, och Ta/Gjort på rutinen tar det utlagda ärendet. Bara gruppen
  får ge det utlagda egna fält.
- Ärenden från en rutin märks ↻ Från rutin och länkar till rutinen i Bra att veta;
  rutinens sida listar sina ärenden (igång först, sedan klara), tre först, tio per
  Visa äldre.
- Detaljsidan i kort som aktivitetssidorna: Så gör du (numrerade steg, Klart betyder i
  egen ruta), Bra att veta (tabell; verkstad, plats på kartan och grupp som länkar),
  rutinens ärenden, Logg. Band: grått för rutiner, sand för ärenden.
- Listraderna: bara etiketterna Rutin och Från rutin; steget står först i den grå raden.

### Beslut under fas 3

- Översikten har knapparna Nytt ärende och Ny rutin för aktiva medlemmar; formuläret
  ligger på /todo/new/:kind och ändringen på /todo/:kind/:id/edit.
- Formuläret i kort som aktivitetens: Bild, Vad ska göras (namn, instruktion, steg, klart
  betyder), Var och vem (grupp, verkstad, plats, fråga), Hur (tid, nivå, bekräftelse,
  foto, krav). Knapparna följer om man hanterar gruppen: Lägg ut, Gör själv och Spara
  utkast, annars Föreslå och Spara utkast; det som saknas för att lägga ut står under.
- Ett ärende från en rutin visar rutinens värden som platshållare; tomt fält följer rutinen.
- Ändra, Fördela (styrelsen väljer grupp för ett förslag utan grupp) och Ta bort (bara
  bekräftelse, ingen kommentar) på detaljsidan. Avslå kräver en kommentar, som Komplettera.
- Den som föreslog kan inte ändra sitt förslag men kan Dra tillbaka det till utkast
  (loggas), ändra och föreslå igen; gruppen granskar aldrig något som ändras under dem.
- Varför man inte kan: ett frågetecken till höger om knapparna fäller ut en ruta (stängd
  från början) med skälen för Ändra, Ta och Gjort, för dem det gäller (whyNot i
  todoRules.js); inget frågetecken på det som är gjort eller väntar på bekräftelse. Den gråade Gjort-knappen är borta; dess förklaring står där.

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
