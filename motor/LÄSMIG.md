# Verse-motorn

Starta genom att dubbelklicka på `starta.bat`. Världen öppnas i webbläsaren på http://localhost:8765.
Stäng det svarta fönstret för att stänga av. Det enda som behövs är Python.

## Gå runt

WASD och mus. Shift springer, mellanslag hoppar, E lyssnar på en dialog, Q pausar den, N fäller upp kartan, Tab växlar till byggläget.

## Pekskärm

På surfplatta och telefon slås pekstyrningen på av sig själv (`js/pek.js`, `js/pek.css`). Vänster tumme går, och springer
om man drar förbi ringen. Resten av skärmen vrider blicken, och ett kort tryck använder det man siktar på. Tipsen som
annars står som "E: lyssna" blir knappar, så ett nytt tips på formen "E: gör något, T: gör något annat" fungerar direkt.
En egen knapp i övre högra hörnet: `verse.pek.knapp('Karta', () => ...)`. Det går inte att bygga med fingrarna.

- `js/pekljud.js` väcker ljudet, som Safari bara släpper fram i en tryckning.
- `js/detalj.js` sänker skärpa, skuggor och antalet lampor om bilden går långsammare än 27 bilder per sekund. Det går också
  att välja under Meny. Datorn påverkas inte.
- Kräver iOS 16.4 eller senare. En mus växlar tillbaka till vanlig styrning, utom i webbläsare som saknar muslås.

## Byggläge

Tangenterna följer Blender där det går. Z är uppåt. X betyder ner och S betyder bakåt, så Delete tar bort
och F ändrar storlek.

Panelen har fyra flikar (`js/byggpanel.js`):

- **Lägg till**: det du använde senast, grundtyperna och de färdiga föremålen.
- **Hitta**: det du markerade senast och allt i världen, efter kategori. Listan ligger kvar medan du bläddrar.
- **Ändra**: verktyg och inställningar för det markerade. Fliken öppnas av sig själv när du markerar eller lägger till något.
- **Mer**: karaktärer, dialoger, poster, karta, gäst, klockan och en lista över tangenterna.

Sökfältet överst (Ctrl+F) söker i allt på en gång, även bland inställningarna. Enter väljer den första träffen, helst något
som redan finns i världen. "Senast använda" sparas i webbläsaren, inte i världen.

- Titta: håll ner mushjulet. Shift och mushjulet panorerar, att rulla går framåt och bakåt.
- Flyg: WASD, mellanslag upp, X ner, Shift snabbt.
- G flyttar, R vrider och F ändrar storlek med musen. Tryck X, Y eller Z för att låsa en axel, skriv ett tal
  för ett exakt värde. Klick eller Enter behåller, högerklick eller Esc avbryter. Shift ger precision, Ctrl
  växlar rutnätet.
- 1, 2 och 3 visar pilarna för flytta, vrid och storlek.
- Sifferfälten: dra i sidled, Shift för precision, Ctrl för jämna steg, klicka för att skriva.
- Ctrl+Z ångrar, Ctrl+Shift+Z eller Ctrl+Y gör om, 200 steg. Ctrl+D dubblerar, Delete tar bort.
- Ctrl+C kopierar det markerade, Ctrl+X klipper ut och Ctrl+V klistrar in vid pekaren, på mark, bord eller vägg. Det
  utklippta står kvar tills du klistrar in, och är sedan samma objekt på en ny plats.
- "Flytta till" i högerklicksmenyn eller i redigeraren ställer objektet på en ledig plats i till exempel Gruvan. Du kan
  också markera det och skriva "Placera detta i Gruvan" till Mäklaren. Det går även när Gemma är avstängd.
- Föremål utan plats står i Lager, vid Södra ringen.
- End ställer det markerade på ytan under och Home på ytan över.
- "Fäst mot ytor" (Shift+Tab): med G följer objektet pekaren och ställer sig på golv och bord, mot väggar och
  under tak.
