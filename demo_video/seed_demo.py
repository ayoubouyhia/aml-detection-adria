"""Pre-remplit une base de demonstration (2 runs anterieurs + decisions d'analystes) pour que le
monitoring, l'historique et la precision terrain aient du contenu avant l'enregistrement."""
import sys, time, requests
B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5002"

def run(path, name):
    r = requests.post(f"{B}/api/uploads", files={"file": (name, open(path, "rb"))}).json()
    j = requests.post(f"{B}/api/runs", json={"upload_id": r["upload_id"], "mapping": r["mapping"], "options": {}}).json()["job_id"]
    while True:
        s = requests.get(f"{B}/api/jobs/{j}").json()
        if s["status"] in ("done", "error"): break
        time.sleep(0.4)
    assert s["status"] == "done", s
    return s["run_id"]

r1 = run("../test_files/test_full_scenarios.csv", "export_fevrier.csv")
r2 = run("../test_files/test_transactions_1000.csv", "export_janvier.csv")
# decisions d'analystes sur le run etiquete : vrai positif -> confirme, sinon faux positif
alerts = requests.get(f"{B}/api/runs/{r2}/alerts?limit=1000").json()["alerts"]
n = 0
for a in alerts[:40]:
    st = "confirme" if a.get("label") == 1 else "faux_positif"
    requests.patch(f"{B}/api/alerts/{a['alert_id']}", json={"status": st}); n += 1
print("seed ok", r1, r2, n, "decisions")
