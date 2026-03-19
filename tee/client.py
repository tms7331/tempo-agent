import socket
import json
import sys

# Get enclave CID - default 16, or pass as argument
ENCLAVE_CID = int(sys.argv[1]) if len(sys.argv) > 1 else 16
PORT = 5000

s = socket.socket(socket.AF_VSOCK, socket.SOCK_STREAM)
s.settimeout(10)
s.connect((ENCLAVE_CID, PORT))

# Usage: python3 client.py <CID> [fetch]
req = {"nonce": "test123"}
if len(sys.argv) > 2 and sys.argv[2] == "fetch":
    req["fetch"] = True
s.send(json.dumps(req).encode())

# Read full response (attestation docs can exceed 4KB)
chunks = []
while True:
    try:
        chunk = s.recv(65536)
        if not chunk:
            break
        chunks.append(chunk)
    except socket.timeout:
        break
response = b"".join(chunks).decode()
print(json.dumps(json.loads(response), indent=2))
s.close()
