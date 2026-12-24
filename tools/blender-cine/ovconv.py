import os, sys, glob, subprocess
from PIL import Image
O = '/home/claude/streamv2/public/fx/ov/'
os.makedirs(O + 'boost', exist_ok=True); os.makedirs(O + 'cargador', exist_ok=True)
def webp(src, dst, q=88):
    Image.open(src).save(dst, 'WEBP', quality=q, method=4); print(dst, os.path.getsize(dst))
def vid(folder, dst):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '30', '-i', f'ovr/{folder}/f_%04d.png', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '30',
                    '-row-mt', '1', '-auto-alt-ref', '0', '-deadline', 'good', '-cpu-used', '3', dst], check=True); print(dst, os.path.getsize(dst))
for piece in sys.argv[1:]:
    if piece == 'podio': webp('ovr/podio/f_0001.png', O + 'podio.webp')
    if piece == 'sarten': webp('ovr/sarten/f_0001.png', O + 'sarten.webp')
    if piece == 'placas': webp('ovr/placas/f_0001.png', O + 'placas.webp')
    if piece == 'boost': webp('ovr/boost/f_0001.png', O + 'boost/bar_empty.webp'); webp('ovr/boost/f_0002.png', O + 'boost/bar_full.webp')
    if piece == 'cargador':
        for i in range(31): webp(f'ovr/cargador/f_{i + 1:04d}.png', O + f'cargador/mag_{i:02d}.webp', 85)
    if piece == 'boostpop': webp('ovr/boostpop/f_0001.png', O + 'boost/can.webp'); vid('boostpop', O + 'boost/can-pop.webm')
    if piece == 'placaswing': vid('placaswing', O + 'placas-swing.webm')
