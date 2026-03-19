#!/bin/bash
set -e

echo "=== Building Docker image ==="
docker build -t enclave-oracle .

echo ""
echo "=== Building enclave image ==="
nitro-cli build-enclave --docker-uri enclave-oracle:latest --output-file enclave.eif

echo ""
echo "=== Done! ==="
echo "Run the enclave with: ./run.sh"
