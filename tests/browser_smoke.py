"""Exercise the built starter at a project subpath in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright
from stereo_desk import check_desk

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "example-tool")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/")
                page.locator("#cards .card").first.wait_for()
                assert "Collection could not load" not in page.locator("#status").inner_text()
                links = page.locator('#canada [data-year]:visible')
                assert links.count() == 6
                assert '631165-51947' in links.nth(1).get_attribute('href')
                page.select_option('#paper-year','1982')
                assert '631166-51950' in links.nth(1).get_attribute('href')
                page.select_option('#paper-year','all')
                assert links.count() == 18
                plate = page.locator('#preview-plate')
                for width in (360, 1280):
                    page.set_viewport_size({'width': width, 'height': 800})
                    assert plate.bounding_box()['y'] < 500
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                page.locator('#preview-card').select_option('rapids')
                assert '2017659417' in page.locator('#preview-record').get_attribute('href')
                assert 'far bank' in page.locator('#stereo-landmark').inner_text()
                wipe = page.locator('#preview-wipe')
                wipe.press('Home')
                assert page.locator('#stereo-crop').get_attribute('width') == '0'
                wipe.press('End')
                assert page.locator('#stereo-crop').get_attribute('width') == '332'
                initial_count = page.locator("#count").inner_text()
                page.locator('#nineties').click()
                page.wait_for_function("document.querySelector('#from').value === '1890'")
                page.reload()
                page.locator("#cards .card").first.wait_for()
                assert page.locator('#count').inner_text() == '5,144 matching items of 24,859'
                assert page.locator('#timeline .period').count() == 10
                page.locator('#timeline-heading').click()
                for control in (page.locator('.record-title').first, page.locator('.preset').first):
                    outline = control.evaluate("e => [e.matches(':focus-visible'), getComputedStyle(e).outlineStyle]")
                    assert outline == [False, 'none'], outline
                last_preset = page.locator('.preset').last
                last_preset.focus()
                page.keyboard.press('Tab')
                focused = page.locator(':focus')
                assert '1890' in focused.get_attribute('aria-label')
                assert focused.evaluate("e => getComputedStyle(e).outlineWidth") == '3px'
                page.keyboard.press('Enter')
                assert page.locator('#count').inner_text().startswith('67 matching items')
                assert page.locator('#earliest').is_checked()
                assert page.locator('#timeline-heading').evaluate("e => e === document.activeElement")
                page.keyboard.press('Tab')
                assert page.locator('#back-period').evaluate("e => e === document.activeElement")
                page.keyboard.press('Enter')
                assert page.locator('#count').inner_text().startswith('5,144 matching items')
                assert not page.locator('#earliest').is_checked()
                page.set_viewport_size({'width': 360, 'height': 800})
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.locator('#timeline button').last.click()
                assert page.locator('#from').input_value() == '1899'
                assert page.locator('#count').inner_text().startswith('588 matching items')
                page.locator('#reset').click()
                page.set_viewport_size({'width': 1280, 'height': 1000})
                page.locator("#query").fill("railroad")
                assert page.locator("#cards .card").count() > 0
                page.locator(".record-title").first.click()
                assert page.locator("#detail").is_visible()
                assert "digitalcollections.nypl.org/items/" in page.locator("#detail-body .primary").get_attribute("href")
                with page.expect_download() as downloaded:
                    page.get_by_role("button", name="Save record JSON", exact=True).click()
                assert downloaded.value.suggested_filename.endswith(".json")
                page.locator("#close-detail").click()
                page.locator(".pin").nth(0).click()
                page.locator(".pin").nth(1).click()
                assert page.locator("#comparison .comparison-item").count() == 2
                page.locator("#query").fill('<img src=x onerror="alert(1)">')
                assert page.locator("#empty").is_visible()
                assert page.locator("#cards img").count() == 0
                page.locator("#empty-reset").click()
                assert page.locator("#count").inner_text() == initial_count
                with page.expect_download() as exported:
                    page.locator("#export").click()
                assert exported.value.suggested_filename.endswith(".csv")
                page.locator("#genre").select_option("Pamphlets")
                assert page.locator("#cards .card").count() > 0
                page.screenshot(path=str(screenshots / "desktop.png"), full_page=True)
                page.set_viewport_size({"width": 390, "height": 844})
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.screenshot(path=str(screenshots / "mobile.png"), full_page=True)
                page.locator('.decade-entry a').click()
                assert '5,144' in page.locator('.decade-guide').inner_text()
                assert page.locator('.decade-guide tbody tr').count() == 10
                assert page.locator('a[href^="https://digitalcollections.nypl.org/items/"]').count() == 3
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.get_by_role('link', name='1898', exact=True).click()
                page.wait_for_function("document.querySelector('#count').textContent.includes('3,504 matching items')")
                assert page.locator('#earliest').is_checked()
                assert not errors, errors
                check_desk(browser, f"http://127.0.0.1:{server.server_port}/example-tool/")
                browser.close()
            print("Browser checks passed: search, source details, comparison, export, no-results recovery and mobile layout")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
