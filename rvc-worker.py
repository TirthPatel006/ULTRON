"""Local RVC worker. No network downloads are permitted from this process."""
import base64
import contextlib
import io
import json
import sys
import tempfile
import wave
from pathlib import Path


def reply(value):
    sys.stdout.write('ULTRON_RVC:' + json.dumps(value, separators=(',', ':')) + '\n')
    sys.stdout.flush()


def initialize(config):
    # rvc-python otherwise downloads base assets on construction. Require a
    # locally installed, explicitly approved runtime instead.
    import rvc_python.infer as module
    module.download_rvc_models = lambda _directory: None
    device = config['device']
    if device == 'auto':
        import torch
        device = 'cuda:0' if torch.cuda.is_available() else 'cpu'
    if device.startswith('cuda'):
        import torch
        if not torch.cuda.is_available():
            device = 'cpu'
    with contextlib.redirect_stdout(sys.stderr):
        engine = module.RVCInference(device=device, model_path=config['model'], index_path=config['index'])
        engine.set_params(f0up_key=config['pitch'], index_rate=config['strength'], f0method='rmvpe', protect=0.33)
    return engine


def convert(engine, request):
    raw = base64.b64decode(request['pcm'], validate=True)
    with tempfile.TemporaryDirectory(prefix='ultron-rvc-') as folder:
        source = Path(folder) / 'input.wav'
        target = Path(folder) / 'output.wav'
        with wave.open(str(source), 'wb') as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(request['sampleRate'])
            wav.writeframes(raw)
        with contextlib.redirect_stdout(sys.stderr):
            engine.infer_file(str(source), str(target))
        import numpy as np
        import soundfile as sf
        samples, rate = sf.read(str(target), dtype='float32', always_2d=False)
        if samples.ndim == 2:
            samples = samples.mean(axis=1)
        pcm = (np.clip(samples, -1, 1) * 32767).astype('<i2').tobytes()
        return {'id': request['id'], 'pcm': base64.b64encode(pcm).decode('ascii'), 'sampleRate': rate}


def main():
    first = json.loads(sys.stdin.readline())
    try:
        engine = initialize(first['configure'])
    except Exception as exc:
        # Keep the worker alive long enough to return a bounded error per chunk.
        engine = None
        failure = f'{type(exc).__name__}: {exc}'[:300]
    for line in sys.stdin:
        try:
            request = json.loads(line)
            reply(convert(engine, request) if engine else {'id': request['id'], 'error': failure})
        except Exception as exc:
            reply({'id': request.get('id', -1), 'error': f'{type(exc).__name__}: {exc}'[:300]})


if __name__ == '__main__':
    main()
