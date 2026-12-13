#!/usr/bin/env python3
# tools/rom-photoreal/clipscore.py: how photographic does CLIP (ViT-B/32, MIT licence) find each image?
# score = probability mass CLIP puts on the photo prompts when it must pick one of photo prompts and non-photo prompts. 0..1, higher is more photographic.
# usage: python3 clipscore.py <models-dir> image1.png image2.png ...   -> prints "<score>  <path>" per image
import sys, os, numpy as np, onnxruntime as ort
from PIL import Image
from tokenizers import Tokenizer
PHOTO = ["a photograph of a landscape with trees, grass and a river", "a real photo taken with a camera outdoors", "a photorealistic scene, shot on a DSLR camera", "a high resolution photo of nature"]
OTHER = ["pixel art video game screenshot", "an 8-bit retro video game", "a cartoon illustration", "a painting", "a low resolution game graphic", "a drawing with crayons", "a 3d render of a toy diorama"]
mdir = sys.argv[1]
tok = Tokenizer.from_file(os.path.join(mdir, "clip-tokenizer.json")); tok.enable_padding(length=77, pad_id=0); tok.enable_truncation(77)
txt = ort.InferenceSession(os.path.join(mdir, "clip-text-q.onnx"), providers=["CPUExecutionProvider"])
vis = ort.InferenceSession(os.path.join(mdir, "clip-vision-q.onnx"), providers=["CPUExecutionProvider"])
ids = np.array([e.ids for e in tok.encode_batch(PHOTO + OTHER)], dtype=np.int64)
T = txt.run(None, {"input_ids": ids})[0]; T = T / np.linalg.norm(T, axis=1, keepdims=True)
MEAN = np.array([0.48145466, 0.4578275, 0.40821073], dtype=np.float32); STD = np.array([0.26862954, 0.26130258, 0.27577711], dtype=np.float32)
def embed(path):
    im = Image.open(path).convert("RGB"); w, h = im.size; s = 224 / min(w, h)
    im = im.resize((max(224, round(w * s)), max(224, round(h * s))), Image.BICUBIC); w, h = im.size
    im = im.crop(((w - 224) // 2, (h - 224) // 2, (w - 224) // 2 + 224, (h - 224) // 2 + 224))
    x = ((np.asarray(im, dtype=np.float32) / 255 - MEAN) / STD).transpose(2, 0, 1)[None]
    v = vis.run(None, {"pixel_values": x})[0][0]; return v / np.linalg.norm(v)
for p in sys.argv[2:]:
    logits = 100.0 * T @ embed(p); e = np.exp(logits - logits.max()); pr = e / e.sum()
    print("%.3f  %s" % (pr[:len(PHOTO)].sum(), p))
