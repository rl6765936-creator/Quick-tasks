"""
התראות מהשרת עצמו, כשאין לשונית פתוחה שיכולה לצלצל (הדפדפן סגור, או שעוד לא לחצו בעמוד).
הצליל נוצר כאן באותם תווים כמו בדפדפן, וההודעה היא הודעת Windows רגילה. בלי חבילות נוספות.
"""

from __future__ import annotations

import base64
import io
import math
import os
import struct
import subprocess
import sys
import threading
import time
import wave
from datetime import datetime, timedelta
from typing import Callable

SUPPORTED = sys.platform == "win32"
CHECK_SECONDS = 10
TAB_ALIVE_SECONDS = 75  # דפדפן מאט לשונית מוסתרת עד בדיקה אחת בדקה
WINDOW = timedelta(minutes=15)  # לא מצלצלים על מה שעבר לפני יותר מרבע שעה
RATE = 22050


# ---------------------------------------------------------------- מי כבר צלצל
class Presence:
    """אילו לשוניות פתוחות ויכולות לצלצל, ועל מה כבר צלצלו - כדי שלא יישמע צליל כפול."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._tabs: dict[str, float] = {}
        self._rung: dict[str, float] = {}

    def beat(self, tab: str, ready: bool, rung: list[str]) -> list[str]:
        now = time.monotonic()
        with self._lock:
            if ready:
                self._tabs[tab] = now
            else:
                self._tabs.pop(tab, None)
            self._tabs = {k: t for k, t in self._tabs.items() if now - t <= TAB_ALIVE_SECONDS}
            self._rung.update((k, now) for k in rung)
            self._rung = {k: t for k, t in self._rung.items() if now - t < 2 * 86_400}
            return list(self._rung)

    def claim(self, keys: list[str]) -> list[str]:
        """המפתחות שהשרת צריך לצלצל עליהם עכשיו. ריק אם יש לשונית שתצלצל בעצמה."""
        now = time.monotonic()
        with self._lock:
            if any(now - t <= TAB_ALIVE_SECONDS for t in self._tabs.values()):
                return []
            new = [k for k in keys if k not in self._rung]
            self._rung.update((k, now) for k in new)
            return new


def due_key(task: dict, remind_before: int, now: datetime) -> str | None:
    """אותם מפתחות ואותו חלון זמן כמו dueAlertKey בממשק."""
    if task["done"]:
        return None
    if task.get("snoozed_until") and timedelta(0) <= now - datetime.fromisoformat(task["snoozed_until"]) < WINDOW:
        return f"{task['id']}~{task['snoozed_until']}"
    if not task["time"] or task["date"] != now.date().isoformat():
        return None
    ring_at = datetime.fromisoformat(f"{task['date']}T{task['time']}") - timedelta(minutes=remind_before)
    return f"{task['id']}@{task['date']}T{task['time']}" if timedelta(0) <= now - ring_at < WINDOW else None


# ---------------------------------------------------------------- צליל
def _notes(name: str) -> list[tuple[float, float, float, float]]:
    """(תדר, התחלה, משך, עוצמה יחסית) - זהה ל-sound.ts."""
    if name == "chime":
        return [(f, o + i * 0.14, 0.7, 1.0) for o in (0, 0.9) for i, f in enumerate((659.25, 783.99, 1046.5))]
    if name == "bell":
        return [n for o in (0, 0.8, 1.6) for n in ((880, o, 1.2, 1.0), (1760, o, 0.6, 0.35))]
    return [(600 + o * 400, o, 0.15, 1.0) for o in (0, 0.25, 0.5)]


def make_wav(name: str, volume: float) -> bytes:
    notes = _notes(name)
    samples = [0.0] * int(RATE * (max(s + d for _, s, d, _ in notes) + 0.1))
    for freq, start, dur, rel in notes:
        first = int(start * RATE)
        for i in range(int(dur * RATE)):
            t = i / RATE
            env = min(1.0, t / 0.02) * math.exp(-5 * t / dur)
            samples[first + i] += math.sin(2 * math.pi * freq * t) * env * rel * volume * 0.35
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1.0, min(1.0, s)) * 32767)) for s in samples))
    return out.getvalue()


def play(name: str, volume: float) -> None:
    if name == "none" or not SUPPORTED:
        return
    import winsound

    winsound.PlaySound(make_wav(name, volume), winsound.SND_MEMORY)


# ---------------------------------------------------------------- הודעת Windows
# הטקסט עובר במשתני סביבה ונכנס כטקסט ל-XML, כך ששום תו בכותרת של משימה לא יכול להפוך לפקודה.
TOAST_PS = r"""
$ErrorActionPreference = 'Stop'
[void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
[void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
$x = New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml('<toast activationType="protocol"><visual><binding template="ToastGeneric"><text/><text/></binding></visual><audio silent="true"/></toast>')
$x.DocumentElement.SetAttribute('launch', $env:QT_URL)
$t = $x.GetElementsByTagName('text')
$t.Item(0).InnerText = $env:QT_TITLE
$t.Item(1).InnerText = $env:QT_BODY
$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show((New-Object Windows.UI.Notifications.ToastNotification $x))
"""


def toast(title: str, body: str, url: str) -> None:
    if not SUPPORTED:
        return
    subprocess.run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-EncodedCommand", base64.b64encode(TOAST_PS.encode("utf-16-le")).decode()],
        env={**os.environ, "QT_TITLE": title, "QT_BODY": body, "QT_URL": url},
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        capture_output=True,
        timeout=30,
        check=True,
    )


def ring(titles: list[tuple[str, str]], settings: dict, url: str) -> None:
    """הודעה אחת לכל משימה וצליל אחד לכולן. כשל בהודעה לא מונע את הצליל."""
    error: Exception | None = None
    if settings["notifications"]:
        for title, body in titles:
            try:
                toast(title, body, url)
            except Exception as exc:  # noqa: BLE001
                error = exc
    play(settings["sound"], settings["volume"])
    if error:
        raise error


# ---------------------------------------------------------------- לולאת הרקע
def tick(load: Callable[[], dict], quiet: Callable[[datetime, dict], bool], presence: Presence, url: str, now: datetime) -> list[str]:
    data = load()
    settings = data["settings"]
    if not settings["background_alerts"] or quiet(now, settings):
        return []
    due = {k: t for t in data["tasks"] if (k := due_key(t, settings["remind_before"], now))}
    keys = presence.claim(list(due))
    if keys:
        ring([(f"הגיע הזמן: {due[k]['title']}" if not settings["remind_before"] or "~" in k else f"תזכורת: {due[k]['title']}", due[k]["time"] or "Quick Tasks") for k in keys], settings, url)
    return keys


def start(load: Callable[[], dict], quiet: Callable[[datetime, dict], bool], presence: Presence, url: str) -> None:
    def loop() -> None:
        while True:
            time.sleep(CHECK_SECONDS)
            try:
                tick(load, quiet, presence, url, datetime.now())
            except Exception as exc:  # noqa: BLE001 - תקלה בהתראה אחת לא עוצרת את הבאות
                print(f"Background alert failed: {type(exc).__name__}: {exc}")

    threading.Thread(target=loop, daemon=True, name="alerts").start()
