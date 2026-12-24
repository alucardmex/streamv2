# Alertas de cine (Blender)

De aquí salen los videos de `public/fx/` que usan los efectos de cine de las alertas:
`airdrop.webm` (🎬 Airdrop cine), `avion.webm` (✈️ Avión cine) y `granada.webm` (💥 Granada cine).

1. `pip install bpy fonttools brotli` (Blender como módulo de Python).
2. Convierte las letras a TTF (Blender no lee woff2) y guárdalas junto a los scripts como `blackops.ttf` y `saira.ttf`.
3. Arma la escena: `build.py` (airdrop), `avion.py` o `granada.py` (estos dos usan `blib.py`, las piezas en común).
4. Renderiza cuadro por cuadro (Cycles, fondo transparente): `python3 rall.py escena.blend carpeta/f_`
5. Pasa a WebM con transparencia: `python3 enc.py carpeta salida.webm` (suaviza las orillas y quita la sombra muy tenue del piso).

Las tres escenas usan la misma cámara: así el lugar donde sale la foto es el mismo en los tres videos.
