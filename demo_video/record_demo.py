"""
Enregistre la video de demonstration de la plateforme AML.

Principe : Playwright pilote l'application (curseur visible, sous-titres incrustes, voix-off
macOS `say`), enregistre l'ecran en video, puis ffmpeg assemble image + son.

Usage (serveur de demo deja lance sur AML_DEMO_URL, base pre-remplie par seed_demo.py) :
    python3 record_demo.py [http://localhost:5002] [dossier_sortie]
"""
import os
import subprocess
import sys
import time
import wave

import numpy as np
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5002"
OUT = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else ".")
HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(OUT, "_work")
os.makedirs(WORK, exist_ok=True)
CSV = os.path.join(HERE, "export_core_banking.csv")
VOICE = os.environ.get("DEMO_VOICE", "Thomas")
RATE = os.environ.get("DEMO_RATE", "170")
W, H = 1440, 900

try:
    import imageio_ffmpeg
    FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
except ImportError:
    FFMPEG = "ffmpeg"

INIT_JS = r"""
localStorage.setItem('aml.theme','light'); localStorage.removeItem('aml.run');
document.addEventListener('DOMContentLoaded', () => {
  const st = document.createElement('style');
  st.textContent = `
  #__cur{position:fixed;left:-50px;top:-50px;width:26px;height:26px;z-index:100000;pointer-events:none;transition:transform .05s;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
  .__rip{position:fixed;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;border:3px solid #0E933F;z-index:99999;pointer-events:none;animation:__r .55s ease-out forwards}
  @keyframes __r{to{transform:scale(3.2);opacity:0}}
  #__cap{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);max-width:1120px;min-width:380px;padding:14px 28px;background:rgba(4,28,64,.94);color:#fff;font:600 23px/1.35 Inter,system-ui,sans-serif;border-radius:14px;border-left:6px solid #12B04E;z-index:99998;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.35);transition:opacity .25s;opacity:0}
  #__intro{position:fixed;inset:0;z-index:99997;background:linear-gradient(135deg,#041C40,#0A2A5C 60%,#0E933F);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Inter,system-ui,sans-serif;text-align:center;padding:40px;transition:opacity .5s}
  #__intro .lg{width:84px;height:84px;border-radius:22px;background:#0E933F;display:grid;place-items:center;font-size:44px;font-weight:800;margin-bottom:26px;box-shadow:0 10px 30px rgba(14,147,63,.5)}
  #__intro h1{font-size:54px;margin:0 0 12px;letter-spacing:-.02em} #__intro h2{font-size:26px;font-weight:500;margin:0 0 30px;color:#C9D5EA}
  #__intro ul{list-style:none;padding:0;margin:0;font-size:24px;line-height:1.9;text-align:left} #__intro li::before{content:"✓ ";color:#4CD98A;font-weight:800}
  #__intro .who{margin-top:34px;font-size:20px;color:#9DB0D0}`;
  document.head.appendChild(st);
  const c = document.createElement('div'); c.id='__cur';
  c.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7 19 3-8 8-3z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.body.appendChild(c);
  const cap = document.createElement('div'); cap.id='__cap'; document.body.appendChild(cap);
  document.addEventListener('mousemove', e => { c.style.transform = `translate(${e.clientX-3}px,${e.clientY-2}px)`; c.style.left='0'; c.style.top='0'; }, true);
  document.addEventListener('mousedown', e => { const r=document.createElement('div'); r.className='__rip'; r.style.left=e.clientX+'px'; r.style.top=e.clientY+'px'; document.body.appendChild(r); setTimeout(()=>r.remove(),600); }, true);
  window.__cap = (t) => { cap.style.opacity = t ? 1 : 0; if (t) cap.textContent = t; };
});
"""

# ---------------------------------------------------------------------------
segments = []  # (chemin wav, debut en secondes depuis le debut de la video)
T0 = [0.0]


