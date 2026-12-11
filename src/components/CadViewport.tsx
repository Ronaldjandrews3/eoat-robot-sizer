import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Box,
  Calculator,
  Crosshair,
  Grid3X3,
  Maximize2,
  Moon,
  Sun,
  Target,
  Upload,
} from 'lucide-react';
import { DEFAULT_MATERIAL_ID, MATERIAL_BY_ID } from '../data/materials';
import {
  createFlangeFrameFromFaceHit,
  resolveEffectiveFlange,
  UNIT_TO_METERS,
} from '../engine/massProperties';
import type {
  AssemblyMassProperties,
  CadUnit,
  FlangeFrame,
  LoadedCadModel,
  Vec3,
  WorkpieceConfig,
} from '../types/cad';

type DisplayMode = 'solid' | 'xray' | 'wireframe';
type StudioTheme = 'light' | 'dark';

interface CadViewportProps {
  model: LoadedCadModel;
  unit: CadUnit;
  flangeFrame: FlangeFrame;
  workpiece: WorkpieceConfig;
  massProps: AssemblyMassProperties;
  pickFaceMode: boolean;
  isLoading: boolean;
  errorMessage: string | null;
  onTogglePickFace: (enabled: boolean) => void;
  onPickFlangeFrame: (frame: FlangeFrame) => void;
  onDropFile: (file: File) => void;
  onOpenPhysicsAudit: () => void;
}

function makeMaterialStyle(
  materialId: string,
  cadColor: [number, number, number],
  displayMode: DisplayMode,
  included: boolean,
  studioTheme: StudioTheme
): THREE.MeshStandardMaterial {
  const matSpec = MATERIAL_BY_ID[materialId] ?? MATERIAL_BY_ID[DEFAULT_MATERIAL_ID];
  const isMetal = matSpec.category === 'metal';
  const isAssembly = matSpec.category === 'assembly';

  const color = new THREE.Color(cadColor[0], cadColor[1], cadColor[2]);
  if (!included) {
    color.setHex(0x94a3b8);
  }

  if (displayMode === 'wireframe') {
    return new THREE.MeshStandardMaterial({
      color: included ? (studioTheme === 'light' ? 0x2563eb : 0x38bdf8) : 0x9ca3af,
      wireframe: true,
      roughness: 0.6,
      metalness: 0.1,
    });
  }

  if (displayMode === 'xray') {
    return new THREE.MeshStandardMaterial({
      color: included ? color : 0x9ca3af,
      roughness: 0.3,
      metalness: isMetal ? 0.55 : 0.15,
      transparent: true,
      opacity: included ? 0.28 : 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  return new THREE.MeshStandardMaterial({
    color,
    roughness: isMetal ? 0.28 : isAssembly ? 0.36 : 0.58,
    metalness: isMetal ? 0.72 : isAssembly ? 0.48 : 0.06,
    envMapIntensity: isMetal ? 1.1 : 0.75,
    transparent: !included,
    opacity: included ? 1.0 : 0.18,
    side: THREE.DoubleSide,
  });
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.Line ||
      obj instanceof THREE.LineSegments
    ) {
      obj.geometry?.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else {
        mat?.dispose();
      }
    }
  });
}

