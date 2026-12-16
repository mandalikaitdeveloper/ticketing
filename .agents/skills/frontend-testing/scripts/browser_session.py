"""Reusable Playwright session + navigation helper for Ticketing (apps/web).

Not a test runner — a browser-evidence helper. Vitest remains the test suite;
this exists so UI work can produce the browser and visual evidence that
`docs/testing/browser-ui.md` describes.

Run it only after the user said yes to the browser gate
(`frontend-testing` SKILL.md → "Browser and E2E gate (FQ06)").

Ticketing has no login form. A session starts through the SSO of ERP-FLAMBOYAN, so this
step NEEDS A LIVE ERP. The helper never types credentials and ships none. It reuses a
Playwright storage state that a person saved after signing in by hand.

Prerequisites (same section):
  - Postgres + Redis running, `apps/api/.env` has the ERP_OIDC_* values, a reachable ERP-FLAMBOYAN
  - the web app and the API run (`bun run dev`)
  - `python3 -m playwright install chromium`

Save a session once (opens a visible browser; sign in through the ERP page, then press Enter):

    python3 .agents/skills/frontend-testing/scripts/browser_session.py --save-state

The state file holds the refresh cookie. Keep it outside the repo (default
`/tmp/ticketing-browser-evidence/storage-state.json`), never commit it, and delete it when you are
done. A Ticketing session ends after 12 h; save a new state then.

Environment (all optional):

    export E2E_BASE_URL='http://localhost:4001'      # default
    export E2E_STORAGE_STATE='/tmp/ticketing-browser-evidence/storage-state.json'   # default

Usage: keep your automation script in a scratch folder (for example /tmp/ticketing-browser/).
Run it with PYTHONPATH=.agents/skills/frontend-testing/scripts. `python3 -I` ignores
PYTHONPATH and does not put the script folder on sys.path. Under -I, the caller adds
this folder to sys.path itself before the import:

    import sys
    sys.path.insert(0, "/abs/path/to/.agents/skills/frontend-testing/scripts")
    from browser_session import login, shot
    with login() as (browser, page):
        page.goto("http://localhost:4001/activity-log", wait_until="domcontentloaded")
        page.wait_for_selector("main")   # an element that the page shows when ready
        shot(page, "activity-log-list")

Do not wait for "networkidle". On the Vite dev server it did not settle (flow trial,
2026-10-20). Wait for an element of the page instead.

The first page load on a new Vite dev server compiles the app and is slow. The
timeouts here are high for that reason (E2E_TIMEOUT_MS, default 120000).
"""

from __future__ import annotations

import os
import pathlib
import sys
from contextlib import contextmanager

from playwright.sync_api import sync_playwright

BASE_URL = os.environ.get("E2E_BASE_URL", "http://localhost:4001")
SHOT_DIR = pathlib.Path(os.environ.get("E2E_SHOT_DIR", "/tmp/ticketing-browser-evidence"))
STATE_PATH = pathlib.Path(os.environ.get("E2E_STORAGE_STATE", str(SHOT_DIR / "storage-state.json")))
TIMEOUT_MS = int(os.environ.get("E2E_TIMEOUT_MS", "120000"))


def _require_state() -> pathlib.Path:
    if not STATE_PATH.is_file():
        sys.exit(
            f"No saved session at {STATE_PATH}.\n"
            "Ticketing signs in through ERP-FLAMBOYAN, so this step needs a live ERP and a person.\n"
            "Run once: python3 .agents/skills/frontend-testing/scripts/browser_session.py --save-state\n"
            "This helper intentionally ships no credentials."
        )
    return STATE_PATH


def shot(page, name: str) -> pathlib.Path:
    """Full-page screenshot into SHOT_DIR. Returns the path for the report."""
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    path = SHOT_DIR / f"{name}.png"
    page.screenshot(path=str(path), full_page=True)
    return path


def save_state() -> pathlib.Path:
    """Open a visible browser, let the person sign in through the ERP, and save the cookies."""
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        context = browser.new_context()
        page = context.new_page()
        # The shell starts the SSO login by itself when no session exists.
        page.goto(BASE_URL, wait_until="domcontentloaded")
        input("Sign in through the ERP page, wait for the Ticketing dashboard, then press Enter here... ")
        context.storage_state(path=str(STATE_PATH))
        browser.close()
    STATE_PATH.chmod(0o600)
    return STATE_PATH


@contextmanager
def login(headless: bool = True, capture_console: bool = True):
    """Launch chromium with the saved session and yield (browser, page) past the auth guard.

    The refresh cookie is SameSite=Strict and issued by the API on :4000; the
    Vite dev proxy makes /api same-origin on :4001, so ALWAYS drive the app
    through :4001. Hitting :4000 directly drops the session.
    """
    state = _require_state()

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=headless)
        context = browser.new_context(storage_state=str(state))
        page = context.new_page()
        page.set_default_timeout(TIMEOUT_MS)
        page.set_default_navigation_timeout(TIMEOUT_MS)

        if capture_console:
            page.on("console", lambda m: print(f"[console:{m.type}] {m.text}"))
            page.on("pageerror", lambda e: print(f"[pageerror] {e}"))

        # "networkidle" did not settle on the Vite dev server (flow trial,
        # 2026-10-20). Wait for the shell instead. `bootstrapSession` refreshes
        # from the cookie; an ended session sends the browser to the ERP login.
        page.goto(BASE_URL, wait_until="domcontentloaded")
        page.wait_for_selector("main")
        if "/auth/sso-error" in page.url or "/api/auth/sso" in page.url:
            browser.close()
            sys.exit("The saved session ended. Run again with --save-state.")

        try:
            yield browser, page
        finally:
            browser.close()


if __name__ == "__main__":
    if "--save-state" in sys.argv:
        print("saved:", save_state())
    else:
        with login() as (_browser, page):
            print("session ok, landed on:", page.url)
            print("evidence:", shot(page, "dashboard"))
