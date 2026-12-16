"""Helpers for preparing the game's sound files: load, split, measure loudness, encode."""
import subprocess
import numpy as np

SR = 44100


def load(path, sr=SR):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def _biquad_response(b, a, w):
    z = np.exp(-1j * w)
    return (b[0] + b[1] * z + b[2] * z * z) / (a[0] + a[1] * z + a[2] * z * z)


# ITU-R BS.1770 K-weighting (48 kHz coefficients, applied at 48 kHz)
_SHELF = ([1.53512485958697, -2.69169618940638, 1.19839281085285], [1.0, -1.69065929318241, 0.73248077421585])
_HPF = ([1.0, -2.0, 1.0], [1.0, -1.99004745483398, 0.99007225036621])


def kweight(x, sr=SR):
    """K-weighted copy of x (resampled to 48 kHz by FFT, weighted in the frequency domain)."""
    n = 1 << int(np.ceil(np.log2(len(x) + 4096)))
    X = np.fft.rfft(x, n)
    f = np.fft.rfftfreq(n, 1 / sr)
    w = 2 * np.pi * f / 48000
    H = _biquad_response(*_SHELF, w) * _biquad_response(*_HPF, w)
    return np.fft.irfft(X * H, n)[:len(x)]


def momentary_max(x, sr=SR):
    """Loudest 400 ms window, in LUFS (short sounds are padded with silence)."""
    y = kweight(x, sr) ** 2
    win = int(0.4 * sr)
    if len(y) < win:
        y = np.pad(y, (0, win - len(y)))
    c = np.concatenate([[0], np.cumsum(y)])
    m = (c[win:] - c[:-win]) / win
    return -0.691 + 10 * np.log10(max(m.max(), 1e-12))


def integrated(x, sr=SR):
    y = kweight(x, sr) ** 2
    return -0.691 + 10 * np.log10(max(y.mean(), 1e-12))


def peak_db(x):
    return 20 * np.log10(max(np.abs(x).max(), 1e-9))


def envelope(x, sr=SR, hop=0.01):
    h = int(hop * sr)
    n = len(x) // h
    return 10 * np.log10(np.maximum((x[:n * h].reshape(n, h) ** 2).mean(axis=1), 1e-12))


def split(x, sr=SR, thresh=-30, gap=0.08, pre=0.01, tail=0.08):
    """Separate events: frames within `thresh` dB of the loudest frame, joined across short gaps."""
    env = envelope(x, sr)
    on = env > env.max() + thresh
    segs, start, quiet = [], None, 0
    for i, v in enumerate(on):
        if v:
            if start is None:
                start = i
            quiet = 0
        elif start is not None:
            quiet += 1
            if quiet * 0.01 >= gap:
                segs.append((start, i - quiet + 1))
                start, quiet = None, 0
    if start is not None:
        segs.append((start, len(on)))
    out = []
    for a, b in segs:
        s0 = max(0, int((a * 0.01 - pre) * sr))
        s1 = min(len(x), int((b * 0.01 + tail) * sr))
        out.append((s0, s1))
    return out


def fade(x, sr=SR, fin=0.004, fout=0.05):
    x = x.copy()
    a, b = int(fin * sr), min(int(fout * sr), len(x))
    if a:
        x[:a] *= np.linspace(0, 1, a)
    if b:
        x[-b:] *= np.linspace(1, 0, b) ** 2
    return x


def highpass(x, sr=SR, f=60):
    """Gentle high-pass in the frequency domain, to take out rumble and handling noise."""
    n = 1 << int(np.ceil(np.log2(len(x) + 4096)))
    X = np.fft.rfft(x, n)
    fr = np.fft.rfftfreq(n, 1 / sr)
    H = 1 / np.sqrt(1 + (f / np.maximum(fr, 1e-6)) ** 4)
    return np.fft.irfft(X * H, n)[:len(x)]


def lowpass(x, sr=SR, f=1000):
    """Gentle low-pass in the frequency domain (takes a metallic overtone off a low note)."""
    n = 1 << int(np.ceil(np.log2(len(x) + 4096)))
    X = np.fft.rfft(x, n)
    fr = np.fft.rfftfreq(n, 1 / sr)
    return np.fft.irfft(X / np.sqrt(1 + (fr / f) ** 4), n)[:len(x)]


def limit(x, ceiling_db, sr=SR, look=0.002, release=0.02):
    """A gentle peak limiter: gain dips smoothly just around the peaks that pass the ceiling."""
    from numpy.lib.stride_tricks import sliding_window_view as win
    c = 10 ** (ceiling_db / 20)
    w = max(1, int(look * sr))
    env = win(np.pad(np.abs(x), (w, w), mode='edge'), 2 * w + 1).max(axis=1)
    g = np.minimum(1, c / np.maximum(env, 1e-9))
    r = max(1, int(release * sr))
    g = win(np.pad(g, (r, r), mode='edge'), 2 * r + 1).min(axis=1)
    g = np.convolve(np.pad(g, (r, r), mode='edge'), np.hanning(r) / np.hanning(r).sum(), mode='same')[r:-r]
    return x * np.minimum(g, 1)


def encode(x, path, sr=SR, quality=5, bitrate=None):
    """Mono MP3 (decodeAudioData reads it in every browser)."""
    args = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-',
            '-c:a', 'libmp3lame'] + (['-b:a', bitrate] if bitrate else ['-q:a', str(quality)]) + [path]
    subprocess.run(args, input=x.astype(np.float32).tobytes(), check=True)