- Högerklick öppnar en meny för det du pekar på. Under G, R och F avbryter högerklick.
- Pilen ↺ vid ett ändrat värde återställer det till standard. För objektets egen färg gäller i stället färgen
  när du markerade det. Avsnittet "Återställ" tar tillbaka hela objektet, även till tidigare starter av motorn.
- Decimaltecknet på siffertangenterna flyger till det markerade.
- C öppnar "Min figur", där du ändrar kroppen i spelläget och det flygande huvudet i byggläget. V visar dig bakifrån.
  Utseendet sparas i `../privat/spelare.json`.
- L öppnar "Arkivet": sök på ord, "exakt fras" eller datum i hela chatten, med bilder, video och ljud.
- "Gäst" i byggläget slår på en hemlig länk för en vän på samma nätverk. Den är av när motorn startar. Gästen kan
  prata med Mäklaren och läsa arkivet, encyklopedin (U) och karaktärerna (K), och bygga om du kryssar i det.
  Uppslagen går bara att läsa för gästen, inte ändra. Loggen och ditt minne syns inte för gästen.
  `gast.py` räknar upp vad gästen når, allt annat nekas.
- Gästen kommer in via samma nätverk hemma eller via Tailscale, som du väljer under Gäst. Med Tailscale lyssnar gästens
  server bara på datorns Tailscale-adress. Panelen säger till om Tailscale inte är installerat eller anslutet.
- Första gången får gästen frågan "Vill du kunna bygga?". Ett tydligt ja slår på bygget. Andra svar visas bara för dig.
  Under Gäst ser du svaret och vad gästen har byggt, och kan ångra en sak i taget eller allt. Har du ändrat en sak
  efter gästen får den vara kvar.
- Listan under Hitta är delad i kategorier. Kategorin väljs automatiskt men går att byta på varje objekt.
- Mark och gator är låsta, så att man inte råkar ta tag i dem. Hitta dem i listan.
- "Rita texturer" öppnar ett enkelt ritprogram. En sparad textur sätts på det markerade objektet.

## Material och redigerare

När något markeras eller läggs till visas dess redigerare. Alla objekt har färg, textur och Blenders reglage
Roughness, Metallic, Opacitet (alpha) och Emission, och förval som Metall, Glas och Neon. Blanka ytor speglar
himlen, men inte varandra. Hus har samma reglage för fönstren. Genomskinligt glas behåller sina reflexer.

- Figurer: tröja, byxor, hud, frisyr och tillbehör som halsband, glasögon och hatt.
- Block: låda, cylinder, klot, kon, bord, stol eller trappa, och duk.
- Lysrör hängs i taket. Välj färg, styrka och när det ska vara tänt. Det ersätter husets inbyggda lampa.
- "Önskemål till Claude" sparas i loggen tillsammans med objektets namn och id.

I `varld.json` heter fälten `roughness`, `metallic`, `alpha` och `emission`, och `fonster` för rutorna.

## Dialoger

Knappen "Dialoger" under Mer i byggläget öppnar redigeraren. Varje dialog är en textfil i `../privat/dialoger` och
går lika bra att ändra i Anteckningar. Den förra versionen sparas i mappen `aldre`.

```
titel: En titel
roll Kim: figur-1

Kim: En vanlig replik
Kim (arg): En arg replik
```

Humören är lugn, glad, skratt, arg, ropar, ledsen, stel och viskar. De styr rösten och pratbubblans kontur.

## Mäklaren

Medhjälparen i byggläget, knappen "Mäklaren" eller M. Gemma körs lokalt i Ollama och startas av `starta.bat`.
Motorn fungerar även utan: `python server.py --utan-gemma`. En annan modell väljs med miljövariabeln `VERSE_MODELL`.

- Fråga om chatten. Mäklaren söker fram upp till åtta avsnitt, efter både ord och innebörd, och visar ett avsnitt bara
  när raden den hänvisar till verkligen står där. Sökning efter innebörd behöver `ollama pull bge-m3`.
