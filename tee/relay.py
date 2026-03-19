"""TCP relay: bridges vsock (enclave) to TCP (internet).

The enclave connects via vsock and sends a CONNECT line:
    CONNECT host:port\n

The relay then opens a TCP connection to that target and
shuffles bytes bidirectionally. The enclave does TLS on top,
so the relay only ever sees encrypted bytes.
"""

import socket
import threading
import sys

VSOCK_PORT = 5001  # relay listens here (enclave app uses 5000)


def forward(src, dst, label):
    """Forward bytes from src to dst until closed."""
    try:
        while True:
            data = src.recv(65536)
            if not data:
                break
            dst.sendall(data)
    except Exception as e:
        print(f"  [{label}] closed: {e}", flush=True)
    finally:
        try:
            dst.shutdown(socket.SHUT_WR)
        except Exception:
            pass


def handle_client(vsock_conn, addr):
    """Handle one enclave connection."""
    print(f"Enclave connected from {addr}", flush=True)
    tcp_sock = None
    try:
        # Read CONNECT line
        buf = b""
        while b"\n" not in buf:
            chunk = vsock_conn.recv(4096)
            if not chunk:
                return
            buf += chunk

        line, remainder = buf.split(b"\n", 1)
        target = line.decode().strip()
        if not target.startswith("CONNECT "):
            print(f"  Bad request: {target}", flush=True)
            return

        host_port = target[len("CONNECT "):]
        host, port = host_port.rsplit(":", 1)
        port = int(port)
        print(f"  Connecting to {host}:{port}...", flush=True)

        # Connect to target
        tcp_sock = socket.create_connection((host, port), timeout=10)
        print(f"  Connected to {host}:{port}", flush=True)

        # Send any remaining bytes from the initial read
        if remainder:
            tcp_sock.sendall(remainder)

        # Bidirectional forwarding
        t1 = threading.Thread(target=forward, args=(vsock_conn, tcp_sock, "enclave→net"))
        t2 = threading.Thread(target=forward, args=(tcp_sock, vsock_conn, "net→enclave"))
        t1.start()
        t2.start()
        t1.join()
        t2.join()

    except Exception as e:
        print(f"  Error: {e}", flush=True)
    finally:
        vsock_conn.close()
        if tcp_sock:
            tcp_sock.close()
        print(f"  Session closed", flush=True)


def main():
    s = socket.socket(socket.AF_VSOCK, socket.SOCK_STREAM)
    s.bind((socket.VMADDR_CID_ANY, VSOCK_PORT))
    s.listen(5)
    print(f"TCP relay listening on vsock port {VSOCK_PORT}", flush=True)

    while True:
        conn, addr = s.accept()
        threading.Thread(target=handle_client, args=(conn, addr), daemon=True).start()


if __name__ == "__main__":
    main()
