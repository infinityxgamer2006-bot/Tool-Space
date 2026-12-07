FROM denoland/deno:bin AS deno

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=8080

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates ffmpeg \
    && rm -rf /var/lib/apt/lists/*

COPY --from=deno /deno /usr/local/bin/deno

WORKDIR /app

COPY requirements-toolspace.txt .
RUN pip install --no-cache-dir -r requirements-toolspace.txt

COPY toolspace_server.py .
COPY dist ./dist

EXPOSE 8080

CMD ["python", "toolspace_server.py"]
