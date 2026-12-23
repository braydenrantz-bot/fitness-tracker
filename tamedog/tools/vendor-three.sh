#!/bin/sh
# Rebuilds vendor/three.js: the parts of three.js 0.187.0 this game uses, as one
# minified module. Needs npm access.  sh tools/vendor-three.sh
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
cd "$tmp"
npm init -y >/dev/null
npm i --silent three@0.187.0 esbuild@0.28.2
cat > entry.js <<'J'
export {
  ACESFilmicToneMapping, AdditiveBlending, AmbientLight, BackSide, BasicShadowMap, BoxGeometry, BufferAttribute, BufferGeometry,
  CanvasTexture, CapsuleGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DataTexture, DirectionalLight,
  DoubleSide, DynamicDrawUsage, Euler, Float32BufferAttribute, FrontSide, Group, HemisphereLight, InstancedBufferAttribute,
  InstancedMesh, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, MathUtils, Matrix4, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, NoColorSpace, NoToneMapping, Object3D, OrthographicCamera, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points, Quaternion, RedFormat, RepeatWrapping, MirroredRepeatWrapping, RGBAFormat, Scene,
  ShaderMaterial, ShadowMaterial, SphereGeometry, SRGBColorSpace, Texture, TorusGeometry, TubeGeometry, UnsignedByteType,
  Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
J
npx esbuild entry.js --bundle --format=esm --minify --legal-comments=none --banner:js="/*! three.js 0.187.0, MIT License, Copyright 2010-2026 Three.js Authors. Subset built by tools/vendor-three.sh */" --outfile="$here/vendor/three.js"
cp node_modules/three/LICENSE "$here/vendor/three.LICENSE"
rm -rf "$tmp"
