# Local Docker verification image. Not the tx-sg runtime.
FROM node:22-bookworm

RUN set -eux; \
  for attempt in 1 2 3 4 5; do \
    apt-get update && apt-get install -y --no-install-recommends --fix-missing calibre && break; \
    if [ "$attempt" = 5 ]; then exit 1; fi; \
    sleep $((attempt * 5)); \
  done; \
  rm -rf /var/lib/apt/lists/*; \
  ebook-convert --version

WORKDIR /opt/kt-convert
COPY package.json ./package.json
RUN npm install --omit=dev
COPY dist ./dist

ENV LISTEN_HOST=127.0.0.1 \
    LISTEN_PORT=8788 \
    PUBLIC_BASE_URL=http://127.0.0.1:8788 \
    DATA_DIR=/var/lib/kt-convert \
    CALIBRE_BIN=/usr/bin/ebook-convert \
    SANDBOX=none \
    KT_CONVERT_ALLOW_UNSANDBOXED=1 \
    CONVERTER=calibre \
    IP_HASH_SALT=docker-local-verification-salt \
    QT_QPA_PLATFORM=offscreen \
    LANG=C.UTF-8

EXPOSE 8788
CMD ["node", "dist/server.js"]
