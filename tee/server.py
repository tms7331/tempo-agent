"""Public HTTP API server. Runs on host, forwards requests to enclave via vsock.

Usage:
  uv run server.py <enclave_cid>
"""

import socket
import json
import sys
import secrets
import os
import ctypes
import ctypes.util
import struct

import uvicorn
from fastapi import FastAPI, Request, Query
from fastapi.responses import JSONResponse
from mpp import Challenge
from mpp.server import Mpp
from mpp.methods.tempo import tempo, ChargeIntent

AF_VSOCK = getattr(socket, "AF_VSOCK", 40)  # 40 on Linux; missing in some portable Python builds
VSOCK_PORT = 5000
HTTP_PORT = 8080

ENCLAVE_CID = None
cid_args = [a for a in sys.argv[1:] if not a.startswith("-")]
if cid_args:
    ENCLAVE_CID = int(cid_args[0])

RECIPIENT = os.environ.get(
    "MPP_RECIPIENT", "0x28a97916b9c47b9a1c5a85c8fe995748dbb233ec"
)

app = FastAPI(title="TEE Oracle API")

SECRET_KEY = os.environ.get("MPP_SECRET_KEY", secrets.token_hex(32))

mpp = Mpp.create(
    method=tempo(
        currency="0x20c000000000000000000000b9537d11c60e8b50",  # USDC
        recipient=RECIPIENT,
        chain_id=4217,  # Tempo mainnet
        intents={"charge": ChargeIntent()},
    ),
    secret_key=SECRET_KEY,
)


def _vsock_connect(cid, port):
    """Connect to vsock via ctypes — works even when Python lacks AF_VSOCK support."""
    libc = ctypes.CDLL(ctypes.util.find_library("c"), use_errno=True)

    fd = libc.socket(AF_VSOCK, socket.SOCK_STREAM, 0)
    if fd < 0:
        errno = ctypes.get_errno()
        raise OSError(errno, f"vsock socket() failed: {os.strerror(errno)}")

    # struct sockaddr_vm { sa_family, reserved, port, cid, zero[4] }
    addr = struct.pack("=HHII4s", AF_VSOCK, 0, port, cid, b"\x00\x00\x00\x00")

    ret = libc.connect(fd, addr, len(addr))
    if ret < 0:
        errno = ctypes.get_errno()
        os.close(fd)
        raise OSError(errno, f"vsock connect() failed: {os.strerror(errno)}")

    return fd


def query_enclave(req):
    """Send request to enclave and return response."""
    fd = _vsock_connect(ENCLAVE_CID, VSOCK_PORT)
    # Wrap raw fd in a Python socket for sendall/recv/timeout.
    # family/type are just Python-side metadata; the kernel socket is already AF_VSOCK.
    s = socket.socket(fileno=fd)
    s.settimeout(30)
    s.sendall(json.dumps(req).encode())

    chunks = []
    while True:
        try:
            chunk = s.recv(65536)
            if not chunk:
                break
            chunks.append(chunk)
        except socket.timeout:
            break
    s.close()

    raw = b"".join(chunks)
    if not raw:
        raise RuntimeError(
            f"Enclave returned empty response (CID={ENCLAVE_CID}, port={VSOCK_PORT}). "
            "Is the enclave running? Check: nitro-cli describe-enclaves"
        )
    return json.loads(raw)


@app.get("/get_proof")
async def get_proof_paid(
    request: Request,
    url: str = Query(..., description="HTTPS URL to fetch and attest"),
    nonce: str = Query("", description="Optional nonce for replay protection"),
):
    """Payment-gated endpoint. Costs $0.01 per request."""
    result = await mpp.charge(
        authorization=request.headers.get("Authorization"),
        amount="0.01",
        description="TEE oracle proof",
    )

    if isinstance(result, Challenge):
        return JSONResponse(
            status_code=402,
            content={"error": "Payment required", "amount": "$0.01"},
            headers={"WWW-Authenticate": result.to_www_authenticate(mpp.realm)},
        )

    credential, receipt = result
    proof = query_enclave({"url": url, "nonce": nonce})
    return JSONResponse(
        content=proof,
        headers={"Payment-Receipt": receipt.to_payment_receipt()},
    )


@app.get("/get_proof_test")
async def get_proof_free(
    url: str = Query(..., description="HTTPS URL to fetch and attest"),
    nonce: str = Query("", description="Optional nonce for replay protection"),
):
    """Free endpoint for testing. No payment required."""
    return query_enclave({"url": url, "nonce": nonce})


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "enclave_cid": ENCLAVE_CID,
        "payment_required": True,
        "price_per_request": "$0.01",
    }


def main():
    if ENCLAVE_CID is None:
        print("Usage: uv run server.py <enclave_cid>")
        print("Get CID with: nitro-cli describe-enclaves")
        sys.exit(1)

    print(f"TEE Oracle API on port {HTTP_PORT}, enclave CID {ENCLAVE_CID}", flush=True)
    print(f"  Paid endpoint:  GET /get_proof?url=<https://...>", flush=True)
    print(f"  Free endpoint:  GET /get_proof_test?url=<https://...>", flush=True)
    print(f"  Health:         GET /health", flush=True)
    uvicorn.run(app, host="0.0.0.0", port=HTTP_PORT)


if __name__ == "__main__":
    main()
