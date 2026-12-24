#!/bin/sh
set -eu

CERT_DIR="/etc/nginx/certs"
CERT_FILE="${CERT_DIR}/gatepass.crt"
KEY_FILE="${CERT_DIR}/gatepass.key"
MARKER_FILE="${CERT_DIR}/.autogen"

mkdir -p "${CERT_DIR}"

if [ -f "${CERT_FILE}" ] && [ -f "${KEY_FILE}" ] && [ ! -f "${MARKER_FILE}" ]; then
    echo "Using mounted TLS certificate in ${CERT_DIR}."
    exit 0
fi

SAN_LIST="DNS:localhost,IP:127.0.0.1"

if [ -n "${TLS_SAN_DNS:-}" ]; then
    OLD_IFS="${IFS}"
    IFS=','
    for host in ${TLS_SAN_DNS}; do
        trimmed=$(echo "${host}" | tr -d '[:space:]')
        if [ -n "${trimmed}" ] && [ "${trimmed}" != "localhost" ]; then
            SAN_LIST="${SAN_LIST},DNS:${trimmed}"
        fi
    done
    IFS="${OLD_IFS}"
fi

if [ -n "${TLS_SAN_IPS:-}" ]; then
    OLD_IFS="${IFS}"
    IFS=','
    for ip in ${TLS_SAN_IPS}; do
        trimmed=$(echo "${ip}" | tr -d '[:space:]')
        if [ -n "${trimmed}" ] && [ "${trimmed}" != "127.0.0.1" ]; then
            SAN_LIST="${SAN_LIST},IP:${trimmed}"
        fi
    done
    IFS="${OLD_IFS}"
fi

echo "Generating self-signed dev TLS certificate with SANs: ${SAN_LIST}"
openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
    -keyout "${KEY_FILE}" \
    -out "${CERT_FILE}" \
    -subj "/CN=localhost/O=GatePass Dev" \
    -addext "subjectAltName=${SAN_LIST}" >/dev/null 2>&1

touch "${MARKER_FILE}"
chmod 600 "${KEY_FILE}"
chmod 644 "${CERT_FILE}"
