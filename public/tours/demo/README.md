# Tour balík

Toto je jeden "tour balík" = jedna prehliadka interiéru. Skladá sa z:

- `tour.json` — popis prehliadky (miestnosti, flagy, pôdorys). Tvorí sa v EDIT režime.
- `*.webp` — equirectangular panorámy (2:1), jedna na miestnosť. Sem dáš výstup z UE5 appky.
- `podorys.png` — obrázok pôdorysu (voliteľné).

## Ako pridať vlastný interiér

1. Vyrenderuj panorámy v UE5 appke a ulož ich sem (napr. `obyvacka.webp`, `kuchyna.webp`...).
   Odporúčaná veľkosť pre web: ~4096×2048, WebP.
   Konverzia z originálu (kvalita 86 je overený štart pre panorámy):

   ```powershell
   ffmpeg -i panorama.jpg -c:v libwebp -lossless 0 -quality 86 `
     -compression_level 6 -preset picture -pix_fmt yuv420p panorama.webp
   ```
2. Daj sem aj `podorys.png` (pôdorys interiéru).
3. Spusti web s `?edit=1`, naklikaj flagy a body pôdorysu.
4. Klikni **Stiahnuť tour.json** a prepíš ním tento súbor.
5. `git push` → Vercel nasadí.

## Nový interiér = nový priečinok

Skopíruj celý priečinok (napr. `public/tours/byt-kosice/`), vymeň obrázky a `tour.json`.
Na webe potom len ukáž komponent na novú cestu:

```jsx
<Tour src="/tours/byt-kosice/tour.json" />
```

> Pozn.: ukážkový `tour.json` odkazuje na `obyvacka.webp`, `kuchyna.webp`, `spalna.webp`
> a `podorys.png`, ktoré tu zatiaľ nie sú — kým ich sem nedáš, viewer zobrazí chybu
> načítania. Doplň svoje obrázky (alebo uprav názvy v `tour.json`).