def tts(text, idx):
    path = os.path.join(WORK, f"seg_{idx:03d}.wav")
    subprocess.run(["say", "-v", VOICE, "-r", RATE, "-o", path, "--file-format=WAVE", "--data-format=LEI16@22050", text], check=True)
    with wave.open(path) as w:
        return path, w.getnframes() / w.getframerate()


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        ctx = browser.new_context(viewport={"width": W, "height": H}, record_video_dir=os.path.join(WORK, "vid"),
                                  record_video_size={"width": W, "height": H}, color_scheme="light", locale="fr-FR", accept_downloads=True)
        ctx.add_init_script(INIT_JS)
        T0[0] = time.time()
        page = ctx.new_page()
        n = [0]

        def wait(ms):
            page.wait_for_timeout(ms)

        def beat(text, action=None, gap=350, caption=True):
            n[0] += 1
            path, dur = tts(text, n[0])
            t0 = time.time()
            segments.append((path, t0 - T0[0] + 0.25))
            page.evaluate("t => window.__cap && window.__cap(t)", text if caption else "")
            if action:
                action()
            rest = dur - (time.time() - t0)
            if rest > 0:
                wait(int(rest * 1000))
            wait(gap)

        def move_to(sel, steps=28, nth=0):
            loc = page.locator(sel).nth(nth)
            loc.scroll_into_view_if_needed()
            b = loc.bounding_box()
            x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
            page.mouse.move(x, y, steps=steps)
            return x, y

        def click(sel, nth=0, pause=250):
            x, y = move_to(sel, nth=nth)
            wait(pause)
            page.mouse.click(x, y)
            wait(350)

        def scroll(dy, steps=12, pause=40):
            for _ in range(steps):
                page.mouse.wheel(0, dy / steps)
                wait(pause)

        def set_range(sel, target, steps=18):
            page.evaluate("""([sel, target, steps]) => { const el=document.querySelector(sel); const a=+el.value; let i=0;
              return new Promise(res => { const t=setInterval(()=>{ i++; el.value = a + (target-a)*i/steps; el.dispatchEvent(new Event('input',{bubbles:true})); if(i>=steps){clearInterval(t);el.dispatchEvent(new Event('change',{bubbles:true}));res();} }, 40); }); }""", [sel, target, steps])

        # ---------------------------------------------------------------- intro
        page.goto(BASE + "/#/overview")
        page.wait_for_selector("#view .kpis", timeout=15000)
        page.evaluate("""() => { const d=document.createElement('div'); d.id='__intro';
          d.innerHTML='<div class="lg">A</div><h1>AML Platform</h1><h2>Détection du blanchiment de capitaux par apprentissage automatique</h2><div class="who">OUYHIA Ayoub · EMSI · stage chez Adria Business &amp; Technology</div>'; document.body.appendChild(d); }""")
        beat("Bonjour. Je vous présente la plateforme AML, développée pendant mon stage chez Adria Business et Technology. Elle détecte le blanchiment de capitaux avec trois modèles de machine learning, et elle est conçue pour s'intégrer au système d'une banque.",
             gap=600, caption=False)
        page.evaluate("() => { const d=document.getElementById('__intro'); d.style.opacity=0; setTimeout(()=>d.remove(),600); }")
        wait(700)

        # ---------------------------------------------------------------- vue d'ensemble
        beat("Voici la vue d'ensemble du dernier scoring : le nombre de transactions analysées, les alertes générées, les comptes à risque élevé, et la répartition par scénario de blanchiment.",
             lambda: (move_to(".kpis .kpi", nth=2), wait(700), move_to(".kpis .kpi", nth=3), wait(700), move_to("#cScen")))
        beat("En bas, la file de travail liste les alertes les plus urgentes, et l'avancement du traitement par les analystes.",
             lambda: (scroll(520), wait(500), move_to("#queue tr", nth=1)))
        scroll(-900, steps=8)

        # ---------------------------------------------------------------- import
        beat("Passons à un nouveau scoring. J'importe un export de la banque, au format français : séparateur point-virgule, dates jour mois année, virgule décimale. Il n'y a aucune limite de taille de fichier.",
             lambda: (click("a[data-nav=scoring]"), wait(900), move_to("#drop"), wait(600)))
        page.set_input_files("#file", CSV)
        page.wait_for_selector("#next", timeout=30000)
        wait(600)

        # ---------------------------------------------------------------- mapping
        beat("La plateforme reconnaît automatiquement les colonnes, avec un niveau de confiance. L'analyste peut corriger un choix, puis enregistrer ce mapping comme profil réutilisable pour les prochains fichiers de la même source.",
             lambda: (move_to("select[data-map=sender]"), wait(900), move_to("select[data-map=amount]"), wait(900), move_to("select[data-map=payment_type]")))
        beat("À droite, un contrôle qualité en direct : score de qualité, lignes exploitables, période couverte, nombre de comptes et répartition des types d'opération.",
             lambda: (move_to("#qPanel .ring"), wait(1200), move_to("#qPanel", steps=20), scroll(300, steps=8)))
        beat("Les modes de paiement en espèces sont identifiés pour activer les règles liées au cash.",
             lambda: (scroll(-300, steps=6), scroll(700, steps=14), move_to("#ptBox label", nth=0)))

        def save_profile():
            click("#saveProf")
            wait(500)
            page.locator("#pname").click()
            page.keyboard.type("Core banking - export mensuel", delay=45)
            wait(400)
            click("#pok")
        beat("J'enregistre ce mapping comme profil, réutilisable aussi via l'API.", save_profile)
        click("#next")
        wait(900)

        # ---------------------------------------------------------------- paramètres
        def tweak():
            move_to("[data-thr=reseau]")
            set_range("[data-thr=reseau]", 0.97)
            wait(700)
            click("[data-reset=reseau]")
        beat("Chaque modèle a son seuil de décision, réglable. Plus il est élevé, moins il y a d'alertes, mais plus elles sont précises. Je peux le modifier, ou revenir au seuil optimisé lors de la validation.", tweak)
        beat("Je garde les seuils optimisés et je lance l'analyse.", lambda: click("#run"))

        # ---------------------------------------------------------------- exécution
        beat("L'analyse est asynchrone, avec une progression étape par étape : normalisation, puis les trois modèles, puis la consolidation des alertes par compte.",
             lambda: page.wait_for_selector("text=Analyse terminée", timeout=120000))
        wait(600)
        beat("L'analyse est terminée. Passons au traitement des alertes.", lambda: click("a:has-text('Traiter les alertes')"), gap=500)

        # ---------------------------------------------------------------- alertes
        page.wait_for_selector("#tbl tr[data-aid]", timeout=15000)
        beat("Voici la file de travail. Je filtre sur le risque élevé : ce sont les comptes qui déclenchent plusieurs scénarios, ou dont le score dépasse nettement le seuil.",
             lambda: (move_to("#fNiveau"), wait(400), page.select_option("#fNiveau", "eleve"), wait(900), move_to("#tbl tr", nth=1)))
        beat("Un clic ouvre le dossier d'investigation.", lambda: click("#tbl tr[data-aid]"), gap=700)
        beat("La synthèse montre, pour chaque scénario, le score du modèle face à son seuil, le motif en langage clair, et les règles métier déclenchées avec leur référence réglementaire.",
             lambda: (move_to("#dBody .scen-card"), wait(1500), scroll(250, steps=8)))
        beat("L'onglet variables situe le compte dans la population du fichier : ici, il dépasse la grande majorité des autres comptes sur les indicateurs clés.",
             lambda: (click("#dTabs [data-tab=variables]"), wait(1200), move_to("#dBody .feat-row .scorebar", nth=2)))
        beat("Les transactions, avec la chronologie des montants émis et reçus, et les principales contreparties.",
             lambda: (click("#dTabs [data-tab=transactions]"), wait(1500)))
        beat("Et le réseau de contreparties du compte.", lambda: (click("#dTabs [data-tab=reseau]"), wait(1500)))

        def escalate():
            page.evaluate("document.querySelector('#drawer .drawer-b').scrollTo(0,0)")
            wait(400)
            page.locator("#dNote").click()
            page.keyboard.type("Fractionnement vers un même bénéficiaire : transmission à la conformité.", delay=35)
            wait(500)
            click("[data-act=escalade]")
        beat("L'analyste ajoute une note, puis escalade le dossier en déclaration de soupçon. Chaque action est tracée dans un journal d'audit.", escalate, gap=900)
        click("#dClose")
        wait(600)

        # ---------------------------------------------------------------- détail du run
        beat("Dans l'historique, chaque scoring est conservé avec son mapping, ses seuils et la qualité de ses données.",
             lambda: (click("a[data-nav=runs]"), page.wait_for_selector("tr[data-id]"), wait(700), move_to("tr[data-id]", nth=0)))
        click("tr[data-id]")
        page.wait_for_selector("#rdTabs")
        beat("Dans l'onglet distribution et seuils, l'analyste visualise la distribution des scores et simule l'effet d'un autre seuil sur le nombre d'alertes, avant de relancer le scoring.",
             lambda: (click("#rdTabs [data-tab=seuils]"), wait(900), move_to("input[data-k=structuring]"), set_range("input[data-k=structuring]", 0.95), wait(900), set_range("input[data-k=structuring]", 0.995)))
        beat("Comme ce fichier contient une colonne d'étiquettes, la plateforme mesure la performance réelle : précision, rappel, courbes ROC et précision-rappel, modèle par modèle.",
             lambda: (click("#rdTabs [data-tab=perf]"), wait(1200), scroll(420, steps=10), wait(800)))

        # ---------------------------------------------------------------- monitoring
        beat("Le monitoring suit la santé des modèles en temps réel : débit, latence, taux d'alerte et qualité des données à chaque scoring.",
             lambda: (click("a[data-nav=monitoring]"), page.wait_for_selector("#mRate"), wait(1300), scroll(320, steps=8)))
        beat("Il compare la précision de validation à la précision terrain, calculée à partir des décisions des analystes, confirmé ou faux positif.",
             lambda: (scroll(360, steps=10), wait(900)))
        beat("La dérive des données est surveillée par l'indicateur PSI, pour savoir quand un modèle doit être réentraîné.",
             lambda: (scroll(520, steps=12), wait(900)))

        # ---------------------------------------------------------------- intégration
        beat("Enfin, la page intégration s'adresse aux équipes data et IT de la banque. Le flux va du fichier source au paquet d'ingestion, en passant par le mapping, le contrôle qualité et le scoring.",
             lambda: (click("a[data-nav=integration]"), page.wait_for_selector(".flow"), wait(1200), move_to(".flow .node", nth=4)))
        beat("Les schémas sont versionnés : dictionnaire de données, JSON Schema de l'alerte, et script SQL pour créer les tables de staging.",
             lambda: (click("#iTabs [data-tab=schemas]"), page.wait_for_selector("#odict"), wait(1200), scroll(500, steps=10), wait(700)))
        beat("Chaque scoring s'exporte en paquet d'ingestion : trois tables CSV normalisées, un fichier JSON, le schéma, le script SQL, et un manifeste avec les empreintes de contrôle.",
             lambda: (scroll(-900, steps=6), click("#iTabs [data-tab=exports]"), page.wait_for_selector("[data-x=package]"), wait(1000), move_to("[data-x=package]")))
        click("[data-x=package]")
        wait(800)
        beat("Et une API REST permet à la banque de déclencher le scoring depuis ses propres systèmes. Je la teste ici en direct.",
             lambda: (click("#iTabs [data-tab=api]"), page.wait_for_selector("#tgo"), wait(900), click("#tgo"), page.wait_for_function("document.querySelector('#tlat').textContent.length>0", timeout=60000), wait(900)))

        # ---------------------------------------------------------------- conclusion
        page.evaluate("""() => { const d=document.createElement('div'); d.id='__intro'; d.style.opacity=0;
          d.innerHTML='<div class="lg">A</div><h1>En résumé</h1><ul><li>3 modèles orchestrés, validés hors échantillon</li><li>Mapping automatique de tout format bancaire</li><li>Alertes expliquées, avec workflow et audit</li><li>Monitoring : performance et dérive</li><li>Exports et API prêts pour l\\'ingestion bancaire</li></ul><div class="who">Merci de votre attention · OUYHIA Ayoub</div>'; document.body.appendChild(d); requestAnimationFrame(()=>d.style.opacity=1); }""")
        beat("En résumé : trois modèles validés hors échantillon, un mapping automatique, des alertes expliquées avec workflow et audit, un monitoring de la performance et de la dérive, et des exports prêts pour l'ingestion bancaire. Merci de votre attention.",
             gap=1800, caption=False)
        video_path = page.video.path()
        ctx.close()
        browser.close()
        return video_path


