# Packs the drawn picture into background.tiff. Usage: python3 scripts/dmg/tiff.py <picture.png>
#
# electron-builder makes the window as large as the first picture in the file, in pixels, while Finder draws it
# by its size in points. So the first picture has 600 x 400 pixels at a low resolution (24 dpi = 1800 x 1200 points):
# the window stays 600 x 400, and the picture still covers the space around it when the window is made larger.
# The second picture is the sharp one that is shown.
import os
import sys

from PIL import Image

sharp = Image.open(sys.argv[1]).convert("RGB")
assert sharp.size == (3600, 2400)
sharp.encoderinfo = {"compression": "tiff_lzw", "dpi": (144, 144)}  # settings of this picture, small has its own in save()
small = sharp.resize((600, 400), Image.LANCZOS)

output = os.path.join(os.path.dirname(os.path.abspath(__file__)), "background.tiff")
small.save(output, save_all=True, append_images=[sharp], compression="tiff_lzw", dpi=(24, 24))
