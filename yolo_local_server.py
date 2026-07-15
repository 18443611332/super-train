#!/usr/bin/env python3
from __future__ import annotations

import base64
import json
import os
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

HOST = '127.0.0.1'
PORT = 8765


def json_bytes(payload: dict[str, Any]) -> bytes:
    return json.dumps(payload, ensure_ascii=False).encode('utf-8')


def decode_data_url(data_url: str) -> tuple[bytes, str]:
    if not data_url.startswith('data:') or ',' not in data_url:
        raise ValueError('imageData 必须是 data URL，例如 data:image/png;base64,...')
    header, encoded = data_url.split(',', 1)
    mime = 'image/png'
    if ';' in header:
        mime = header[5:].split(';', 1)[0] or mime
    ext_map = {
        'image/jpeg': '.jpg',
        'image/jpg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp',
        'image/bmp': '.bmp',
    }
    suffix = ext_map.get(mime.lower(), '.png')
    try:
        raw = base64.b64decode(encoded)
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f'无法解码 base64 图像: {exc}') from exc
    return raw, suffix


def run_yolo(model_name: str, image_path: str, conf: float, labels: list[str]) -> list[dict[str, Any]]:
    try:
        from ultralytics import YOLO
    except Exception as exc:  # noqa: BLE001
        raise RuntimeError('未检测到 ultralytics，请先执行 pip install ultralytics') from exc

    model = YOLO(model_name)
    results = model(image_path, conf=conf, verbose=False)
    label_set = {v.strip() for v in labels if v and v.strip()}
    anns: list[dict[str, Any]] = []
    for result in results:
        names = result.names
        for box in result.boxes:
            x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
            cls_id = int(box.cls[0].item())
            score = float(box.conf[0].item())
            label = names.get(cls_id, str(cls_id)) if isinstance(names, dict) else str(cls_id)
            if label_set and label not in label_set:
                continue
            anns.append(
                {
                    'type': 'box',
                    'label': label,
                    'x': round(x1, 2),
                    'y': round(y1, 2),
                    'w': round(x2 - x1, 2),
                    'h': round(y2 - y1, 2),
                    'confidence': round(score, 4),
                    'source': 'ai-import',
                    'reviewed': False,
                }
            )
    return anns


class Handler(BaseHTTPRequestHandler):
    server_version = 'LocalYoloServer/1.0'

    def _cors(self) -> None:
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_POST(self) -> None:  # noqa: N802
        if self.path != '/predict':
            self.respond(404, {'error': 'Only /predict is supported.'})
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            body = self.rfile.read(length)
            payload = json.loads(body.decode('utf-8') or '{}')
            image_data = str(payload.get('imageData') or '')
            model_name = str(payload.get('model') or 'yolov8n.pt')
            conf = float(payload.get('conf') or 0.35)
            labels = payload.get('labels') or []
            if isinstance(labels, str):
                labels = [v.strip() for v in labels.split(',') if v.strip()]
            raw_bytes, suffix = decode_data_url(image_data)
            fd, temp_path = tempfile.mkstemp(prefix='local-yolo-', suffix=suffix)
            os.close(fd)
            try:
                Path(temp_path).write_bytes(raw_bytes)
                anns = run_yolo(model_name, temp_path, conf, list(labels))
            finally:
                try:
                    os.remove(temp_path)
                except OSError:
                    pass
            self.respond(
                200,
                {
                    'annotations': anns,
                    'meta': {
                        'model': model_name,
                        'conf': conf,
                        'count': len(anns),
                        'engine': 'ultralytics-yolo',
                    },
                },
            )
        except Exception as exc:  # noqa: BLE001
            self.respond(500, {'error': str(exc)})

    def log_message(self, format: str, *args: Any) -> None:
        print('[LocalYoloServer]', format % args)

    def respond(self, code: int, payload: dict[str, Any]) -> None:
        data = json_bytes(payload)
        self.send_response(code)
        self._cors()
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


if __name__ == '__main__':
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f'Local YOLO server running at http://{HOST}:{PORT}/predict')
    print('Press Ctrl+C to stop.')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nServer stopped.')
