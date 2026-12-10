r"""Read a ZIP archive over HTTP without downloading all of it (uses HTTP Range requests).

zipfile only needs a seekable file, so this lets us read the archive's file list
and extract only the members we need. zipfile checks each member's CRC-32 on
extraction, so extracted files are byte-identical to the originals.
"""
from __future__ import annotations

import io
import time
import urllib.error
import urllib.request

USER_AGENT = 'MoveGuard-AI-dataset-prep/1.0 (research; python urllib)'


class HttpRangeFile(io.RawIOBase):
    def __init__(self, url: str, block_size: int = 1 << 20):
        self.url = url  # stable Mendeley URL; it redirects to a signed storage URL
        self._resolved: str | None = None
        self.block_size = block_size
        self.pos = 0
        self.size = self._probe_size()
        self._cache_start = -1
        self._cache = b''
        self.bytes_downloaded = 0

    def _request(self, start: int, end: int) -> bytes:
        for attempt in range(5):
            url = self._resolved or self.url
            req = urllib.request.Request(url, headers={'Range': f'bytes={start}-{end}', 'User-Agent': USER_AGENT})
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    if r.status != 206:
                        raise IOError(f'server ignored the Range request (HTTP {r.status})')
                    self._resolved = r.geturl()
                    data = r.read()
                    self.bytes_downloaded += len(data)
                    return data
            except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
                self._resolved = None  # signed URL may have expired: resolve again
                if attempt == 4:
                    raise
                time.sleep(2 ** attempt)
        raise IOError('unreachable')

    def _probe_size(self) -> int:
        req = urllib.request.Request(self.url, headers={'Range': 'bytes=0-0', 'User-Agent': USER_AGENT})
        with urllib.request.urlopen(req, timeout=60) as r:
            cr = r.headers.get('Content-Range', '')
            self._resolved = r.geturl()
        return int(cr.rsplit('/', 1)[1])

    def seekable(self) -> bool:
        return True

    def readable(self) -> bool:
        return True

    def tell(self) -> int:
        return self.pos

    def seek(self, offset: int, whence: int = io.SEEK_SET) -> int:
        if whence == io.SEEK_SET:
            self.pos = offset
        elif whence == io.SEEK_CUR:
            self.pos += offset
        else:
            self.pos = self.size + offset
        return self.pos

    def read(self, n: int = -1) -> bytes:
        if n is None or n < 0:
            n = self.size - self.pos
        n = min(n, self.size - self.pos)
        if n <= 0:
            return b''
        start = self.pos
        if self._cache_start <= start and start + n <= self._cache_start + len(self._cache):
            off = start - self._cache_start
            data = self._cache[off : off + n]
        elif n >= self.block_size:
            data = self._request(start, start + n - 1)
        else:
            end = min(self.size, start + self.block_size) - 1
            self._cache = self._request(start, end)
            self._cache_start = start
            data = self._cache[:n]
        self.pos += len(data)
        return data

    def readinto(self, b) -> int:
        data = self.read(len(b))
        b[: len(data)] = data
        return len(data)
