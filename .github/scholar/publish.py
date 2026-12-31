"""Recheck the dated figures from the read-only job before publishing."""
from datetime import datetime
import os

from update import IST, OUTPUT, decode_snapshot, require, save

def prepare(value, path=OUTPUT):
    checked, rows = decode_snapshot(value)
    require(checked == datetime.now(IST).date(), "Only today's verified data can be published")
    require(path.is_file() and not path.is_symlink(), "Expected the existing counts file")
    save(rows, checked, path)

if __name__ == "__main__":
    prepare(os.environ["VERIFIED_COUNTS"])
