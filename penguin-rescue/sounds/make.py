"""Builds the game's sound files from public-domain (CC0) recordings.

    python3 sounds/make.py <cache folder>

Downloads every source listed in SOURCES into the cache folder (once), then cuts, cleans and
loudness-matches the pieces and writes them here as small mono MP3s, plus manifest.json, which
src/audio.ts reads. Every piece is normalised to the same loudness (TARGET), so the mix lives in
one place: the LEVELS table in src/audio.ts. Credits are in CREDITS.md.
"""
import json
import os
import subprocess
import sys
import urllib.parse

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from audiolib import SR, load, split, envelope, fade, highpass, lowpass, limit, momentary_max, integrated, peak_db, encode  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
TARGET = -20.0  # LUFS: loudest moment of a one-shot, or the average of a loop
CEILING = -1.0  # dBFS peak

VCSL = 'https://raw.githubusercontent.com/sgossner/VCSL/master/'
FS = 'https://cdn.freesound.org/previews/'
SOURCES = {
    # Freesound (CC0)
    'step_snow': FS + '613/613849_9250976-hq.ogg',
    'rustle': FS + '449/449127_8895476-hq.ogg',
    'crack_long': FS + '342/342546_3562222-hq.ogg',
    'splash': FS + '398/398032_7586736-hq.ogg',
    'splash2': FS + '398/398039_7586736-hq.ogg',
    'honk': FS + '805/805297_17326459-hq.ogg',
    'gust': FS + '569/569109_10612333-hq.ogg',
    'whale': FS + '361/361423_2940947-hq.ogg',
    'wind': FS + '444/444921_8439257-hq.ogg',
    'rain': FS + '501/501243_8644110-hq.ogg',
    'waves': FS + '518/518669_6089496-hq.ogg',
    'blizzard': FS + '521/521820_9395330-hq.ogg',
    'skates': FS + '593/593623_12589944-hq.ogg',
    'pages': FS + '535/535358_10912485-hq.ogg',
    'bubbles': FS + '389/389626_4103633-hq.ogg',
    'paddle': FS + '316/316598_2291325-hq.ogg',
    'cork': FS + '622/622150_11995365-hq.ogg',
    'bite': FS + '521/521253_9363865-hq.ogg',
    'shutter': FS + '520/520684_10067806-hq.ogg',
    # Kenney, 50 RPG sound effects (CC0)
    'kenney': 'https://opengameart.org/sites/default/files/RPGsounds_Kenney.zip',
}
GLOCK = 'Idiophones/Struck Idiophones/Glockenspiel/glock_soft_{}.wav'
VIBES = 'Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_{}_v2_rr1_Main.wav'
CHIME = 'Idiophones/Struck Idiophones/Hand Chimes/sus_{}_r01_main.wav'
MARK = 'Idiophones/Struck Idiophones/Mark Trees/Legacy/windchimes_asc1.wav'
# sample name -> sounding pitch (MIDI, measured: the glockenspiel is tuned a little sharp)
GLOCK_NOTES = {'G4_01': 79.08, 'C5_02': 84.12, 'G5_01': 91.12, 'C6_01': 96.16, 'G6_01': 103.16}
VIBES_NOTES = {'F2': 53, 'A2': 57, 'C3': 60, 'E3': 64, 'G3': 67, 'B3': 71, 'D4': 74, 'F4': 77, 'A4': 81, 'C5': 84, 'E5': 88}
CHIME_NOTES = {'C5': 84.01, 'C6': 95.98}


def fetch(cache):
    os.makedirs(cache, exist_ok=True)
    urls = dict(SOURCES)
    for k, v in GLOCK_NOTES.items():
        urls['glock_' + k] = VCSL + urllib.parse.quote(GLOCK.format(k))
    for k in VIBES_NOTES:
        urls['vibes_' + k] = VCSL + urllib.parse.quote(VIBES.format(k))
    for k in CHIME_NOTES:
        urls['chime_' + k] = VCSL + urllib.parse.quote(CHIME.format(k))
    urls['mark'] = VCSL + urllib.parse.quote(MARK)
    for name, url in urls.items():
        out = os.path.join(cache, name + os.path.splitext(urllib.parse.urlparse(url).path)[1])
        if not os.path.exists(out):
            subprocess.run(['curl', '-sfL', '-o', out, url], check=True)
            if out.endswith('.zip'):
                subprocess.run(['unzip', '-oqj', out, '*.ogg', '-d', os.path.join(cache, 'kenney')], check=True)
    return lambda name: next(os.path.join(cache, f) for f in os.listdir(cache) if os.path.splitext(f)[0] == name)


def level(x, loop=False):
    """Scale to TARGET loudness; peaks that would pass the ceiling are limited (or, failing that, turned down)."""
    measure = integrated if loop else momentary_max
    y = x * 10 ** ((TARGET - measure(x)) / 20)
    for _ in range(3):
        if peak_db(y) <= CEILING:
            break
        # only clicks and crackles pass the ceiling: limit them, then match the loudness again
        y = limit(y, CEILING - 1.5)
        y = y * 10 ** ((TARGET - measure(y)) / 20)
    else:
        over = peak_db(y) - CEILING
        if over > 0:
            y *= 10 ** (-over / 20)
    return y


def pieces(x, picks, **kw):
    segs = split(x, **kw)
    return [x[a:b] for i, (a, b) in enumerate(segs) if i in picks]


