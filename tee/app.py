import socket
import json
import hashlib
import time
import sys
import traceback
import base64
import os
import ssl
import ctypes

AF_VSOCK = 40
VMADDR_CID_ANY = 0xFFFFFFFF
VSOCK_PORT = 5000
RELAY_PORT = 5001
HOST_CID = 3  # parent VM is always CID 3


def get_attestation(public_key=None, user_data=None, nonce=None):
    """Request attestation document from Nitro Secure Module."""
    fd = -1
    try:
        import cbor2

        att_req = {}
        if user_data is not None:
            att_req["user_data"] = user_data
        if nonce is not None:
            att_req["nonce"] = nonce
        if public_key is not None:
            att_req["public_key"] = public_key

        cbor_request = cbor2.dumps({"Attestation": att_req})

        libc = ctypes.CDLL("libc.so.6", use_errno=True)
        libc.ioctl.argtypes = [ctypes.c_int, ctypes.c_ulong, ctypes.c_void_p]
        libc.ioctl.restype = ctypes.c_int

        fd = os.open("/dev/nsm", os.O_RDWR)

        # NSM ioctl: _IOWR(0x0A, 0, struct nsm_message) = 0xC0200A00
        # struct nsm_message = two iovec structs (request + response), 32 bytes
        NSM_IOCTL = 0xC0200A00

        class iovec(ctypes.Structure):
            _fields_ = [("iov_base", ctypes.c_void_p), ("iov_len", ctypes.c_size_t)]

        class nsm_msg(ctypes.Structure):
            _fields_ = [("request", iovec), ("response", iovec)]

        req_buf = ctypes.create_string_buffer(cbor_request)
        resp_buf = ctypes.create_string_buffer(16384)
        msg = nsm_msg()
        msg.request.iov_base = ctypes.cast(req_buf, ctypes.c_void_p)
        msg.request.iov_len = len(cbor_request)
        msg.response.iov_base = ctypes.cast(resp_buf, ctypes.c_void_p)
        msg.response.iov_len = 16384

        ret = libc.ioctl(fd, NSM_IOCTL, ctypes.byref(msg))
        if ret == -1:
            errno = ctypes.get_errno()
            return {"error": "ioctl failed", "errno": errno, "errno_str": os.strerror(errno)}

        response = cbor2.loads(resp_buf.raw[:msg.response.iov_len])
        if "Attestation" in response:
            doc = response["Attestation"]["document"]
            return base64.b64encode(doc).decode()
        else:
            return {"error": "unexpected response", "response": str(response)}

    except Exception as e:
        return {"error": str(e), "type": type(e).__name__, "traceback": traceback.format_exc()}
    finally:
        if fd >= 0:
            os.close(fd)


def tls_fetch(host, path, port=443):
    """Fetch HTTPS URL via the host TCP relay. TLS terminates inside the enclave."""
    # Connect to relay over vsock
    relay = socket.socket(AF_VSOCK, socket.SOCK_STREAM)
    relay.settimeout(15)
    relay.connect((HOST_CID, RELAY_PORT))

    # Tell relay where to connect
    relay.sendall(f"CONNECT {host}:{port}\n".encode())

    # Wrap in TLS — enclave validates the server certificate
    ctx = ssl.create_default_context()
    tls_sock = ctx.wrap_socket(relay, server_hostname=host)

    # Send HTTP request
    request = f"GET {path} HTTP/1.1\r\nHost: {host}\r\nConnection: close\r\nAccept: application/json\r\n\r\n"
    tls_sock.sendall(request.encode())

    # Read full response
    chunks = []
    while True:
        try:
            chunk = tls_sock.recv(65536)
            if not chunk:
                break
            chunks.append(chunk)
        except socket.timeout:
            break

    tls_sock.close()

    raw = b"".join(chunks).decode()

    # Split headers from body
    header_end = raw.find("\r\n\r\n")
    if header_end == -1:
        return raw
    return raw[header_end + 4:]


def handle(conn):
    data = conn.recv(4096)
    if not data:
        print("  Received empty data, closing", flush=True)
        conn.close()
        return

    req = json.loads(data.decode())
    print(f"  Request: url={req.get('url', '(none)')}", flush=True)

    nonce = req.get("nonce", "")
    url = req.get("url")

    if url:
        try:
            # Parse URL into host and path
            from urllib.parse import urlparse
            parsed = urlparse(url)
            host = parsed.hostname
            port = parsed.port or 443
            path = parsed.path
            if parsed.query:
                path += "?" + parsed.query

            print(f"  Fetching {host}{path}...", flush=True)
            raw_response = tls_fetch(host, path, port)
            print(f"  Fetch OK, {len(raw_response)} bytes", flush=True)
            response_hash = hashlib.sha256(raw_response.encode()).hexdigest()

            payload = {
                "url": url,
                "response_sha256": response_hash,
                "response_body": raw_response,
                "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            }
        except Exception as e:
            print(f"  Fetch error: {e}", flush=True)
            payload = {
                "url": url,
                "error": str(e),
                "type": type(e).__name__,
                "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            }
    else:
        payload = {
            "message": "hello from enclave",
            "nonce": nonce,
            "timestamp": int(time.time())
        }

    payload_json = json.dumps(payload, sort_keys=True)
    payload_hash = hashlib.sha256(payload_json.encode()).hexdigest()

    print("  Getting attestation...", flush=True)
    attestation = get_attestation(
        nonce=nonce.encode() if nonce else None,
        user_data=payload_hash.encode()
    )
    print("  Attestation done", flush=True)

    response = {
        "payload": payload,
        "payload_hash": payload_hash,
        "attestation_doc": attestation
    }

    conn.sendall(json.dumps(response).encode())
    conn.close()
    print("  Response sent", flush=True)


def main():
    try:
        print("Starting enclave app...", flush=True)
        s = socket.socket(AF_VSOCK, socket.SOCK_STREAM)
        print("Socket created", flush=True)
        s.bind((VMADDR_CID_ANY, VSOCK_PORT))
        print("Socket bound", flush=True)
        s.listen()
        print(f"Enclave listening on vsock port {VSOCK_PORT}", flush=True)

        while True:
            conn, addr = s.accept()
            print(f"Connection from {addr}", flush=True)
            try:
                handle(conn)
            except Exception as e:
                print(f"Error handling request: {e}", flush=True)
                traceback.print_exc()
                sys.stdout.flush()
                try:
                    conn.close()
                except Exception:
                    pass
    except Exception as e:
        print(f"FATAL ERROR: {e}", flush=True)
        traceback.print_exc()
        sys.stdout.flush()
        time.sleep(3600)

if __name__ == "__main__":
    main()
