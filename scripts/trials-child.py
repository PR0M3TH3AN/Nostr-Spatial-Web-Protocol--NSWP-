"""Linux: keep even detached browsers in the custody of one trial until reaped."""

import ctypes
import os
import signal
import subprocess
import sys
from pathlib import Path


def run():
    # PR_SET_CHILD_SUBREAPER: when the trial exits (even by signal), its orphans
    # become our children. No search by executable, port, process group or user.
    if ctypes.CDLL(None).prctl(36, 1, 0, 0, 0):
        raise RuntimeError("cannot supervise trial children")
    children = Path(f"/proc/self/task/{os.getpid()}/children")
    children.read_text()
    stopping = False

    def stop(*_):
        nonlocal stopping
        stopping = True

    for sig in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP):
        signal.signal(sig, stop)
    child = subprocess.Popen(sys.argv[1:], start_new_session=True)
    try:
        while not stopping:
            try:
                status = child.wait(timeout=0.1)
                return status if status >= 0 else 128 - status
            except subprocess.TimeoutExpired:
                pass
        child.terminate()
        try:
            child.wait(timeout=1)
        except subprocess.TimeoutExpired:
            child.kill()
            child.wait()
        return 125
    finally:
        # Single thread, no SIGCHLD handler. A child PID cannot be reused until
        # we reap it. Its children, in turn, move here when it exits.
        while pids := children.read_text().split():
            for pid in pids:
                os.kill(int(pid), signal.SIGKILL)
            for pid in pids:
                os.waitpid(int(pid), 0)


if __name__ == "__main__":
    sys.exit(run())
