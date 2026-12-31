# Verse-motorn

Starta genom att dubbelklicka på `starta.bat`. Världen öppnas i webbläsaren på http://localhost:8765.
Stäng det svarta fönstret för att stänga av. Det enda som behövs är Python.

## Gå runt

WASD och mus. Shift springer, mellanslag hoppar, E lyssnar på en dialog, Tab växlar till byggläget.

## Byggläge

- Håll höger musknapp för att titta. WASD flyger, E upp, Q ner, Shift snabbt.
- Klicka på ett objekt och dra i pilarna. 1 flyttar, 2 vrider, 3 ändrar storlek.
- Ctrl+Z ångrar, Ctrl+D kopierar, Delete tar bort.
- Mark och gator är låsta, så att man inte råkar ta tag i dem. Hitta dem med sökrutan.
- "Rita texturer" öppnar ett enkelt ritprogram. En sparad textur sätts på det markerade objektet.

## Filer

- `varld.json`: hela världen, en rad per objekt. Den kan ändras för hand medan motorn är igång, och
  webbläsaren visar ändringen inom ett par sekunder. Motorn sparar bara objekt som ändrats. Har samma
  objekt ändrats på två håll gäller filens version, och motorn säger till.
- `texturer/`: PNG-bilder. En textur täcker två meter. Mappen följer med till GitHub, så lägg inga foton här.
- `sakerhetskopior/`: världen kopieras hit vid varje start. Följer inte med till GitHub.
- `../privat/exempel/exempel.json`: dialoger och media. Följer inte med till GitHub.
- `server.py`: den lokala servern. `js/`: motorn. `lib/`: three.js 0.188 (MIT).

`varld.json` är publik på GitHub. Skriv inget privat i namn på hus och skyltar.
