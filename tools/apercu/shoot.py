# Temporary: plays combats in combat-3d.html?site and takes screenshots (preview for the author).
import asyncio, json, os
from playwright.async_api import async_playwright
SC = [("lien", 1655, 819, 60), ("lien-obs", 1920, 1080, 45), ("theatre", 1920, 1080, 40), ("ceinture", 1920, 1080, 40)]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        for name, w, h, secs in SC:
            res = json.load(open(f"tools/apercu/{name.split('-')[0]}.json"))
            pg = await b.new_page(viewport={"width": w, "height": h})
            logs = []
            pg.on("console", lambda m: logs.append(m.text))
            pg.on("pageerror", lambda e: logs.append("ERR " + str(e)))
            await pg.goto("http://localhost:8080/combat-3d.html?site")
            await pg.wait_for_timeout(6000)
            await pg.evaluate("r => window.postMessage({fc:'combat', res:r}, location.origin)", res)
            os.makedirs(f"shots/{name}", exist_ok=True)
            for i in range(int(secs / 1.5)):
                await pg.wait_for_timeout(1500)
                await pg.screenshot(path=f"shots/{name}/{i:02d}.jpg", type="jpeg", quality=70)
            open(f"shots/{name}/console.txt", "w").write("\n".join(logs))
            await pg.close()
        await b.close()
asyncio.run(main())
