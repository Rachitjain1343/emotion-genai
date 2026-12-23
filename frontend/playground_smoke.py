"""Run with the standalone playground on its default local port."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    for width in (375, 1280):
        page = browser.new_page(viewport={"width": width, "height": 900})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_default_timeout(15000)
        page.goto("http://127.0.0.1:8010")
        page.get_by_text("Local excerpt", exact=True).wait_for()
        assert page.locator(".chip").count() > 0
        page.locator("#pin").click()
        page.locator("#temperature").fill("0")
        page.locator("#rag").uncheck()
        page.locator("#run").click()
        page.locator(".answer").get_by_text("No context selected.").wait_for()
        page.get_by_text("Run comparison", exact=True).wait_for()
        page.locator("#trace").click()
        page.locator("#traceout").get_by_text("06:00", exact=False).wait_for()
        assert page.evaluate("document.body.scrollWidth") <= width
        page.locator("#overlap").fill("25")
        page.locator("#run").click()
        page.locator("#err").get_by_text("Overlap must", exact=False).wait_for()
        page.locator("#reset").click()
        page.locator(".answer").get_by_text("Monday", exact=False).wait_for()
        assert not errors, errors
        print("Playground passed", width)
    browser.close()