- Varje kort visar hur det går hos Claude: väntar, pågår, byggt eller blir inte av. Claude ändrar det med
  `python medhjalpare.py besked F001 pagar "Kommentar"`, och `python medhjalpare.py lista` visar det som återstår.
- `../privat/medhjalpare/ATERKOPPLING.md` är Claudes omdömen, som Mäklaren läser före varje nytt förslag. Ett förslag
  får vara Mäklarens egen idé. Då står det på kortet, tillsammans med motiveringen, och du avgör om det ska byggas.
- `python medhjalpare.py motivera F001 "Frågan"` ber Mäklaren förklara ett förslag. Frågan och svaret syns på kortet.
- Behöver ett långt jobb grafikkortet pausas Mäklaren av filen `../privat/medhjalpare/upptagen.txt`. Texten i filen
  visas i panelen. Ta bort filen när jobbet är klart. Den slutar gälla av sig själv efter fyra timmar.
- `python prova_maklaren.py` mäter svaren mot frågorna i `../privat/medhjalpare/prov/prov.json` och sparar resultatet där.
- "Föreslå något" ger ett förslag som du godkänner, ratar, sparar till senare eller kommenterar.
- "Ta en bild" (P) tar en bild som du kan rita på och skicka till Mäklaren eller till Claude.
- Dra Mäklaren dit den ska stå. Den landar på ytan under pekaren.
- Säg vad du vill ändra, så sparas önskemålet i loggen med det objekt som det gäller.
- "Till Claude" sparar texten i loggen. Inget skickas automatiskt.

- Mäklaren minns vad du gillar, ratar och berättar, och hur du vill att den ska vara. Kommentarer på förslagen
  hamnar där av sig själva. "Kom ihåg att ..." sparar orden precis som de är. Fliken "Minne" visar allt och går
  att ändra, liksom filen `MINNE.md`. Blir minnet längre än ungefär 5000 tecken läses inte de äldsta raderna.
- Tidigare samtal sparas i `samtal.jsonl`, och de tio senaste visas när du kommer tillbaka.

Loggen ligger i `../privat/medhjalpare`: `LOGG.md` att läsa, `forslag.json` att ändra i, och `bilder`.

## Länkar

`/lankar` listar alla uppslag och öppnar bilder efter nummer. `/bild/<nummer>`, `/uppslag/<id>` och `/lyssna/` går att länka
till var för sig, och `/?uppslag=<id>` öppnar uppslaget inne i spelet. Länkarna fungerar bara på den egna datorn, så länge
motorn eller kartans server är igång (`js/karaktarer.js`, `lankar.py`). Gäster
når bara bilderna och uppslagen, inte `/lankar`, `/lyssna/` eller `/oversikt/`.

`/todo/` är en lista med saker att göra, med plats för kryss och svar. Punkterna står i `privat/planering/todo.json` och svaren i
`todo-svar.json` bredvid. Knapparna som öppnar filer på datorn styrs av den fasta listan i `todo.py`. `/?ga=<modell eller namn>`
ställer spelaren framför en figur eller ett hus.

`/croppa/` beskär bilder till bildspelen. Kopiorna, albumen och vad som är färdigt ligger i `privat/beskuret`, och originalen rörs
aldrig. `/api/bildspel` ger de färdiga bilderna i varje album.

## Storprintern och papper att läsa

Ett objekt med fältet `apparat: "storprinter"` skriver ut slumpade bilder (E), och utskriften kan sättas upp som poster (T).
Ibland strular den, och då får man be en figur ringa teknikern. Läget finns på servern, så alla som är inne ser samma sak
(`suggan.py`, `js/suggan.js`). Bara bilder som står i `privat/bildregister/suggan-start.json` eller är märkta "random print
på gruv" skrivs ut. Ett objekt med fältet `lapp` går att ta upp och läsa på nära håll (`js/lapp.js`).

## Encyklopedin

