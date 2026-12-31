# Chattverse

Gör en exporterad WhatsApp-chatt till en värld att gå runt i. Allt körs lokalt.
Visionen, besluten och nästa steg står i `privat\planering\PLAN.md`, som bara finns på datorn.

## Köra sorteringen

Lägg chattfilen och mediefilerna tillsammans i `E:\ChattArkiv\privat\chatt`. Mappen `privat` är undantagen från Git.
Skriptet hittar `_chat.txt` av sig självt. Heter filen något annat och mappen har fler textfiler
anger du chattfilen i stället för mappen.

1. Kontrollera att filen läses rätt. Det går på några sekunder.

   ```powershell
   python E:\ChattArkiv\sortering\sortera.py kolla E:\ChattArkiv\privat\chatt
   ```

2. Prova på fem delar spridda över åren. Du får också en tidsuppskattning för hela chatten.

   ```powershell
   python E:\ChattArkiv\sortering\sortera.py prova E:\ChattArkiv\privat\chatt
   ```

   Lägg till `--dag 2023-11-27` för att även ta med en dag som du själv känner till.

3. Kör allt när provet ser bra ut. Stäng av viloläget och låt datorn stå över natten.
   Avbryt med Ctrl+C när du vill. Samma kommando fortsätter där det slutade.

   ```powershell
   python E:\ChattArkiv\sortering\sortera.py allt E:\ChattArkiv\privat\chatt
   ```

Resultatet är `E:\ChattArkiv\privat\chatt\_chattverse\oversikt.html`. Öppna den i din vanliga webbläsare,
inte i Claude-appen.

### Samtal och långa utlägg

- Ett samtal tar slut efter 120 minuters tystnad. `tider` visar hur chatten delas med andra
  gränser, och `tider E:\ChattArkiv\privat\chatt --dag 2023-11-27` visar en enskild dag.
  Ändra med till exempel `--paus 180`, och använd samma värde i `prova` och `allt`.
- Sidan visar alltid hela samtal, med träffarna markerade.
- Långa utlägg är minst 400 tecken från samma person, även uppdelat på flera meddelanden i rad.
- Fliken Scener samlar era spelade dialoger. Personer som bara förekommer där märks "rollfigur".
- I fliken Samtal kan du sortera efter flest skratt, eller bara visa samtal där Gemma inte lyfte
  fram något. Så ser du vad hon har valt bort.
- "Kanske samma som" betyder att Gemma misstänker en dubblett men att namnen är för olika för
  att slås ihop automatiskt.

## Uppskatta hur känslig chatten är

Gemma granskar ett stickprov på 40 delar spridda över åren. Personnummer, koder, telefonnummer
och adresser söks i hela chatten. Lägg till `--allt` för att låta Gemma granska allt.

```powershell
python E:\ChattArkiv\sortering\kanslighet.py E:\ChattArkiv\privat\chatt
```

Rapporten är `E:\ChattArkiv\privat\chatt\_chattverse\kanslighet.html`. Kör inte skriptet samtidigt som
`sortera.py`, eftersom båda behöver grafikkortet.

## Sekretess

- Skriptet pratar bara med Ollama på den egna datorn och vägrar molnmodeller.
- Terminalen visar bara antal, årtal och tider. Den texten går bra att visa för Claude.
- I `_chattverse` ligger hela chatten i klartext. Lägg den aldrig i Git.
- Resultatsidan är spärrad från att hämta något från nätet.

## Filer

- `sortera.py`: läser, analyserar och sammanställer
- `oversikt_mall.html`: mallen för resultatsidan
- `kanslighet.py`, `kanslighet_mall.html`: känslighetsrapporten
- `test/`: påhittade chattar och tester (`python test\test_sortera.py`, `python test\test_kanslighet.py`, `python test\test_bildregister.py`)
