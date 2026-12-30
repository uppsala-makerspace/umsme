# Att göra – uppgifter och rutiner

Underlag: presentationen "Att göra – ärendehantering"
(https://claude.ai/artifact/15MrzZJoZManuV99kvQXHL). Genomförs på grenen `todo` i fyra faser.

## Väntar till senare

- Schemalagda uppgifter och regler för automatisk paus
- Favoritrutiner
- Aviseringar (push och Slack/managerEvents)
- Automatiskt släpp av gamla förslag och tagna uppgifter (ca 4 veckor)
- "Får man handla, och för hur mycket"
- Sök i vyn Klara
- E2e-tester

## Beslut utöver presentationen

### Steg och övergångar

Uppgiftens steg: utkast → föreslagen → öppen → pågående → att bekräfta → klar,
plus stängd (behövs inte längre) och avslaget förslag.

- Ny uppgift: lägg ut (öppen), gör själv (pågående hos mig), föreslå.
- Från rutin: Ta (pågående) eller Gjort (klar direkt).
- Öppen: Ta, Gjort (bara om bekräftelse inte krävs).
- Pågående: Klar (→ att bekräfta om bekräftelse krävs, annars klar), Släpp (→ öppen).
- Att bekräfta: Bekräfta (→ klar), Komplettera (→ pågående hos utföraren).
- Föreslagen: Godkänn, Avslå (med kommentar).
- Gruppen kan Stänga en öppen eller pågående uppgift. Ett utkast kan tas bort av den
  som skrivit det. En rutin kan arkiveras av gruppen.
- Förslag: den som föreslår kryssar i "Jag vill göra det själv". Godkänt går det
  då till pågående hos hen, annars till öppen.
- Rutin: spärrad för Ta medan en uppgift från den är pågående (eller att bekräfta);
  Gjort går fortfarande.
- Rutiner har samma livscykel för utkast, förslag och publicering; publicerad rutin
  är tillgänglig tills den arkiveras.

### Behörigheter

- Ta, Gjort, föreslå: aktiva medlemmar. Övriga ser men kan inte ta.
- Krav för att ta: certifikat och/eller grupp, kontrolleras vid Ta och Gjort.
- Ändra, publicera, godkänna, avslå, bekräfta, komplettera, stänga, arkivera:
  medlemmar i ansvarig grupp, och för en ansvarsgrupp även styrgruppen ovanför.
- Övriga: från en publicerad rutin åt sig själva; en egen uppgift blir alltid
  utkast eller förslag.
- Ospecificerade förslag fördelas till en grupp av rollen `board`.
- Kommentar i loggen utan övergång: den som tagit, utfört eller föreslagit, plus gruppen.
- Admin och board har full åtkomst i admin-appen.

### Fält

- Namn, instruktion, uppskattad tid, nivå krävs alltid för att spara (även utkast).
- Uppskattad tid: fasta steg 5 min, 15 min, 30 min, 1 h, 2 h, halvdag, heldag, flera dagar.
- Nivå: Nybörjare (steg välkomna men aldrig krav), Van medlem (kräver vad klart betyder),
  Självgående (kräver vad klart betyder och kontaktperson) – minimikrav för att publicera.
  Namnen svarar alla på vem uppgiften passar för (beslutat i fas 2).
- Bild som visar vad som ska göras; checklista med moment (visas bara, bockas inte av).
- Ansvarig grupp, verkstad/intresseområde (visas vid), rum (Spaces).
- Vad klart betyder; kontaktperson: medlem i ansvarig grupp (och styrgrupp),
  admin och board kan välja vilken medlem som helst.
- Krav: certifikat och/eller grupp.
- Bekräftelse: ingen eller efteråt.
- Bild på resultatet: ingen, valfri eller krävs – eget fält, oberoende av bekräftelse.
- Uppgift från rutin ärver rutinens fält; ändrat fält gäller bara uppgiften.
- Bilder lagras via `imageStore` lokalt (egen mapp i settings).

### Gränssnitt

- Fliken Att göra ersätter Karta i bottenraden; kartan flyttar till hamburgermenyn.
- Siffran på fliken: mina pågående + det som väntar på min bekräftelse eller mitt godkännande.
- Översikt med korten i presentationen; alla leder till samma lista med förvalda filter.
- Klara: senaste 30 dagarna, ladda fler.
- Sektion Att göra på verkstadssidan, intresseområdets sida och gruppsidan.
- Admin: fullt CRUD, som för aktiviteter.

### Beslut under fas 2

- Översiktens kort har korta namn (Mina, Rutiner …); vyns rubrik det långa (Mina uppgifter …;
  Lediga uppgifter heter likadant på båda) och är en väljare mellan vyerna, med antal och
  röda siffror. Byte i väljaren ersätter
  vyn i historiken, så tillbakapilen leder till översikten. Toppfältet visar bara
  tillbakapilen, som på appens andra undersidor.
- Att bekräfta syns alltid; den som inte bekräftar ser där alla uppgifter som väntar, utan
  knappar. Röda siffror på korten Mina, Att bekräfta och Föreslagna, som summerar fliken.
- Nivåerna heter Nybörjare, Van medlem, Självgående (alla svarar på vem det passar).
- En knapp per rad: Gjort på rutiner som inte bekräftas efteråt, Ta på allt annat;
  övriga handlingar på detaljsidan (Gjort först, sedan Ta, Lägg ut).
- Lägg ut (en rutin som ledig uppgift) får alla aktiva medlemmar, med valfri kommentar;
  en åt gången per rutin. Uppgiften ärver allt från rutinen; gruppen kan ändra den efteråt.
- Medan en rutin har en uppgift på gång (utlagt, taget eller väntande på bekräftelse) erbjuder
  rutinen varken Ta, Gjort eller Lägg ut: man agerar på uppgiften. Rutinens rad visar i stället
  en etikett (Utlagt, Pågår, Att bekräfta) som länkar till uppgiften, och rutinens sida en rad
  med "Till uppgiften →" (`underway` från `underwayOf`). Varje uppgift från rutinen räknas, hur
  den än ändrats efteråt; en extra variant skrivs som en fristående uppgift. Trycker man
  Ta eller Gjort på en rutin som hunnit få en uppgift nekar servern med `underway`, och appen
  säger det och visar sidan som den nu är.
  Under Alla visas då bara uppgiften, inte rutinen; under Rutiner visas rutinen med etiketten.
  Klara uppgifter visas inte under Alla (bara under Klara, Mina och rutinens sida), så att en
  uppgift från en rutin aldrig står bredvid rutinen.
- Uppgifter från en rutin märks ↻ Från rutin och länkar till rutinen i Bra att veta;
  rutinens sida listar sina uppgifter (igång först, sedan klara), tre först, tio per
  Visa äldre.
- Detaljsidan i kort som aktivitetssidorna: Så gör du (numrerade steg, Klart betyder i
  egen ruta), Bra att veta (tabell; verkstad, plats på kartan och grupp som länkar),
  rutinens uppgifter, Logg. Band: grått för rutiner, sand för uppgifter.
- Listraderna: bara etiketterna Rutin och Från rutin; steget står först i den grå raden.

### Beslut under fas 3

- Översikten har knapparna Ny uppgift och Ny rutin för aktiva medlemmar; formuläret
  ligger på /todo/new/:kind och ändringen på /todo/:kind/:id/edit.
- Formuläret i kort som aktivitetens: Bild, Vad ska göras (namn, instruktion, steg, klart
  betyder), Var och vem (grupp, verkstad, plats, fråga), Hur (tid, nivå, bekräftelse,
  foto, krav). Knapparna följer om man hanterar gruppen: Lägg ut, Gör själv och Spara
  utkast, annars Föreslå och Spara utkast; det som saknas för att lägga ut står under.
- En uppgift från en rutin visar rutinens värden som platshållare; tomt fält följer rutinen.
- Ändra, Fördela (styrelsen väljer grupp för ett förslag utan grupp) och Ta bort (bara
  bekräftelse, ingen kommentar) på detaljsidan. Avslå kräver en kommentar, som Komplettera.
- Den som föreslog kan inte ändra sitt förslag men kan Dra tillbaka det till utkast
  (loggas), ändra och föreslå igen; gruppen granskar aldrig något som ändras under dem.
- Varför man inte kan: ett frågetecken till höger om knapparna fäller ut en ruta (stängd
  från början) med skälen för Ändra, Ta och Gjort, för dem det gäller (whyNot i
  todoRules.js); inget frågetecken på det som är gjort eller väntar på bekräftelse. Den gråade Gjort-knappen är borta; dess förklaring står där.

### Beslut under fas 4

- Bekräfta och Komplettera kom redan i fas 2 (vyn Att bekräfta, knapparna på detaljsidan).
- Området (verkstad, intresseområde eller kurs) följer alltid gruppen och är inget eget fält:
  styrgruppens område (1:1), en aktivitetsgrupps via styrgruppen ovanför, inget för
  funktionsgrupper och ospecificerade förslag (`groupWorkshopIds`, samma regel som för
  aktiviteter; `workshopOf` i views.js). Räknas fram när det visas, följer gruppen. Formuläret
  frågar bara efter Plats (rum) och säger var det visas. `workshopId` finns inte längre på
  rutiner och uppgifter. Från en verkstads sida förifylls dess styrgrupp.
- Listorna filtreras på ett "Område eller grupp" (ett val, `?place=area:…|group:…|none`):
  först områdena, sedan aktivitets- och funktionsgrupperna (en styrgrupp är sitt område) och
  Ingen grupp ännu. Ett område visar det dess grupper ansvarar för, en grupp det den ansvarar
  för. Valen kommer från `todo.choices`, så alla finns med även utan uppgifter.
  Aktivitetslistan har samma filter (`components/ListFilters/places.js`), där ingen grupp
  heter Föreningen; dess plus fyller i den valda gruppen eller områdets styrgrupp.
  Aktivitetsformulärets ägande grupp väljs i samma tre delar (`components/GroupSelect.jsx`):
  Mina, Övriga och Föreningen. Bland övriga (och Föreningen för andra än styrelse och admin)
  varnar det att man inte får skapa för gruppen, och Spara är låst tills man valt en egen.
  Fristående tillfällen väljer grupp på samma sätt, och `/events/new?group=…` fyller i gruppen.
  Kalendern har sökfält, filterknapp och plus; filtren Område eller grupp, När (Kommande/
  Tidigare) och kryssrutan Mina anmälningar. Servern filtrerar (`events.list`), så att Ladda fler
  fortsätter där sidan slutade.
- Verkstadens, intresseområdets, kursens och gruppsidan har fyra kort, två och två
  (`pages/areaCards`): Tillfällen och Aktiviteter (i stället för kalendern med flikar och
  gruppens aktivitetslista), Lediga uppgifter och Rutiner, med antalet där; Tillfällen med en röd siffra
  för dem man är anmäld till (`activities.section`); varje kort öppnar listan filtrerad
  (`place` från `sectionView`): verkstadens och styrgruppens på området, en aktivitets- eller
  funktionsgrupps på gruppen, också med noll. Ingen rubrik och ingen egen skapa-knapp: man
  skapar med listans plus, som fyller i gruppen. Verkstaden under kalendern, gruppen under
  aktiviteterna.
- Listvyerna har ett plus efter filtret (som aktivitetslistan) för aktiva medlemmar: under
  Lediga uppgifter direkt en ny uppgift, under Rutiner direkt en ny rutin, under Alla och Mina ett val
  mellan de två; inget under Föreslagna, Pågående, Att bekräfta och Klara. En vald grupp
  (eller ett valt områdes styrgrupp) förifylls.
- Översikten: Alla överst, Lediga uppgifter/Rutiner, Mina/Pågående, Föreslagna/Att bekräfta (det som
  väntar på en grupp, båda markerade för den som hanterar en grupp), Klara brett nederst.
  Listväljaren följer samma ordning (`VIEWS`). Den som vill undvika dubbletter söker i Alla.
- Ansvarig grupp väljs i tre delar, som utläggens konto: Mina grupper (de man hanterar, där man
  lägger ut direkt), Övriga grupper och Ospecificerat (styrelsen fördelar). Väljer man bland
  övriga eller ospecificerat står det att det blir ett förslag och att man får invänta beslut.
  Mina grupper delas i Medlem i och Styr över (via styrgruppen ovanför, eller som styrelse
  och admin) när man har båda sorterna.
  Bara den som hanterar gruppen ser dess medlemmar och får välja Vem kan man fråga
  (`todo.contactChoices` svarar tomt för andra, och servern nekar ett nytt namn från dem;
  ett namn som redan står kvar, eller rutinens, får stå).
- Efter att man skapat något hamnar man i listan där det syns, med raden markerad: utkast,
  förslag och Gör själv under Mina (också förslag, eftersom Mina följer det hela vägen och
  Föreslagna är de godkännandes kö), en publicerad uppgift under Lediga uppgifter, en publicerad
  rutin under Rutiner.
- Admin: listorna Routines och Tasks (under Operation; uppgifterna filtreras Under way /
  Done and closed / All) och en sida per rutin eller uppgift med flikarna Details, Image,
  Tasks (rutiner) och Log, som för aktiviteter. Över flikarna gruppens handlingar: Publish,
  Approve, Confirm, Return to complete, Assign, Reject, Close, Archive, Restore. Ta, Gjort,
  Klar och Släpp görs bara i appen.
- Full åtkomst i admin (`full` på aktören, `withFullAccess` i todoRules.js): admin och board
  ändrar en rutin eller en uppgift i vilket steg som helst och publicerar någon annans
  färdiga utkast. En rutin med uppgifter kan inte tas bort, bara arkiveras.
- Admin-inloggningen utan medlem får handla men inte skriva nya; loggraden saknar då medlem
  och visas som Admin.

### Hjälpas åt

- Fältet Hjälpas åt (`sharing`: `single` eller `shared`, bland de delade fälten, så att en
  rutins uppgifter ärver det) bestäms när man skriver eller ändrar, inte när man tar.
- En delad uppgift tas av en, som vanligt. Medan den pågår erbjuder dess sida andra som kan
  göra den Hjälp till (`help`), med texten att de som hjälps åt själva bestämmer hur de delar
  upp arbetet, enklast på Slack eller när de ses i lokalen. De som hjälper till står i
  `helperMemberIds`; Sluta hjälpa till (`leave`) tar bort en.
- Klar får alla som är med trycka, för hela uppgiften. De andra står kvar som hjälpare (den
  som tog den också, om en hjälpare tryckte), så att uppgiften är allas under Mina.
- Släpper den som tog den medan andra hjälper till, tar den första hjälparen över; ledig blir
  den först när ingen är kvar. Komplettera går till den som tryckte Klar.
- Raden och sidan säger vilka som är med: "Erik Ek och Bo Bas håller på", "Du, Erik Ek och
  Bo Bas håller på" (`others`: de andra, utan en själv). Hjälpare räknas i Mina, Pågående
  och den röda siffran som den som tog den.

### Val på rutiner

- En rutin kan ha val (`choices`, under Gäller), en ordnad lista med antingen bara rum
  (`spaceId`) eller bara fria val (`label`), aldrig blandat, till exempel "Städa en toalett"
  med Toalett 1–5 eller "Översyn av symaskin" med maskinerna. Formuläret erbjuder bara det
  slag som det första valet har. Varje val har en egen nyckel (`key`), så att
  historiken följer med när det byter namn. Valen hör till rutinen, inte till de delade
  fälten; de som hanterar gruppen ändrar dem som rutinens övriga fält, aldrig på stående fot.
  Ett val som tas bort men som en uppgift gäller ligger kvar på rutinen, märkt `removed`,
  så att uppgiften behåller sitt namn; det erbjuds inte längre. Ett oanvänt val försvinner.
- Ta, Gjort och Lägg ut på en rutin med val kräver att man väljer ett eller flera lediga val.
  Uppgiften gäller de valda (bara nycklarna, `choiceKeys`; namnen slås upp i rutinen) och heter
  "Städa en toalett · Toalett 2, Toalett 4". Inför en städdag kan man lägga ut alla fem som
  en uppgift, gärna med Hjälpas åt.
- Ett val är upptaget när en uppgift av rutinen som är utlagd, pågår eller väntar på
  bekräftelse gäller det. Rutinen erbjuder Ta, Gjort och Lägg ut så länge något val är ledigt;
  spärren för en uppgift på gång gäller per val. Under Alla döljs rutinen först när alla val
  är upptagna, och raden säger "2 av 5 på gång".
- En regel för alla rutiner: en rutin utan val har ett underförstått val, hela rutinen. En
  uppgift utan nycklar håller alla val, en med nycklar just dem (`holds` i `routines.js`), och
  rutinen är spärrad när alla val hålls. Läggs val till medan en uppgift för hela rutinen är på
  gång håller den alla de nya, visar dem som vad den gäller och kan smalnas av med Klar som
  andra (`keysOfTask`); när den är klar räknas den som gjord för vart och ett. Tas
  alla val bort håller en uppgift på gång för ett av dem hela rutinen. Hålls allt av en enda
  uppgift länkar rutinen till den, annars "5 av 5 på gång". Ett fel för allt: `busy`.
- Klar (och Gjort på en utlagd uppgift) får smalna av valen: de man inte hann blir lediga
  igen och står i loggen ("Inte gjort: Toalett 3").
- I valet och på rutinens sida står varje val med när det senast gjordes, räknat ur de klara
  uppgifterna, och upptagna val med var deras uppgift är. Rummen länkar till kartan.

## Faser

1. **Datamodell och regler**: kollektioner `Routines`, `Tasks`, `TaskEvents` med scheman;
   `common/lib/todoRules.js` (steg, övergångar, behörighet, minimikrav, arv) med
   enhetstester; servermetoder och publikationer i `common/server/todo/` där varje
   övergång loggas; bilder via imageStore; seed med rutiner och uppgifter i alla steg.
2. **Appen – läsa och göra**: fliken, siffran, översikt, vyerna Alla, Lediga uppgifter, Mina,
   Pågående, Klara; Ta, Gjort, Klar, Släpp med formulär; uppgiftssida med logg och
   kommentarer; Storybook.
3. **Appen – skapa och redigera**: ny uppgift och ny rutin, utkast, förslag,
   godkänn/avslå, publicering med minimikrav, arv, ändra, stäng, arkivera; vyn
   Föreslagna och fördelning för board.
4. **Bekräfta, sektioner, admin**: Att bekräfta, Bekräfta/Komplettera; sektioner på
   verkstad, intresseområde och grupp; admin-CRUD; CLAUDE.md.

Verifiering: enhetstester av reglerna, Storybook, seed och demo (användaren livetestar).