def mix_audio(total_s):
    sr = 22050
    buf = np.zeros(int((total_s + 2) * sr), dtype=np.float32)
    for path, start in segments:
        with wave.open(path) as w:
            data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
        i = int(start * sr)
        buf[i:i + len(data)] += data
    buf = np.clip(buf * 0.95, -1, 1)
    out = os.path.join(WORK, "voice.wav")
    with wave.open(out, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((buf * 32767).astype(np.int16).tobytes())
    return out


if __name__ == "__main__":
    vpath = run()
    dur = float(subprocess.run([FFMPEG, "-i", vpath], capture_output=True, text=True).stderr.split("Duration: ")[1].split(",")[0].split(":")[2]) \
        + 60 * int(subprocess.run([FFMPEG, "-i", vpath], capture_output=True, text=True).stderr.split("Duration: ")[1].split(",")[0].split(":")[1])
    voice = mix_audio(dur)
    common = ["-c:v", "libx264", "-crf", "20", "-preset", "medium", "-pix_fmt", "yuv420p", "-r", "30", "-movflags", "+faststart"]
    subprocess.run([FFMPEG, "-y", "-i", vpath, "-i", voice, *common, "-c:a", "aac", "-b:a", "160k", "-shortest",
                    os.path.join(OUT, "AML_Platform_demo.mp4")], check=True, capture_output=True)
    subprocess.run([FFMPEG, "-y", "-i", vpath, *common, "-an", os.path.join(OUT, "AML_Platform_demo_sans_voix.mp4")], check=True, capture_output=True)
    print("OK", dur, "s")
