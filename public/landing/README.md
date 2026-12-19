# Obrázky pre úvodnú stránku

Sem dáš obrázky, na ktoré odkazuje `public/landing.json` (resp. `src/site/siteConfig.js`
ako fallback). Všetky sú **voliteľné** — kým ich nedoplníš, zobrazí sa elegantná
farebná výplň.

- `1.webp`, `2.webp`, `3.webp` — vizualizácie do caruselu. Odporúčané ~1920×1080 (carusel je 16:9).
- `byt-1.webp`, `byt-2.webp`, `byt-3.webp` — náhľady na karty bytov. Odporúčané ~800×550.

Formát je **WebP**. Konverzia z originálu:

```powershell
# vizualizácia / fotka
ffmpeg -i vizual.png -c:v libwebp -lossless 0 -quality 82 `
  -compression_level 6 -preset picture -pix_fmt yuv420p vizual.webp

# výkres alebo obrázok s drobným textom — bezstratovo, nech text zostane ostrý
ffmpeg -i vykres.png -c:v libwebp -lossless 1 -compression_level 6 vykres.webp
```

## Cesty

Cesty k obrázkom sú vždy relatívne k priečinku `public/`, nie k tomuto priečinku.
Obrázok, ktorý leží tu, sa teda v konfigurácii píše ako `landing/1.webp`.

Názvy musia sedieť s `image:` v `public/landing.json` (alebo si tam cesty uprav
v EDIT režime a klikni Export).
