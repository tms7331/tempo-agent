FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
RUN pip install cbor2
WORKDIR /app
COPY app.py .
COPY start.sh .
RUN chmod +x start.sh
CMD ["/bin/bash", "/app/start.sh"]
