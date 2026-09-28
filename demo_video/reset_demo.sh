#!/bin/bash
# Relance un serveur de demo propre (port 5002, base /tmp/aml_demo_data) et le pre-remplit.
cd "$(dirname "$0")"
lsof -ti:5002 | xargs kill 2>/dev/null; sleep 1
rm -rf /tmp/aml_demo_data
(AML_DATA_DIR=/tmp/aml_demo_data PORT=5002 nohup python3 ../app.py > /tmp/aml_demo_server.log 2>&1 &)
for i in $(seq 1 20); do curl -s localhost:5002/api/health >/dev/null && break; sleep 1; done
python3 seed_demo.py
