# Debian, not Alpine: the OCR model's runtime needs glibc.
FROM node:24-slim
# Only the CPU runtime is used; skip the large GPU downloads.
ENV NODE_ENV=production PORT=4000 ONNXRUNTIME_NODE_INSTALL=skip ORT_DISABLE_TELEMETRY=1
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force \
  && rm -rf node_modules/onnxruntime-node/bin/napi-v*/win32 node_modules/onnxruntime-node/bin/napi-v*/darwin
COPY src ./src
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "src/server.js"]