Knappen "Encyklopedin" eller U. Uppslag om karaktärer, platser, föremål, händelser och uttryck, med källor ur chatten,
kopplingar till varandra och till objekt i världen, och frågor som du och Claude ställer till varandra. "Leta källor i
arkivet" söker i chatten och lägger till raderna du väljer. Klicka på en källas tid för att läsa samtalet. Namnen under
"Kallas även" räknas som samma ord när Mäklaren söker. Uppslagen är textfiler i `../privat/encyklopedi/`, och borttagna
eller ändrade versioner ligger i mappen `aldre`. Gästen kan läsa alla uppslag, även anteckningarna,
men inte ändra dem. `uppslag.py` beskriver formatet.

## Objekt från Blender

Under "Lägg till" ligger de färdiga objekten med bild, sorterade i kategorier. De flyttas, vrids och färgas som
allt annat. Tavlor, fotokollaget och datorn har avsnittet "Bild", där du väljer en textur till ramen. Hur nya
objekt byggs står i `objekt/LÄSMIG.md`.

Modeller som inte får ligga på GitHub läses ur `../privat/objekt`, och objekt som använder dem blir privata.

Under "Skylt och kategori" kan ett objekt få en länk till ett klipp på Youtube. Det spelas med E när man står nära och
kräver internet. En länk som `...&t=2030s` börjar där. Objektet blir privat, så att länken inte hamnar på GitHub.

## Insidan på hus

Ett hus kan ha en egen yta på insidan. Markera huset och välj färg, textur och golvlister under "Insidan". I `varld.json` heter det `"insida": {"farg": "#ffffff", "textur": "vit-puts", "list": "#efece4"}`. Utan `insida` ser väggarna likadana ut på båda sidor.

## Kartan

`/karta.html`, eller knappen Kartan i byggläget, är en karta i 2D där man ritar hur staden ska se ut. Den ändrar inget i
världen. Allt sparas av sig självt i `../privat/karta/karta.json`, se `karta.py`. Bilden under kartan heter `flygbild.png`
och ligger i samma mapp. Gästen kommer inte åt kartan.

## Kartan i spelet

N fäller upp en vikt papperskarta bredvid spelet, en gång till visar hela staden och en tredje gång viker ihop den. Den ritas
ur världen som den är just nu (`js/vikkarta.js`), så den följer med när staden byggs om. Dimman lättar där man går, inte där
man flyger i byggläget. Namnen kommer när man har varit framme vid platsen.

- Det utforskade sparas i spelarens egen webbläsare, så varje dator, surfplatta och telefon har sin egen dimma. Inget skickas
  till servern. "Lägg tillbaka dimman" under Mer i byggläget börjar om.
- Rum under jord, nedgångar med lucka och nedgångar inne i hus ritas först när man har varit i dem. Hissar, skulpturer, figurer
  och saker inne i hus ritas aldrig. En helt ny sort av objekt syns inte förrän den räknas upp i `lasVarlden`.
- Under **Kartan** i redigeraren väljer du "Med namn, även utan skylt", "Hemlig tills man hittar den" eller "Visas aldrig" för ett objekt. Där väljer du också
  vad en skylt, eller vad som helst, tipsar om. Den som går nära får ett rött frågetecken på kartan, åt rätt håll eller ungefär
  där platsen ligger, med en egen anteckning om du vill. Ett tips om något privat gör skylten privat.
- I `varld.json` heter fälten `"karta": "hemlig"` och `"ledtrad": {"till": "id", "sort": "ungefar", "text": "..."}`.

## Böjda vägar och fria ytor

- **Böjd väg** (`vag`) följer sina punkter i en mjuk kurva. Bredd och trottoar ställs in i panelen.
- **Fri yta** (`flak`) är en yta med valfri form: en park, en damm, ett torg. Med större höjd blir den en klippa eller en
  terrass som man kan gå på och krocka med.
