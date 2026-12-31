# Objekt från Blender

Glb-filerna byggs av `../blender/bygg_objekt.py`, som också skriver `objekt.json` med namn, kategori, storlek
och vad man krockar med. Ändra i skriptet och kör till exempel:

```
blender --background --factory-startup --python bygg_objekt.py -- skrivbord tavla
```

`../blender/skulpturer.py` bygger gargoyler, byster och masker på samma sätt.

Med `--blend MAPP` sparas även `.blend`-filer att öppna i Blender, och med `--bilder MAPP` en bild av varje objekt.

`../js/modell.js` läser filerna. Materialet `Farg` följer objektets färg, textur och reglage. `Bild`, `Bild 1` och
så vidare kan få en egen textur. Skivomslag och tavlor är påhittade. Lägg aldrig foton eller riktiga omslag här,
för mappen följer med till GitHub.

# Texturer från ComfyUI

`../comfy.py` beställer bilder av ComfyUI, som körs lokalt. De sparas i `../../privat/skapat`. Godkända texturer
kopieras till `../texturer/ai-*.png`. Inget av det följer med till GitHub.
