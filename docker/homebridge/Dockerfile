ARG HOMEBRIDGE_IMAGE=homebridge/homebridge:latest
FROM ${HOMEBRIDGE_IMAGE}

USER root

WORKDIR /opt/homebridge-homematic-source

COPY package.json ./
COPY README.md ./
COPY CHANGELOG.md ./
COPY config.schema.json ./
COPY internalconfig.json ./
COPY index.js ./
COPY HomeMaticCacheManager.js ./
COPY HomeMaticRPC.js ./
COPY HomeMaticRPCTestDriver.js ./
COPY HomeMaticRegaRequest.js ./
COPY HomeMaticRegaRequestTestDriver.js ./
COPY HomeMaticServiceClassLoader.js ./
COPY ChannelServices ./ChannelServices
COPY docker/homebridge/startup.sh /homebridge/startup.sh

RUN mkdir -p /opt/homebridge-plugin-stage \
  && npm pack /opt/homebridge-homematic-source --pack-destination /opt/homebridge-plugin-stage \
  && npm cache clean --force \
  && chmod +x /homebridge/startup.sh