- Formen ligger i `punkter` i världsfilen, som [x, z] från -0,5 till 0,5 av storleken. Panelen kan flytta, vrida och ändra
  storlek, men själva punkterna går ännu inte att dra i byggläget. `kantig` ger raka hörn. Koden ligger i `js/mark.js`.

## Figurer som lever

Under **Liv** i panelen väljer man vad en figur gör. Det sparas i fältet `liv`, och koden ligger i `js/liv.js`.

- **Går längs gator** håller sig helst på trottoaren. **Går i ett område** stannar i ett hus, på en plats eller runt sin
  egen plats. Den som står utanför ett valt hus går runt det, och den som står inne stannar inne.
- **Besöker ofta** ger den utflyktsmål, till exempel allt i kategorin Skulpturer.
- **Sitter** väljer närmaste bänk eller stol. **Följer någon** går i en annan figurs spår, med eller utan koppel.
- Figurer stannar och vänder sig mot den som kommer nära, och tröttnar efter en stund.
- Ljuden görs i webbläsaren och blir svagare med avståndet. Sjunger, hummar, grymtar, "hmm" och knarr i stegen.
- Varje spelare ser sin egen version. I byggläget står alla på sin plats. Figurerna går inte i trappor.
- Modeller i kategorierna Figurer, Karaktärer och Djur kan också ha liv. Har modellen leder i filen rör sig ben, armar och huvud,
  annars guppar den bara lite. En modell utan ben, till exempel en som sitter på en bänk, vrider bara huvudet.

## Under jord, våningar och hissar

- **Rum under jord** är en sluten låda. Kryssa i vilka sidor som ska vara öppna. En öppen sida blir en öppning där den
  möter ett annat rum, en nedgång eller ett hus. En tunnel är ett smalt rum med öppna kortsidor. Det som möts måste stå
  i rät vinkel mot varandra, högst tre decimeter isär.
- **Nedgång** är en trappa genom marken eller ett golv. Platsen är överkanten och höjden är hur djupt den går. Man går
  ner från framsidan och kommer ut längst bak. En ny nedgång och ett nytt rum hamnar på samma djup.
  Med en lucka är trappan täckt tills man trycker E. En hemlig lucka visar ingen text.
- **Hiss** stannar vid varje golv framför dörren, så långt höjden räcker: rum, hus, mark och tak. E kallar på den och
  E inne i hissen väljer våning. Den gör själv hål i golven. Varje spelare ser sin egen hisskorg.
- **Osynlig glashiss** är ett val på hissen. Den går från golvet nederst till höjden överst, rakt genom allt däremellan
  utan att göra hål. Korgen syns bara när man är nära, och högst upp stannar man kvar i glaset och ser ut över staden.
- **Skannar ögonen först** är ett val på luckor och hissar. Skanningen tar fem sekunder och godkänner alltid.
- Ett höghus byggs av hus ovanpå varandra. Sätt nästa hus 0,25 m över det förras höjd, och välj "Utan dörr" på dem.
- Under jord når inget dagsljus, så sätt upp lysrör. I byggläget finns ett svagt arbetsljus.

## Skapa texturer

Markera något, öppna Mäklaren och välj "Skapa". Skriv vad du vill ha, på svenska. Beställningen sparas under Skapa och
i Mäklarens logg och väntar där. Be Claude om bilderna i projektet, så ritas de med ComfyUI på din egen dator. Under
tiden kan Mäklaren inte svara, eftersom båda inte får plats på grafikkortet. Panelen visar varför.

- "Prova i världen" visar bilden på objektet utan att spara något.
- "Godkänn och sätt på" sparar den som textur. Ctrl+Z tar bort den från objektet igen.
- "Beställ ändringen" sparar en ny beställning. Skriv vad som ska ändras.

Lägg gärna förlagor i `../privat/referenser`. Claude tittar där innan något ritas eller byggs.

Kräver ComfyUI Desktop, som inte behöver vara öppet. Allt sparas i `../privat/skapat`, och godkända texturer i
`texturer/ai-*.png`. Inget av det följer med till GitHub, så den som hämtar koden därifrån ser ytan utan textur.
Bara Dan kan beställa, inte gästen. `python comfy.py` beskriver kommandona som ritar.

