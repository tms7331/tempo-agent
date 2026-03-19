#!/bin/bash
echo "=== Starting ==="
echo "Python version:"
python3 --version 2>&1 || echo "python3 not found"
echo "Running app..."
python3 -u /app/app.py 2>&1 || echo "Python crashed with exit code: $?"
echo "Sleeping to keep enclave alive..."
sleep 3600
