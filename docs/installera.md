# Installera Elevdokumentation

Elevdokumentation är ett program för din egen dator. Allt du skriver in sparas bara på datorn — ingenting skickas till någon server.

## 1. Ladda ner

Gå till [sidan med versioner](https://github.com/socawi-ai/elevdokumentation/releases/latest) och ladda ner filen för din dator (den finns under **Assets** längst ner):

| Dator | Fil |
|---|---|
| Windows | `Elevdokumentation-…-installer.exe` |
| Mac med Apple-chip (M1, M2, M3 …) | `Elevdokumentation-…-mac-arm64.dmg` |
| Mac med Intel-processor | `Elevdokumentation-…-mac-x64.dmg` |
| Fedora | `Elevdokumentation-…-fedora.x86_64.rpm` |
| Annan Linux | `Elevdokumentation-…-linux.AppImage` |

Osäker på vilken Mac du har? Klicka på äpplet uppe till vänster → **Om den här datorn**. Står det *Chip Apple M…* har du Apple-chip, står det *Processor Intel* har du Intel.

## 2. Installera

Appen är ännu inte signerad hos Apple och Microsoft, så datorn varnar första gången du öppnar den. Det är väntat.

### Windows

1. Öppna `Elevdokumentation-…-installer.exe`.
2. Om det står **Windows skyddade datorn**: klicka på **Mer information** och sedan **Kör ändå**.
3. Följ installationen. Appen hamnar på Start-menyn och skrivbordet.

Får du inte installera program på din jobbdator kan du ladda ner `…-windows-portable.zip` i stället, packa upp den och starta `Elevdokumentation.exe` i mappen.

### Mac

1. Öppna `.dmg`-filen och dra **Elevdokumentation** till mappen **Program**.
2. Öppna appen från Program-mappen. macOS säger att den inte kan öppnas — klicka på **Klar** (eller **OK**).
3. Öppna **Systeminställningar → Integritet och säkerhet**, scrolla ner och klicka på **Öppna ändå** vid Elevdokumentation. Bekräfta med ditt lösenord.

Det behövs bara första gången.

### Fedora

Öppna en terminal i mappen där filen ligger och kör:

```
sudo dnf install ./Elevdokumentation-*-fedora.x86_64.rpm
```

### Annan Linux

Högerklicka på `.AppImage`-filen → **Egenskaper** → markera **Tillåt att köra som program** (eller kör `chmod +x Elevdokumentation-*.AppImage`) och dubbelklicka sedan på den.

## 3. Skydda datorn

Appen innehåller uppgifter om elever. Se till att datorn har diskkryptering påslagen och ett lösenord vid inloggning:

- **Windows:** BitLocker (Inställningar → Sekretess och säkerhet → Enhetskryptering).
- **Mac:** FileVault (Systeminställningar → Integritet och säkerhet → FileVault).

## Säkerhetskopior

Appen sparar en säkerhetskopia av all data en gång om dagen (de 30 senaste sparas). Du hittar dem via **Arkiv → Öppna mappen med säkerhetskopior**. De ligger på samma dator, så kopiera då och då en av dem till ett USB-minne eller liknande — om datorn går sönder försvinner annars allt.

En säkerhetskopia läses in under **Inställningar → Flytta eller säkerhetskopiera data → Välj fil…**.

## Uppdatera

När en ny version finns visar appen en ruta om det (den frågar GitHub högst en gång om dagen; det kan stängas av under **Hjälp**). Klicka på **Ladda ner** och installera den nya versionen på samma sätt som första gången, ovanpå den gamla. Dina elever och all annan data finns kvar.

## Flytta till en ny dator

1. På den gamla datorn: **Inställningar → Flytta eller säkerhetskopiera data → Ladda ner**.
2. Flytta filen till den nya datorn (t.ex. med ett USB-minne — inte med e-post).
3. På den nya datorn: installera appen och välj **Välj fil…** under samma rubrik.

## Avinstallera

Avinstallera som andra program. Din data tas **inte** bort — den ligger kvar i

- Windows: `%APPDATA%\Elevdokumentation`
- Mac: `~/Library/Application Support/Elevdokumentation`
- Linux: `~/.config/Elevdokumentation`

Radera den mappen om datorn ska lämnas vidare.
