"""Captures d'ecran de la plateforme AML pour la soutenance (serveur de demo pre-rempli :
demo_video/reset_demo.sh). Usage : python3 make_screens.py [http://localhost:5002]"""
import os, sys
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5002"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "screens")
CSV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "demo_video", "export_core_banking.csv")
with sync_playwright() as pw:
    b = pw.chromium.launch(channel="chrome", headless=True)
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2, color_scheme="light", locale="fr-FR")
    ctx.add_init_script("localStorage.setItem('aml.theme','light'); localStorage.removeItem('aml.run');")
    p = ctx.new_page()
    p.goto(BASE + "/#/scoring"); p.wait_for_selector("#file", state="attached")
    p.set_input_files("#file", CSV); p.wait_for_selector("#next")
    p.wait_for_timeout(900)
    p.screenshot(path=f"{OUT}/scoring_mapping.png")
    p.click("#next"); p.wait_for_selector("#run"); p.click("#run")
    p.wait_for_selector("text=Analyse terminée", timeout=120000)
    p.goto(BASE + "/#/overview"); p.wait_for_selector("#queue tr[data-aid]"); p.wait_for_timeout(1500)
    p.screenshot(path=f"{OUT}/overview.png")
    p.goto(BASE + "/#/alerts"); p.wait_for_selector("#tbl tr[data-aid]"); p.wait_for_timeout(500)
    p.click("#tbl tr[data-aid]"); p.wait_for_selector("#dBody .scen-card"); p.wait_for_timeout(900)
    p.screenshot(path=f"{OUT}/alert_dossier.png")
    p.goto(BASE + "/#/monitoring"); p.wait_for_selector("#mRate"); p.wait_for_timeout(1800)
    p.screenshot(path=f"{OUT}/monitoring.png")
    p.mouse.wheel(0, 1500); p.wait_for_timeout(900)
    p.screenshot(path=f"{OUT}/monitoring_bas.png")
    p.goto(BASE + "/#/integration"); p.wait_for_selector(".flow"); p.wait_for_timeout(600)
    p.click("#iTabs [data-tab=exports]"); p.wait_for_selector("[data-x=package]"); p.wait_for_timeout(600)
    p.screenshot(path=f"{OUT}/integration_exports.png")
    b.close()
print("ok")
