"""Exercise the native options toggle when testing the additional tools.

The separate R36 visual regression keeps the initial options panel closed.
Existing tool-workflow assertions run after this explicit user interaction.
"""
def open_analysis_tools(page):
    button = page.locator('#ygoToolsToggle')
    if button.count() and button.get_attribute('aria-expanded') != 'true':
        button.click()
