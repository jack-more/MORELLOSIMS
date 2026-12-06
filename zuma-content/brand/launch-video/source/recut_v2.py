# Recut of the 15 s ZUMA draft: cuts on the music's hits, hopecore stock cut in, corporate stock out.
# Stock: Mixkit clips under the Mixkit Stock Video FREE licence only (commercial and ads allowed); the restricted ones are not used.
# Usage: python recut_v2.py DRAFT.mp4 STOCK_DIR OUT.mp4
import subprocess, sys, os, tempfile
DRAFT, ST, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
W, H, FPS = 1080, 1920, 24
TOTAL = 15.072
# (start, end, source, in-point). 'D' = the draft itself. Cut points are the music hits measured from the draft's audio.
EDL = [
    (0.00, 0.80, '683', 7.0),     # sparks burst: the hook
    (0.80, 1.70, '1191', 2.0),    # palm against the sunset
    (1.70, 2.60, 'D', 1.70),      # the dropper; the drop falls on the 2.6 s hit
    (2.60, 2.81, 'D', 4.00),      # ZUMA cap, a flash on the hit
    (2.81, 3.60, '1276', 1.6),    # underwater jump
    (3.60, 4.40, 'D', 3.00),      # Lightbox palm
    (4.40, 5.02, '4033', 3.0),    # aurora
    (5.02, 5.20, 'D', 5.00),      # run of fast cuts on the 5.0 to 6.5 s hits
    (5.20, 5.41, '4185', 1.0),
    (5.41, 5.60, '4155', 5.9),
    (5.60, 5.80, '52497', 5.0),
    (5.80, 5.97, '4556', 6.0),
    (5.97, 6.13, 'D', 4.40),
    (6.13, 6.32, '683', 8.0),
    (6.32, 6.50, 'D', 5.40),
    (6.50, 7.04, '50840', 2.0),   # sun through the trees
    (7.04, 7.27, 'D', 6.00),      # city at sunset
    (7.27, 8.03, '50134', 6.0),   # road into the sunset
    (8.03, 9.03, 'D', 11.00),     # RT-3 on stone: the product holds a full beat
    (9.03, 9.78, '1170', 5.0),    # palms at sunrise
    (9.78, 10.03, 'D', 12.00),    # earth sunrise
    (10.03, 10.26, '52497', 6.0), # second run on the 10.0 to 11.0 s hits
    (10.26, 10.45, '4155', 6.2),
    (10.45, 10.77, '4556', 8.0),
    (10.77, 11.03, '1276', 3.0),
    (11.03, 12.30, '51500', 3.0), # a breath: waves from above
    (12.30, TOTAL, 'D', 13.00),   # end on RT-3 over the Lightbox, slowed to fill
]
DRAFT_END = 15.072
tmp = tempfile.mkdtemp()
GRADE_STOCK = 'eq=saturation=1.12:contrast=1.04:gamma=1.02,colorbalance=rm=0.03:bm=-0.03'
parts = []
for n, (a, b, src, i) in enumerate(EDL):
    dur = b - a; path = DRAFT if src == 'D' else os.path.join(ST, f'{src}.mp4')
    speed = 1.0
    if src == 'D' and i + dur > DRAFT_END: speed = (DRAFT_END - i) / dur      # stretch the last shot to fill
    vf = [f'setpts=PTS/{speed}' if speed != 1.0 else None,
          f'scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos', f'crop={W}:{H}',
          None if src == 'D' else GRADE_STOCK,
          'noise=alls=5:allf=t', f'fps={FPS}', 'setsar=1', 'format=yuv420p']
    o = os.path.join(tmp, f'{n:02d}.mp4')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{i}', '-i', path, '-t', f'{dur * speed:.4f}', '-an',
                    '-vf', ','.join(x for x in vf if x), '-frames:v', str(round(dur * FPS)),
                    '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', o], check=True)
    parts.append(o)
lst = os.path.join(tmp, 'list.txt'); open(lst, 'w').write(''.join(f"file '{p}'\n" for p in parts))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-i', DRAFT,
                '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-c:a', 'aac', '-b:a', '192k',
                '-t', f'{TOTAL}', '-movflags', '+faststart', OUT], check=True)
print('ok', OUT)
