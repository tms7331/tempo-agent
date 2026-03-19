import socket
import json

s = socket.socket(socket.AF_VSOCK, socket.SOCK_STREAM)
print("Connecting to CID 16, port 5000...")
s.settimeout(5)
try:
    s.connect((16, 5000))
    print("Connected!")
    req = json.dumps({"nonce": "test123"})
    s.send(req.encode())
    print("Sent request, waiting for response...")
    resp = s.recv(4096)
    print("Response:", resp.decode())
except Exception as e:
    print("Error:", e)
s.close()
