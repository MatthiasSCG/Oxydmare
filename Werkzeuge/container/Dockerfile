# Prüfumgebung für Browsertests und Browserwerkzeuge (T111).
#
# Alle Browser laufen ausschließlich hier, nie direkt auf dem
# Entwicklungsrechner: Der Zeigerfang des Spiels (Pointer Lock) hielte dort den
# echten Mauszeiger fest. Die Version des Abbilds muss exakt der
# Version von @playwright/test in package.json entsprechen; Werkzeuge/container.mjs
# prüft das vor jedem Lauf.
FROM mcr.microsoft.com/playwright:v1.65.1-noble

WORKDIR /app

# Linux-Module im Abbild. Beim Lauf wird das Projekt nach /app eingehängt und
# /app/node_modules durch ein frisches anonymes Volume aus diesem Abbild
# überdeckt, damit sich Windows- und Linux-Module nicht vermischen.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Kennzeichen für Playwright-Konfiguration und Werkzeuge: Sie verweigern den
# Start außerhalb dieses Containers.
ENV OXYDMARE_CONTAINER=1
