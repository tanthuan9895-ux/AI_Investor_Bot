"""Shared test setup."""

import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

# Settings reads .env from the working directory at import time. Import it from
# an empty directory so tests never depend on, or load secrets from, the real one.
_cwd = os.getcwd()
with tempfile.TemporaryDirectory() as _empty:
    os.chdir(_empty)
    try:
        import app.config  # noqa: F401
    finally:
        os.chdir(_cwd)
