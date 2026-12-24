# Airdrop cine (Blender)

De aquí sale `public/fx/airdrop.webm`, el video del efecto **🎬 Airdrop cine** de las alertas.

1. `pip install bpy fonttools brotli` (Blender como módulo de Python).
2. Convierte las letras a TTF (Blender no lee woff2) y guárdalas junto a `build.py` como `blackops.ttf` y `saira.ttf`.
3. `python3 build.py` arma la escena (`airdrop.blend`) y `python3 rall.py` la renderiza cuadro por cuadro (Cycles, fondo transparente).
4. Se pasa a WebM con transparencia:
   `ffmpeg -framerate 30 -i frames/f_%04d.png -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf 32 -auto-alt-ref 0 airdrop.webm`
