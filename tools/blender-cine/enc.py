import numpy as np, glob, os, sys, subprocess, shutil
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
fs = sorted(glob.glob(f'{src}/f_*.png')); tmp = src + '_fix'
shutil.rmtree(tmp, ignore_errors=True); os.makedirs(tmp)
S = Image.open(fs[0]).width; m = 90
x = np.arange(S, dtype=np.float32); e = np.clip(np.minimum(x, S - 1 - x) / m, 0, 1); e = e * e * (3 - 2 * e)
mask = np.minimum.outer(e, e)
mask[:200, :] = np.maximum(mask[:200, :], np.minimum.outer(np.ones(200), e))
for f in fs:
    im = np.asarray(Image.open(f)).astype(np.float32)
    im[..., 3] = np.clip((im[..., 3] / 255 - 0.03) / 0.97, 0, 1) * mask * 255
    Image.fromarray(im.astype(np.uint8)).save(f'{tmp}/' + os.path.basename(f))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '30', '-i', f'{tmp}/f_%04d.png', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '32',
                '-row-mt', '1', '-auto-alt-ref', '0', '-deadline', 'good', '-cpu-used', '3', out], check=True)
print(out, os.path.getsize(out))
