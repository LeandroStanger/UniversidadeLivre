FROM node:24-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    flatpak \
    flatpak-builder \
    libarchive-tools \
    rpm \
    ruby \
    ruby-dev \
    wget \
    xz-utils \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /workspace
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .

CMD ["bash"]