## Privata objekt

Kryssa i "Privat" under "Skylt och kategori" för objekt som visar verkliga personer. De sparas i
`../privat/varld.json` och kommer aldrig med till GitHub. Motorn gör det själv när ett objekt innehåller ett ord ur
listan `"ord"` i den filen. Kör `python privatvarld.py` före en commit för att kontrollera `varld.json`.

## Volym

Skärmar med video har ett vrede från 0 till 10. I byggläget ställer du in grundvärdet, som sparas i
`varld.json`. När du går runt siktar du på vredet och drar med vänster musknapp eller
rullar med mushjulet. Det gäller tills sidan laddas om.

## Väder och stadsljud

Vädret växlar lugnt av sig självt mellan klart, mulet, regn, dimma och blåst, ett nytt ungefär var femte minut. Det är samma
för alla som är inne. Under "Klocka, väder och stadsljud" i byggläget väljer du ett bestämt väder för alla, och volymen eller "Stäng
av väder och ljud" för den egna datorn. Valet av väder sparas i `../privat/vader.json` (`vader.py`).

Klockan är också gemensam. Den börjar på `klockan` i `varld.json` när motorn startar och går sedan vidare, även när ingen
är inne. Reglaget och "Stoppa tiden" gäller alla, tills motorn stängs. Bara du kan ändra väder och klocka, inte gästen.

- `js/vader.js`: hur varje väder ser ut (`VADER`), hur ofta det kommer (`LOTTER`) och hur länge det varar (`PASS`). Det
  regnar inte under tak. I byggläget är dimman tunnare, så att man ser vad man bygger.
- `js/stadsljud.js`: vind, regn, vågor, måsar, fartyg och fabrik, framräknade med Web Audio utan ljudfiler. Vågorna hörs
  från ytor som heter något på Havet eller Hamnen, och fabriken från modellen `fabrik`. Ljuden dämpas inomhus, tystnar
  under jord och sänks när någon pratar.

## Snabbhet

Allt som står still ritas i några få buntar i stället för del för del (`js/samla.js`). Detaljerade modeller får enklare
former på avstånd, som räknas fram när en modell laddas. Nya modeller från Blender behöver inget extra. Figurer, skärmar,
hissar, skyltar och det du har markerat i byggläget ritas som vanligt.

Dubbelklicka på `provstad.bat` för att mäta. Då öppnas en påhittad stad med 100 hus, som inte rör din värld. Stäng
motorns vanliga flik först, tryck på "Mät" och vänta en halv minut. Resultatet visar motorn utan och med buntar.
`python provstad.py 200` ger 200 hus, och `python provstad.py --varld` mäter en kopia av din egen värld. `?mat` efter
motorns vanliga adress visar samma mätare.

## Filer

- `varld.json`: hela världen, en rad per objekt. Den kan ändras för hand medan motorn är igång, och
  webbläsaren visar ändringen inom ett par sekunder. Motorn sparar bara objekt som ändrats. Har samma
  objekt ändrats på två håll gäller filens version, och motorn säger till.
- `texturer/`: PNG-bilder. En textur täcker två meter. Mappen följer med till GitHub, så lägg inga foton här.
- `sakerhetskopior/`: världen kopieras hit vid varje start. Följer inte med till GitHub.
- `../privat/dialoger/`: dialogerna. Följer inte med till GitHub.
- `../privat/exempel/exempel.json`: vilka mediefiler skärmarna kan visa. Följer inte med till GitHub.
- `server.py`: den lokala servern. `medhjalpare.py`: Mäklaren. `js/`: motorn. `lib/`: three.js 0.188 och
  meshoptimizer 1.1 (båda MIT). `provstad.py`: staden att mäta i.

`varld.json` är publik på GitHub. Skriv inget privat i namn på hus och skyltar.
