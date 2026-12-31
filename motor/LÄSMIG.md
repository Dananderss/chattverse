# Verse-motorn

Starta genom att dubbelklicka på `starta.bat`. Världen öppnas i webbläsaren på http://localhost:8765.
Stäng det svarta fönstret för att stänga av. Det enda som behövs är Python.

## Gå runt

WASD och mus. Shift springer, mellanslag hoppar, E lyssnar på en dialog, Tab växlar till byggläget.

## Byggläge

- Håll ner mushjulet för att titta. WASD flyger, E upp, Q ner, Shift snabbt.
- Klicka på ett objekt och dra i pilarna. 1 flyttar, 2 vrider, 3 ändrar storlek.
- Ctrl+Z ångrar, Ctrl+D kopierar, Delete tar bort.
- Mark och gator är låsta, så att man inte råkar ta tag i dem. Hitta dem med sökrutan.
- "Rita texturer" öppnar ett enkelt ritprogram. En sparad textur sätts på det markerade objektet.

## Dialoger

Knappen "Dialoger" i byggläget öppnar redigeraren. Varje dialog är en textfil i `../privat/dialoger` och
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

- Fråga om chatten. Mäklaren söker fram fem avsnitt och visar vilka som svaret bygger på.
- "Föreslå något" ger ett förslag som du godkänner, ratar, sparar till senare eller kommenterar.
- "Ta en bild" (P) tar en bild som du kan rita på och skicka till Mäklaren eller till Claude.
- "Till Claude" sparar texten i loggen. Inget skickas automatiskt.

Loggen ligger i `../privat/medhjalpare`: `LOGG.md` att läsa, `forslag.json` att ändra i, och `bilder`.

## Volym

Skärmar med video har ett vrede från 0 till 10. I byggläget ställer du in grundvärdet, som sparas i
`varld.json`. När du går runt siktar du på vredet och vrider med mushjulet. Det gäller tills sidan laddas om.

## Filer

- `varld.json`: hela världen, en rad per objekt. Den kan ändras för hand medan motorn är igång, och
  webbläsaren visar ändringen inom ett par sekunder. Motorn sparar bara objekt som ändrats. Har samma
  objekt ändrats på två håll gäller filens version, och motorn säger till.
- `texturer/`: PNG-bilder. En textur täcker två meter. Mappen följer med till GitHub, så lägg inga foton här.
- `sakerhetskopior/`: världen kopieras hit vid varje start. Följer inte med till GitHub.
- `../privat/dialoger/`: dialogerna. Följer inte med till GitHub.
- `../privat/exempel/exempel.json`: vilka mediefiler skärmarna kan visa. Följer inte med till GitHub.
- `server.py`: den lokala servern. `medhjalpare.py`: Mäklaren. `js/`: motorn. `lib/`: three.js 0.188 (MIT).

`varld.json` är publik på GitHub. Skriv inget privat i namn på hus och skyltar.
