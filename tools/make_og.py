import asyncio, os
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width':1200,'height':630})
        await pg.goto('file://' + os.path.join(HERE, 'og_template.html'))
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=os.path.join(HERE, '..', 'assets', 'og.png'))
        await b.close()
asyncio.run(main())