def sprite(name, parts, manifest, quality=5, extra=None):
    """Writes the parts into one file with gaps between, and records where each starts."""
    gap = np.zeros(int(0.3 * SR))
    out, segs, t = [gap], [], len(gap)
    for p in parts:
        p = level(fade(highpass(p)))
        segs.append([round(t / SR, 4), round(len(p) / SR, 4)])
        out += [p, gap]
        t += len(p) + len(gap)
    encode(np.concatenate(out), os.path.join(HERE, name + '.mp3'), quality=quality)
    manifest[name] = {'segs': segs, **(extra or {})}


def loop(name, x, start, length, manifest, xfade=2.0, pad=0.3):
    """A seamless loop: the end crossfades into the start, with a margin each side so the
    browser can loop between loopStart and loopEnd without hearing the MP3's edges."""
    a, P, X, m = int(start * SR), int(length * SR), int(xfade * SR), int(pad * SR)
    body = highpass(x[a:a + P + X])
    out = body[:P].copy()
    k = np.linspace(0, np.pi / 2, X)
    out[:X] = body[P:P + X] * np.cos(k) + body[:X] * np.sin(k)
    out = level(out, loop=True)
    encode(np.concatenate([out[-m:], out, out[:m]]), os.path.join(HERE, name + '.mp3'), bitrate='64k')
    manifest[name] = {'loop': [pad, pad + length]}


def swell(x, db=-8, lead=0.06):
    """Skips a slow fade-in: starts `lead` seconds before the sound first comes within `db` of its peak."""
    env = envelope(x)
    i = int(np.argmax(env > env.max() + db))
    return x[max(0, int((i * 0.01 - lead) * SR)):]


def note(x, keep, tail=0.6):
    """One instrument note from its attack, `keep` seconds long with a gentle release."""
    i = max(0, int(np.argmax(np.abs(x))) - int(0.003 * SR))
    y = x[i:i + int(keep * SR)]
    return fade(y, fin=0.002, fout=min(tail, keep / 2))


def main():
    src = fetch(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '.cache'))
    kenney = lambda n: load(os.path.join(os.path.dirname(src('honk')), 'kenney', n + '.ogg'))
    m = {}
    sprite('step_snow', pieces(load(src('step_snow')), {0, 2, 3, 4, 5, 8, 10, 11}), m)
    sprite('step_ground', [kenney(f'footstep0{i}') for i in (0, 1, 2, 3, 5, 6, 8, 9)], m)
    sprite('rustle', pieces(load(src('rustle')), {0, 1, 3, 4, 6}), m)
    sprite('crack', pieces(load(src('crack_long')), {0, 3, 5, 7, 11, 12}), m)
    sprite('splash', pieces(load(src('splash')), {0}) + pieces(load(src('splash2')), {0}), m)
    sprite('honk', pieces(load(src('honk')), {0}), m)
    sprite('gust', pieces(load(src('gust')), {0}), m)
    sprite('grumble', pieces(load(src('whale')), {1, 2, 11}), m)
    sprite('page', pieces(load(src('pages')), {2, 7, 9, 10}), m)
    # skates gliding on ice, the blade's edge softened into a belly-slide
    sprite('slide', [swell(lowpass(p, f=5000)) for p in pieces(load(src('skates')), {0, 1, 2, 3})], m)
    bub = load(src('bubbles'))
    sprite('bubbles', [bub[int(t * SR):int((t + 0.55) * SR)] for t in (0.15, 0.85, 1.6, 2.35, 3.1)], m)
    sprite('swim', pieces(load(src('paddle')), {0}), m)
    sprite('pop', pieces(load(src('cork')), {0}), m)
    sprite('munch', pieces(load(src('bite')), {0}), m)
    sprite('shutter', pieces(load(src('shutter')), {0}), m)
    sprite('fold', [kenney(n) for n in ('bookClose', 'bookPlace1', 'bookPlace2')], m)
    # instruments: each note with its sounding pitch, so the game can play any note from the nearest
    sprite('glock', [note(load(src('glock_' + k)), 2.4) for k in GLOCK_NOTES], m, quality=3,
           extra={'midi': list(GLOCK_NOTES.values())})
    # the low F bar rings with a loud inharmonic overtone (1.9 kHz): soften it
    vib = lambda k: lowpass(load(src('vibes_' + k)), f=1100) if k == 'F2' else load(src('vibes_' + k))
    sprite('vibes', [note(vib(k), 2.6, tail=1.2) for k in VIBES_NOTES], m, quality=3,
           extra={'midi': list(VIBES_NOTES.values())})
    sprite('chime', [note(load(src('chime_' + k)), 3.5, tail=1.5) for k in CHIME_NOTES], m, quality=3,
           extra={'midi': list(CHIME_NOTES.values())})
    sprite('shimmer', [note(load(src('mark')), 3.0, tail=1.2)], m, quality=3)
    loop('wind', load(src('wind')), 5, 24, m)
    loop('rain', load(src('rain')), 22, 22, m)
    loop('waves', load(src('waves')), 4, 30, m)
    loop('blizzard', load(src('blizzard')), 10, 28, m)
    with open(os.path.join(HERE, 'manifest.json'), 'w') as f:
        json.dump(m, f, indent=1)
    total = sum(os.path.getsize(os.path.join(HERE, k + '.mp3')) for k in m)
    print(f'{len(m)} files, {total / 1024:.0f} KB')


if __name__ == '__main__':
    main()
