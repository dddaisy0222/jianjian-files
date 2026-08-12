#!/bin/bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BUILD_DIR="${PROJECT_DIR}/build/macos"
APP_DIR="${BUILD_DIR}/拣拣.app"
CONTENTS_DIR="${APP_DIR}/Contents"
MACOS_DIR="${CONTENTS_DIR}/MacOS"
RESOURCES_DIR="${CONTENTS_DIR}/Resources"
ARM_BINARY="${BUILD_DIR}/Jianjian-arm64"
INTEL_BINARY="${BUILD_DIR}/Jianjian-x86_64"
UNIVERSAL_BINARY="${MACOS_DIR}/Jianjian"
ARCHIVE_PATH="${BUILD_DIR}/Jianjian-macOS-universal-v1.0.0.zip"
SDK_PATH="/Library/Developer/CommandLineTools/SDKs/MacOSX15.4.sdk"
MODULE_CACHE="${BUILD_DIR}/module-cache"

rm -rf "${BUILD_DIR}"
mkdir -p "${MACOS_DIR}" "${RESOURCES_DIR}" "${MODULE_CACHE}"

export CLANG_MODULE_CACHE_PATH="${MODULE_CACHE}"

xcrun swiftc \
  -O \
  -sdk "${SDK_PATH}" \
  -target arm64-apple-macosx13.0 \
  -framework AppKit \
  -framework CryptoKit \
  "${PROJECT_DIR}/macos/JianjianApp.swift" \
  -o "${ARM_BINARY}"

xcrun swiftc \
  -O \
  -sdk "${SDK_PATH}" \
  -target x86_64-apple-macosx13.0 \
  -framework AppKit \
  -framework CryptoKit \
  "${PROJECT_DIR}/macos/JianjianApp.swift" \
  -o "${INTEL_BINARY}"

lipo -create "${ARM_BINARY}" "${INTEL_BINARY}" -output "${UNIVERSAL_BINARY}"
cp "${PROJECT_DIR}/macos/Info.plist" "${CONTENTS_DIR}/Info.plist"
chmod +x "${UNIVERSAL_BINARY}"

codesign --force --deep --sign - "${APP_DIR}"
codesign --verify --deep --strict --verbose=2 "${APP_DIR}"

ditto -c -k --sequesterRsrc --keepParent "${APP_DIR}" "${ARCHIVE_PATH}"

echo "${APP_DIR}"
echo "${ARCHIVE_PATH}"
