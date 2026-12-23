import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for width in (375, 1280):
        t = b.new_page(viewport={'width': width, 'height': 840})
        t.set_default_timeout(10000)
        t.on('pageerror', lambda e: print(e))
        t.goto(os.getenv('EMOTION_WEB_URL', 'http://127.0.0.1:8082'))

        def tap(label, role='button'):
            t.get_by_role(role, name=label, exact=True).click()
        tap('Try without saving')
        if width > 800:
            tap('Check in')
        tap('Sad')
        tap('Continue')
        tap('7')
        t.get_by_placeholder('What’s on your mind? (optional)').fill('Sample')
        tap('Save check-in')
        tap('Get reflection question')
        t.get_by_text('Would you prefer', exact=False).wait_for()
        tap('Open journal')
        t.get_by_text('Sample', exact=True).wait_for()
        tap('Remove entry')
        tap('Insights', 'tab')
        t.get_by_text('Check in to see', exact=False).wait_for()
        tap('Goals', 'tab')
        t.get_by_placeholder('New goal').fill('Test')
        tap('Add goal')
        tap('Test', 'checkbox')
        tap('Home', 'tab')
        t.get_by_text('1 of 1 complete').wait_for()
        assert t.evaluate('document.body.scrollWidth') <= width
        print(width, 'pass')
    b.close()
