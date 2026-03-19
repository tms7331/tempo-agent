#!/bin/bash
set -e

# Get the enclave CID from describe-enclaves
CID=$(nitro-cli describe-enclaves | python3 -c "import sys,json; enclaves=json.load(sys.stdin); print(enclaves[0]['EnclaveCID'])" 2>/dev/null)

if [ -z "$CID" ]; then
    echo "No running enclave found. Run ./run.sh first."
    exit 1
fi

echo "=== Testing enclave (CID: $CID) ==="
python3 client.py "$CID"