export const CadViewport: React.FC<CadViewportProps> = ({
  model,
  unit,
  flangeFrame,
  workpiece,
  massProps,
  pickFaceMode,
  isLoading,
  errorMessage,
  onTogglePickFace,
  onPickFlangeFrame,
  onDropFile,
  onOpenPhysicsAudit,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cadGroupRef = useRef<THREE.Group | null>(null);
  const overlayGroupRef = useRef<THREE.Group | null>(null);
  const hoverMarkerRef = useRef<THREE.Group | null>(null);
  const pickMeshesRef = useRef<THREE.Mesh[]>([]);
  const pickFaceModeRef = useRef(pickFaceMode);
  const onPickFlangeFrameRef = useRef(onPickFlangeFrame);
  const onTogglePickFaceRef = useRef(onTogglePickFace);

  const [displayMode, setDisplayMode] = useState<DisplayMode>('solid');
  const [studioTheme, setStudioTheme] = useState<StudioTheme>('light');
  const [showOverlays, setShowOverlays] = useState(true);
  const [showWorkpiece, setShowWorkpiece] = useState(true);
  const [showBounds, setShowBounds] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  pickFaceModeRef.current = pickFaceMode;
  onPickFlangeFrameRef.current = onPickFlangeFrame;
  onTogglePickFaceRef.current = onTogglePickFace;

  const fitCameraToCad = useCallback(
    (view: 'iso' | 'front' | 'side' | 'top' = 'iso') => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const cadGroup = cadGroupRef.current;
      if (!camera || !controls || !cadGroup) return;

      const box = new THREE.Box3().setFromObject(cadGroup);
      if (box.isEmpty()) return;

      const center = new THREE.Vector3();
      const sphere = new THREE.Sphere();
      box.getCenter(center);
      box.getBoundingSphere(sphere);
      const radius = Math.max(sphere.radius, 0.08);
      const vFovRad = THREE.MathUtils.degToRad(camera.fov);
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * Math.max(0.5, camera.aspect));
      const limitingFov = Math.min(vFovRad, hFovRad);
      const dist = (radius / Math.sin(limitingFov / 2)) * 1.24;

      const dir = new THREE.Vector3();
      if (view === 'iso') dir.set(0.82, -1.08, 0.72);
      else if (view === 'front') dir.set(0, -1, 0.08);
      else if (view === 'side') dir.set(1, 0, 0.08);
      else dir.set(0, -0.02, 1);

      dir.normalize();
      camera.position.copy(center).addScaledVector(dir, dist);
      camera.near = Math.max(0.002, radius * 0.01);
      camera.far = Math.max(50, radius * 120);
      camera.updateProjectionMatrix();
      controls.target.copy(center);
      controls.update();
    },
    []
  );

  // Initialize Three.js Studio scene with RoomEnvironment PBR reflections
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.005, 100);
    camera.up.set(0, 0, 1);
    camera.position.set(1.2, -1.4, 0.9);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    // KeyShot / Shapr3D-grade procedural studio IBL reflection map
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.screenSpacePanning = true;
    controlsRef.current = controls;

    // Clean 3-point CAD studio lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xb6c2d2, 0.7);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.3);
    keyLight.position.set(2.4, -2.6, 4.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe0ecff, 0.55);
    fillLight.position.set(-3.2, 2.2, 1.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xfff4e6, 0.4);
    rimLight.position.set(0.6, 3.0, -2.2);
    scene.add(rimLight);

    const cadGroup = new THREE.Group();
    const overlayGroup = new THREE.Group();
    const hoverMarker = new THREE.Group();
    hoverMarker.visible = false;

    const hoverRing = new THREE.Mesh(
      new THREE.RingGeometry(0.022, 0.034, 32),
      new THREE.MeshBasicMaterial({
        color: 0xea580c,
        side: THREE.DoubleSide,
        depthTest: false,
      })
    );
    const hoverArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, 0),
      0.085,
      0xea580c,
      0.022,
      0.013
    );
    hoverMarker.add(hoverRing, hoverArrow);

    scene.add(cadGroup, overlayGroup, hoverMarker);
    cadGroupRef.current = cadGroup;
    overlayGroupRef.current = overlayGroup;
    hoverMarkerRef.current = hoverMarker;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const getHit = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickMeshesRef.current, false);
      return hits[0] ?? null;
    };

    const handlePointerMove = (ev: PointerEvent) => {
      if (!pickFaceModeRef.current) {
        hoverMarker.visible = false;
        return;
      }
      const hit = getHit(ev);
      if (hit && hit.face) {
        const normal = hit.face.normal
          .clone()
          .transformDirection(hit.object.matrixWorld)
          .normalize();
        hoverMarker.visible = true;
        hoverMarker.position.copy(hit.point);
        hoverMarker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      } else {
        hoverMarker.visible = false;
      }
    };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const handlePointerUp = (ev: PointerEvent) => {
      if (!pickFaceModeRef.current) return;
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 6) return;
      const hit = getHit(ev);
      if (hit && hit.face) {
        const normal = hit.face.normal
          .clone()
          .transformDirection(hit.object.matrixWorld)
          .normalize();
        const hitPt: Vec3 = [hit.point.x, hit.point.y, hit.point.z];
        const normalVec: Vec3 = [normal.x, normal.y, normal.z];
        onPickFlangeFrameRef.current(createFlangeFrameFromFaceHit(hitPt, normalVec));
        onTogglePickFaceRef.current(false);
        hoverMarker.visible = false;
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, entry.contentRect.width);
        const h = Math.max(1, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
      lastModelIdRef.current = null;
      lastUnitRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild CAD geometry group
  const lastModelIdRef = useRef<string | null>(null);
  const lastUnitRef = useRef<CadUnit | null>(null);

  useEffect(() => {
    const cadGroup = cadGroupRef.current;
    if (!cadGroup) return;

    disposeObjectTree(cadGroup);
    cadGroup.clear();
    pickMeshesRef.current = [];

    const scale = UNIT_TO_METERS[unit];

    for (const part of model.parts) {
      const geom = new THREE.BufferGeometry();
      const scaledPos = new Float32Array(part.positions.length);
      for (let i = 0; i < part.positions.length; i++) {
        scaledPos[i] = part.positions[i] * scale;
      }
      geom.setAttribute('position', new THREE.BufferAttribute(scaledPos, 3));
      if (part.indices) {
        geom.setIndex(new THREE.BufferAttribute(part.indices, 1));
      }
      if (part.normals && part.normals.length === part.positions.length) {
        geom.setAttribute('normal', new THREE.BufferAttribute(part.normals, 3));
      } else {
        geom.computeVertexNormals();
      }

      const material = makeMaterialStyle(
        part.materialId,
        part.color,
        displayMode,
        part.included,
        studioTheme
      );
      const mesh = new THREE.Mesh(geom, material);
      mesh.name = part.name;
      cadGroup.add(mesh);
      if (part.included) {
        pickMeshesRef.current.push(mesh);
      }

      // Precision CAD edge creases (Shapr3D / SolidWorks style)
      if (displayMode === 'solid' && part.included && part.triangleCount < 60000) {
        const edgeGeom = new THREE.EdgesGeometry(geom, 28);
        const edgeMat = new THREE.LineBasicMaterial({
          color: studioTheme === 'light' ? 0x1e293b : 0x090d14,
          transparent: true,
          opacity: studioTheme === 'light' ? 0.28 : 0.45,
        });
        cadGroup.add(new THREE.LineSegments(edgeGeom, edgeMat));
      }
    }

    if (lastModelIdRef.current !== model.id || lastUnitRef.current !== unit) {
      lastModelIdRef.current = model.id;
      lastUnitRef.current = unit;
      fitCameraToCad('iso');
    }
  }, [model, unit, displayMode, studioTheme, fitCameraToCad]);

  // Rebuild engineering overlays (ISO Flange, Tool0 triad, CoG vector, Workpiece ghost, Floor grid)
  useEffect(() => {
    const overlayGroup = overlayGroupRef.current;
    const cadGroup = cadGroupRef.current;
    if (!overlayGroup || !cadGroup) return;

    disposeObjectTree(overlayGroup);
    overlayGroup.clear();

    const box = new THREE.Box3().setFromObject(cadGroup);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z, 0.15);

    // Subtle precision reference grid
    const gridSize = Math.max(0.6, Math.ceil(maxDim * 2.4 * 5) / 5);
    const grid = new THREE.GridHelper(
      gridSize,
      20,
      studioTheme === 'light' ? 0xc2cad6 : 0x2a3342,
      studioTheme === 'light' ? 0xd9dfe8 : 0x1a202b
    );
    grid.rotation.x = Math.PI / 2;
    grid.position.set(center.x, center.y, box.min.z - maxDim * 0.14);
    overlayGroup.add(grid);

    if (showBounds && !box.isEmpty()) {
      const boxHelper = new THREE.Box3Helper(
        box,
        new THREE.Color(studioTheme === 'light' ? 0x2563eb : 0x38bdf8)
      );
      overlayGroup.add(boxHelper);
    }

    const flange = resolveEffectiveFlange(flangeFrame);
    const origin = new THREE.Vector3(...flange.originM);
    const xVec = new THREE.Vector3(...flange.xAxis);
    const yVec = new THREE.Vector3(...flange.yAxis);
    const zVec = new THREE.Vector3(...flange.zAxis);

    const flangeBasisMatrix = new THREE.Matrix4().makeBasis(xVec, yVec, zVec);
    const flangeQuat = new THREE.Quaternion().setFromRotationMatrix(flangeBasisMatrix);

    const flangeToWorld = (pF: Vec3): THREE.Vector3 =>
      origin
        .clone()
        .addScaledVector(xVec, pF[0])
        .addScaledVector(yVec, pF[1])
        .addScaledVector(zVec, pF[2]);

    if (showOverlays) {
      const flangeR = Math.max(0.032, Math.min(0.105, maxDim * 0.1));
      const flangeH = Math.max(0.012, flangeR * 0.28);

      const flangeAssembly = new THREE.Group();
      flangeAssembly.position.copy(origin);
      flangeAssembly.quaternion.copy(flangeQuat);

      // Machined dark-titanium ISO flange plate
      const diskGeom = new THREE.CylinderGeometry(flangeR, flangeR, flangeH, 40);
      diskGeom.rotateX(Math.PI / 2);
      diskGeom.translate(0, 0, -flangeH * 0.5);
      flangeAssembly.add(
        new THREE.Mesh(
          diskGeom,
          new THREE.MeshStandardMaterial({
            color: 0x1f242b,
            metalness: 0.8,
            roughness: 0.28,
          })
        )
      );

      // Crisp interface ring at z=0
      const rimGeom = new THREE.RingGeometry(flangeR * 0.96, flangeR * 1.07, 40);
      flangeAssembly.add(
        new THREE.Mesh(
          rimGeom,
          new THREE.MeshBasicMaterial({ color: 0x2563eb, side: THREE.DoubleSide })
        )
      );

      // Robot J6 wrist housing stub behind flange
      const neckGeom = new THREE.CylinderGeometry(
        flangeR * 0.58,
        flangeR * 0.68,
        flangeH * 2.1,
        28
      );
      neckGeom.rotateX(Math.PI / 2);
      neckGeom.translate(0, 0, -flangeH * 2.05);
      flangeAssembly.add(
        new THREE.Mesh(
          neckGeom,
          new THREE.MeshStandardMaterial({
            color: 0xea580c,
            metalness: 0.25,
            roughness: 0.42,
            transparent: true,
            opacity: 0.88,
          })
        )
      );

      // 6 ISO mounting bolts
      const pcd = flangeR * 0.72;
      for (let b = 0; b < 6; b++) {
        const ang = (b * Math.PI * 2) / 6;
        const boltGeom = new THREE.CylinderGeometry(
          flangeR * 0.075,
          flangeR * 0.075,
          flangeH * 1.08,
          12
        );
        boltGeom.rotateX(Math.PI / 2);
        boltGeom.translate(Math.cos(ang) * pcd, Math.sin(ang) * pcd, -flangeH * 0.5);
        flangeAssembly.add(
          new THREE.Mesh(
            boltGeom,
            new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.2 })
          )
        );
      }

      // Precision Tool0 Triad (Red X, Green Y, Cobalt +Z) — crisp technical proportions
      const axisLen = Math.max(0.06, Math.min(0.26, maxDim * 0.18));
      flangeAssembly.add(
        new THREE.ArrowHelper(
          new THREE.Vector3(1, 0, 0),
          new THREE.Vector3(),
          axisLen * 0.72,
          0xdc2626,
          axisLen * 0.15,
          axisLen * 0.075
        ),
        new THREE.ArrowHelper(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(),
          axisLen * 0.72,
          0x16a34a,
          axisLen * 0.15,
          axisLen * 0.075
        ),
        new THREE.ArrowHelper(
          new THREE.Vector3(0, 0, 1),
          new THREE.Vector3(),
          axisLen * 1.15,
          0x2563eb,
          axisLen * 0.16,
          axisLen * 0.08
        )
      );

      overlayGroup.add(flangeAssembly);

      // Combined Center of Gravity (CoG) Marker + Signal Vermilion Lever Vector
      const totalCogWorld = flangeToWorld(massProps.totalComFlangeM);
      const markerR = Math.max(0.008, Math.min(0.024, maxDim * 0.015));

      const cogSphere = new THREE.Mesh(
        new THREE.SphereGeometry(markerR, 24, 24),
        new THREE.MeshBasicMaterial({ color: 0xea580c, depthTest: false })
      );
      cogSphere.position.copy(totalCogWorld);
      cogSphere.renderOrder = 22;
      overlayGroup.add(cogSphere);

      const cogRing = new THREE.Mesh(
        new THREE.SphereGeometry(markerR * 1.7, 16, 16),
        new THREE.MeshBasicMaterial({
          color: 0xea580c,
          transparent: true,
          opacity: 0.22,
          depthTest: false,
        })
      );
      cogRing.position.copy(totalCogWorld);
      cogRing.renderOrder = 21;
      overlayGroup.add(cogRing);

      const leverGeom = new THREE.BufferGeometry().setFromPoints([origin, totalCogWorld]);
      const leverLine = new THREE.Line(
        leverGeom,
        new THREE.LineBasicMaterial({ color: 0xea580c, depthTest: false })
      );
      leverLine.renderOrder = 20;
      overlayGroup.add(leverLine);

      // EOAT-only CoG dot if workpiece shifts CoG
      const eoatCogWorld = flangeToWorld(massProps.eoatComFlangeM);
      if (eoatCogWorld.distanceTo(totalCogWorld) > markerR * 1.2) {
        const eoatSphere = new THREE.Mesh(
          new THREE.SphereGeometry(markerR * 0.6, 16, 16),
          new THREE.MeshBasicMaterial({ color: 0x2563eb, depthTest: false })
        );
        eoatSphere.position.copy(eoatCogWorld);
        eoatSphere.renderOrder = 20;
        overlayGroup.add(eoatSphere);
      }
    }

    // Workpiece Ghost Overlay
    if (showWorkpiece && workpiece.enabled && workpiece.massKg > 0) {
      const wpPosWorld = flangeToWorld([
        massProps.resolvedWorkpieceComMm[0] * 0.001,
        massProps.resolvedWorkpieceComMm[1] * 0.001,
        massProps.resolvedWorkpieceComMm[2] * 0.001,
      ]);

      let wpGeom: THREE.BufferGeometry;
      if (workpiece.shape === 'cylinder') {
        const r = Math.max(0.01, workpiece.dimensionsMm[0] * 0.0005);
        const h = Math.max(0.01, workpiece.dimensionsMm[2] * 0.001);
        wpGeom = new THREE.CylinderGeometry(r, r, h, 24);
        wpGeom.rotateX(Math.PI / 2);
      } else if (workpiece.shape === 'point') {
        wpGeom = new THREE.SphereGeometry(Math.max(0.014, maxDim * 0.028), 16, 16);
      } else {
        wpGeom = new THREE.BoxGeometry(
          Math.max(0.01, workpiece.dimensionsMm[0] * 0.001),
          Math.max(0.01, workpiece.dimensionsMm[1] * 0.001),
          Math.max(0.01, workpiece.dimensionsMm[2] * 0.001)
        );
      }

      const wpGroup = new THREE.Group();
      wpGroup.position.copy(wpPosWorld);
      wpGroup.quaternion.copy(flangeQuat);

      wpGroup.add(
        new THREE.Mesh(
          wpGeom,
          new THREE.MeshStandardMaterial({
            color: 0x059669,
            transparent: true,
            opacity: studioTheme === 'light' ? 0.11 : 0.16,
            depthWrite: false,
            roughness: 0.4,
          })
        ),
        new THREE.LineSegments(
          new THREE.EdgesGeometry(wpGeom),
          new THREE.LineBasicMaterial({
            color: studioTheme === 'light' ? 0x047857 : 0x34d399,
            transparent: true,
            opacity: 0.65,
          })
        )
      );
      overlayGroup.add(wpGroup);
    }
  }, [
    flangeFrame,
    massProps,
    workpiece,
    showOverlays,
    showWorkpiece,
    showBounds,
    studioTheme,
    model,
    unit,
  ]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!dragActive) setDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.currentTarget === e.target) setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onDropFile(file);
  };

  const isLight = studioTheme === 'light';
  const pillSurface = isLight
    ? 'border-[#d8dde6]/90 bg-white/88 text-[#374151] shadow-[0_2px_10px_rgba(15,23,42,0.06)]'
    : 'border-white/10 bg-[#141820]/88 text-slate-300 shadow-[0_2px_12px_rgba(0,0,0,0.35)]';

  return (
    <div
      className="relative flex h-[480px] w-full flex-col overflow-hidden lg:h-full"
      style={{
        background: isLight
          ? 'radial-gradient(circle at 50% 42%, #f4f6f9 0%, #e4e9f0 100%)'
          : 'radial-gradient(circle at 50% 42%, #191f28 0%, #0d1016 100%)',
      }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* 3D WebGL Canvas */}
      <div
        ref={mountRef}
        className={`h-full w-full ${
          pickFaceMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* Top-left Floating Tool Pill: Shading & Overlays */}
      <div className="pointer-events-auto absolute left-3.5 top-3.5 flex flex-wrap items-center gap-1.5">
        <div className={`flex items-center rounded-lg border p-0.5 backdrop-blur-md ${pillSurface}`}>
          {(
            [
              { id: 'solid', label: 'Shaded' },
              { id: 'xray', label: 'X-Ray' },
              { id: 'wireframe', label: 'Wire' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setDisplayMode(m.id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                displayMode === m.id
                  ? isLight
                    ? 'bg-[#111315] text-white'
                    : 'bg-white text-[#111315]'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className={`flex items-center gap-0.5 rounded-lg border p-0.5 backdrop-blur-md ${pillSurface}`}>
          <button
            type="button"
            onClick={() => setShowOverlays((v) => !v)}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
              showOverlays
                ? isLight
                  ? 'bg-[#eff6ff] text-[#1d4ed8]'
                  : 'bg-blue-500/20 text-blue-300'
                : 'opacity-55 hover:opacity-100'
            }`}
            title="Toggle J6 Flange & CoG Vector"
          >
            <Target className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">CoG</span>
          </button>

          <button
            type="button"
            onClick={() => setShowWorkpiece((v) => !v)}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
              showWorkpiece
                ? isLight
                  ? 'bg-[#ecfdf5] text-[#047857]'
                  : 'bg-emerald-500/20 text-emerald-300'
                : 'opacity-55 hover:opacity-100'
            }`}
            title="Toggle Workpiece Ghost"
          >
            <Box className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Part</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBounds((v) => !v)}
            className={`rounded-md p-1 transition ${
              showBounds ? 'opacity-100' : 'opacity-50 hover:opacity-100'
            }`}
            title="Toggle Bounding Box"
          >
            <Grid3X3 className="h-3.5 w-3.5" />
          </button>

          <div className={`mx-0.5 h-3.5 w-px ${isLight ? 'bg-[#e5e7eb]' : 'bg-white/10'}`} />

          <button
            type="button"
            onClick={() => setStudioTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            className="rounded-md p-1 opacity-70 transition hover:opacity-100"
            title={`Switch to ${isLight ? 'Dark' : 'Light'} CAD Studio`}
          >
            {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Top-right Floating Tool Pill: Pick Face & Camera */}
      <div className="pointer-events-auto absolute right-3.5 top-3.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onTogglePickFace(!pickFaceMode)}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur-md transition ${
            pickFaceMode
              ? 'border-[#ea580c] bg-[#ea580c] text-white shadow-[0_4px_14px_rgba(234,88,12,0.35)]'
              : pillSurface + ' hover:border-[#ea580c]/50'
          }`}
          title="Click any face on the 3D EOAT model to align the ISO J6 Robot Flange"
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span>{pickFaceMode ? 'Click Mount Face' : 'Pick Flange'}</span>
        </button>

        <div
          className={`hidden items-center rounded-lg border p-0.5 backdrop-blur-md xl:flex ${pillSurface}`}
        >
          {(['iso', 'front', 'side', 'top'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => fitCameraToCad(v)}
              className="rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-wide opacity-70 transition hover:opacity-100"
            >
              {v}
            </button>
          ))}
          <button
            type="button"
            onClick={() => fitCameraToCad('iso')}
            className="rounded-md p-1 opacity-70 transition hover:opacity-100"
            title="Reset Camera Fit"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => fitCameraToCad('iso')}
          className={`flex items-center rounded-lg border p-1.5 backdrop-blur-md transition xl:hidden ${pillSurface}`}
          title="Fit CAD to View"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Interactive Pick Face Prompt */}
      {pickFaceMode && (
        <div className="pointer-events-none absolute left-1/2 top-14 -translate-x-1/2 rounded-full bg-[#111315] px-4 py-1.5 text-[11.5px] font-medium text-white shadow-lg">
          Click the flat robot mounting plate on your EOAT to snap the J6 flange
        </div>
      )}

      {/* Bottom Floating CAD Telemetry Island */}
      <div className="pointer-events-auto absolute bottom-3.5 left-1/2 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-3 rounded-xl border px-3.5 py-2 backdrop-blur-md transition sm:gap-4"
        style={{
          backgroundColor: isLight ? 'rgba(255,255,255,0.90)' : 'rgba(18,22,29,0.90)',
          borderColor: isLight ? 'rgba(216,221,230,0.95)' : 'rgba(255,255,255,0.10)',
          boxShadow: isLight
            ? '0 4px 20px rgba(15,23,42,0.08)'
            : '0 6px 24px rgba(0,0,0,0.45)',
        }}
      >
        <div className="whitespace-nowrap">
          <div className={`text-[9.5px] font-medium uppercase tracking-wider ${isLight ? 'text-[#6b7280]' : 'text-slate-400'}`}>
            Payload
          </div>
          <div className={`font-mono text-[13px] font-semibold ${isLight ? 'text-[#111315]' : 'text-white'}`}>
            {massProps.totalMassKg.toFixed(1)} <span className="text-[10.5px] font-normal opacity-60">kg</span>
          </div>
        </div>

        <div className={`h-6 w-px ${isLight ? 'bg-[#e5e7eb]' : 'bg-white/10'}`} />

        <div className="whitespace-nowrap">
          <div className={`text-[9.5px] font-medium uppercase tracking-wider ${isLight ? 'text-[#6b7280]' : 'text-slate-400'}`}>
            CoG L<sub>z</sub> / L<sub>r</sub>
          </div>
          <div className={`font-mono text-[13px] font-semibold ${isLight ? 'text-[#111315]' : 'text-white'}`}>
            {massProps.cogLzMm.toFixed(0)}
            <span className="mx-1 opacity-40">/</span>
            {massProps.cogLrMm.toFixed(0)}{' '}
            <span className="text-[10.5px] font-normal opacity-60">mm</span>
          </div>
        </div>

        <div className={`hidden h-6 w-px sm:block ${isLight ? 'bg-[#e5e7eb]' : 'bg-white/10'}`} />

        <div className="hidden whitespace-nowrap sm:block">
          <div className={`text-[9.5px] font-medium uppercase tracking-wider ${isLight ? 'text-[#6b7280]' : 'text-slate-400'}`}>
            J6 Inertia I<sub>zz</sub>
          </div>
          <div className={`font-mono text-[13px] font-semibold ${isLight ? 'text-[#111315]' : 'text-white'}`}>
            {massProps.totalInertiaFlange.izz.toFixed(2)}{' '}
            <span className="text-[10.5px] font-normal opacity-60">kg·m²</span>
          </div>
        </div>

        <div className={`hidden h-6 w-px xl:block ${isLight ? 'bg-[#e5e7eb]' : 'bg-white/10'}`} />

        <div className="hidden whitespace-nowrap xl:block">
          <div className={`text-[9.5px] font-medium uppercase tracking-wider ${isLight ? 'text-[#6b7280]' : 'text-slate-400'}`}>
            Envelope
          </div>
          <div className={`font-mono text-[12px] font-medium ${isLight ? 'text-[#374151]' : 'text-slate-300'}`}>
            {massProps.flangeBoundsMm.size.map((v) => Math.round(v)).join('×')} mm
          </div>
        </div>

        <div className={`h-6 w-px ${isLight ? 'bg-[#e5e7eb]' : 'bg-white/10'}`} />

        <button
          type="button"
          onClick={onOpenPhysicsAudit}
          className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
            isLight
              ? 'bg-[#f3f4f6] text-[#111315] hover:bg-[#e5e7eb]'
              : 'bg-white/10 text-white hover:bg-white/18'
          }`}
          title="Inspect full 3x3 inertia tensor & parallel-axis math"
        >
          <Calculator className="h-3.5 w-3.5 text-[#ea580c]" />
          <span className="hidden sm:inline">3×3 Tensor</span>
        </button>
      </div>

      {/* Subtle Drag-and-Drop Curtain */}
      {dragActive && (
        <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#ea580c] bg-white/92 backdrop-blur-md">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#fff7ed] text-[#ea580c]">
            <Upload className="h-6 w-6" />
          </div>
          <p className="mt-3 font-display text-base font-semibold text-[#111315]">
            Drop CAD Assembly to Size Robot
          </p>
          <p className="mt-1 font-mono text-[11.5px] text-[#6b7280]">
            .STEP · .STP · .IGES · .IGS · .STL · .OBJ · .3MF · .GLB
          </p>
        </div>
      )}

      {/* OpenCASCADE Loading State */}
      {isLoading && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/85 backdrop-blur-md">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#111315] border-t-transparent" />
          <p className="mt-3 font-display text-sm font-semibold text-[#111315]">
            Tessellating CAD B-Rep Geometry
          </p>
          <p className="mt-1 text-xs text-[#6b7280]">
            Running OpenCASCADE WASM locally in Web Worker…
          </p>
        </div>
      )}

      {/* Parse Error Toast */}
      {errorMessage && (
        <div className="absolute bottom-20 left-4 right-4 z-20 mx-auto max-w-lg rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800 shadow-lg">
          {errorMessage}
        </div>
      )}
    </div>
  );
};
