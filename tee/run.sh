#!/bin/bash
set -e

# Terminate any running enclave first
nitro-cli terminate-enclave --all 2>/dev/null || true

echo "=== Starting enclave ==="
nitro-cli run-enclave --cpu-count 2 --memory 2048 --eif-path enclave.eif

echo ""
echo "=== Enclave status ==="
nitro-cli describe-enclaves
