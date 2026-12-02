"""Browser checks shared by the project workflow and the deployed smoke test."""
from urllib.parse import urlsplit


def check_desk(browser, root):
    page = browser.new_page(viewport={'width': 1200, 'height': 850})
    requests = []
    errors = []
    page.on('request', lambda request: requests.append(request.url))
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(root + 'stereo-desk/')
    page.locator('#viewer[aria-busy="false"]').wait_for()
    assert page.locator('#plate-id').inner_text() == '1s08061'
    image = page.locator('#plate')
    image_data = lambda: image.evaluate('canvas => canvas.toDataURL()')
    overlay = image_data()
    page.get_by_text('Left', exact=True).last.click()
    left = image_data()
    page.get_by_text('Right', exact=True).last.click()
    right = image_data()
    assert len({overlay, left, right}) == 3
    image.focus()
    page.keyboard.press('ArrowRight')
    page.keyboard.press('ArrowUp')
    assert page.locator('#x-out').inner_text() == '+1 px'
    assert page.locator('#y-out').inner_text() == '-1 px'
    assert page.locator('#view-label').text_content() == 'Overlay'
    assert image_data() != overlay
    page.locator('#reset').click()
    box = image.bounding_box()
    x, y = box['x'] + 15, box['y'] + 40
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 120, y + 10)
    page.mouse.up()
    assert page.locator('#horizontal').input_value() == '20'
    assert int(page.locator('#vertical').input_value()) > 0
    page.locator('#horizontal').focus()
    page.keyboard.press('Home')
    assert page.locator('#x-out').inner_text() == '-20 px'
    page.locator('#reset').click()
    assert image_data() == overlay
    hold = page.locator('#hold')
    hold.focus()
    for key in ['Space', 'Enter']:
        page.keyboard.down(key)
        assert image_data() == right
        page.keyboard.up(key)
        assert image_data() == left
    page.locator('#choose-card').select_option('rapids')
    page.locator('#viewer[aria-busy="false"]').wait_for()
    assert page.locator('#plate-id').inner_text() == '1s08056'
    assert image_data() not in {left, right, overlay}
    assert 'far bank' in page.locator('#landmark').inner_text()
    assert page.locator('#x-out').inner_text() == '0 px'
    assert all(urlsplit(url).netloc == urlsplit(root).netloc for url in requests), requests
    assert not errors, errors
    page.close()

    mobile = browser.new_context(viewport={'width': 320, 'height': 700}, is_mobile=True, has_touch=True)
    page = mobile.new_page()
    page.goto(root + 'stereo-desk/')
    page.locator('#viewer[aria-busy="false"]').wait_for()
    cdp = mobile.new_cdp_session(page)
    hold = page.locator('#hold')
    hold.scroll_into_view_if_needed()
    assert page.locator('#plate').bounding_box()['y'] < 700
    assert page.locator('#plate').bounding_box()['y'] + page.locator('#plate').bounding_box()['height'] > 0
    box = hold.bounding_box()
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': box['x'] + 8, 'y': box['y'] + 8}]})
    assert page.locator('#view-label').text_content() == 'Right'
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    assert page.locator('#view-label').text_content() == 'Left'
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    mobile.close()

    static = browser.new_context(java_script_enabled=False)
    page = static.new_page()
    page.goto(root + 'stereo-desk/')
    assert not page.locator('#viewer').is_visible()
    assert page.locator('#sources figure').count() == 2
    assert page.get_by_role('link', name='Library of Congress record').count() == 2
    assert page.get_by_text('No known restrictions on publication.', exact=True).is_visible()
    static.close()
