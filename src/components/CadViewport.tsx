import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Activity,
  Bot,
  Box,
  Calculator,
  Crosshair,
  Globe,
  Maximize2,
  Pause,
  Play,
  Target,
  Upload,
} from 'lucide-react';
import { DEFAULT_MATERIAL_ID, MATERIAL_BY_ID } from '../data/materials';
import {
  createFlangeFrameFromFaceHit,
  resolveEffectiveFlange,
  UNIT_TO_METERS,
} from '../engine/massProperties';
import {
  buildArticulatedRobotRig,
  type ArticulatedRobotRig,
} from '../engine/robotVisualizer';
import type {
  AssemblyMassProperties,
  CadUnit,
  FlangeFrame,
  LoadedCadModel,
  RobotEvaluation,
  Vec3,
  WorkpieceConfig,
} from '../types/cad';
import { DoomStatusFace } from './DoomStatusFace';

type DisplayMode = 'solid' | 'xray' | 'wireframe';
export type ViewportStageMode = 'robot' | 'eoat';

interface CadViewportProps {
  model: LoadedCadModel;
  unit: CadUnit;
  flangeFrame: FlangeFrame;
  workpiece: WorkpieceConfig;
  massProps: AssemblyMassProperties;
  activeEval: RobotEvaluation | null;
  highlightedPartId: string | null;
  pickFaceMode: boolean;
  isLoading: boolean;
  errorMessage: string | null;
  onTogglePickFace: (enabled: boolean) => void;
  onPickFlangeFrame: (frame: FlangeFrame) => void;
  onHoverPart: (partId: string | null) => void;
  onDropFile: (file: File) => void;
  onOpenPhysicsAudit: () => void;
}

function makeMaterialStyle(
  materialId: string,
  cadColor: [number, number, number],
  displayMode: DisplayMode,
  included: boolean,
  highlighted: boolean
): THREE.MeshStandardMaterial {
  const matSpec = MATERIAL_BY_ID[materialId] ?? MATERIAL_BY_ID[DEFAULT_MATERIAL_ID];
  const isMetal = matSpec.category === 'metal';
  const isAssembly = matSpec.category === 'assembly';

  const color = new THREE.Color(cadColor[0], cadColor[1], cadColor[2]);
  if (!included) {
    color.setHex(0x4a4d52);
  }

  const emissive = highlighted ? new THREE.Color(0xe8261a) : new THREE.Color(0x000000);
  const emissiveIntensity = highlighted ? 0.55 : 0;

  if (displayMode === 'wireframe') {
    return new THREE.MeshStandardMaterial({
      color: highlighted ? 0xff4233 : included ? 0x36e636 : 0x5c6370,
      wireframe: true,
      roughness: 0.6,
      metalness: 0.1,
    });
  }

  if (displayMode === 'xray') {
    return new THREE.MeshStandardMaterial({
      color: included ? color : 0x5c6370,
      emissive,
      emissiveIntensity,
      roughness: 0.3,
      metalness: isMetal ? 0.6 : 0.18,
      transparent: true,
      opacity: highlighted ? 0.72 : included ? 0.32 : 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity,
    roughness: isMetal ? 0.28 : isAssembly ? 0.36 : 0.58,
    metalness: isMetal ? 0.74 : isAssembly ? 0.48 : 0.1,
    envMapIntensity: isMetal ? 1.15 : 0.82,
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
  activeEval,
  highlightedPartId,
  pickFaceMode,
  isLoading,
  errorMessage,
  onTogglePickFace,
  onPickFlangeFrame,
  onHoverPart,
  onDropFile,
  onOpenPhysicsAudit,
}) => {
  const activeRobot = activeEval?.robot ?? null;

  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rootStageRef = useRef<THREE.Group | null>(null);
  const robotGroupRef = useRef<THREE.Group | null>(null);
  const eoatMountGroupRef = useRef<THREE.Group | null>(null);
  const cadGroupRef = useRef<THREE.Group | null>(null);
  const overlayGroupRef = useRef<THREE.Group | null>(null);
  const floorGroupRef = useRef<THREE.Group | null>(null);
  const hoverMarkerRef = useRef<THREE.Group | null>(null);
  const robotRigRef = useRef<ArticulatedRobotRig | null>(null);
  const pickMeshesRef = useRef<THREE.Mesh[]>([]);
  const meshPartMapRef = useRef<Map<THREE.Object3D, { partId: string; name: string }>>(
    new Map()
  );
  const partMaterialMapRef = useRef<Map<string, THREE.MeshStandardMaterial>>(new Map());

  const [stageMode, setStageMode] = useState<ViewportStageMode>('robot');
  const [animateWrist, setAnimateWrist] = useState(false);
  const [showReachDome, setShowReachDome] = useState(false);
  const [showInertiaEllipsoid, setShowInertiaEllipsoid] = useState(false);
  const [displayMode, setDisplayMode] = useState<DisplayMode>('solid');
  const [crtOverlay, setCrtOverlay] = useState(false);
  const [showOverlays, setShowOverlays] = useState(true);
  const [showWorkpiece, setShowWorkpiece] = useState(true);
  const [dragActive, setDragActive] = useState(false);
  const [hoveredPartLabel, setHoveredPartLabel] = useState<{
    name: string;
    material: string;
    massKg: number;
  } | null>(null);

  const pickFaceModeRef = useRef(pickFaceMode);
  const stageModeRef = useRef(stageMode);
  const animateWristRef = useRef(animateWrist);
  const showReachDomeRef = useRef(showReachDome);
  const onPickFlangeFrameRef = useRef(onPickFlangeFrame);
  const onTogglePickFaceRef = useRef(onTogglePickFace);
  const onHoverPartRef = useRef(onHoverPart);
  const massPropsRef = useRef(massProps);
  const modelRef = useRef(model);

  pickFaceModeRef.current = pickFaceMode;
  stageModeRef.current = stageMode;
  animateWristRef.current = animateWrist;
  showReachDomeRef.current = showReachDome;
  onPickFlangeFrameRef.current = onPickFlangeFrame;
  onTogglePickFaceRef.current = onTogglePickFace;
  onHoverPartRef.current = onHoverPart;
  massPropsRef.current = massProps;
  modelRef.current = model;

  useEffect(() => {
    if (pickFaceMode && stageMode === 'robot') {
      setStageMode('eoat');
      setAnimateWrist(false);
    }
  }, [pickFaceMode, stageMode]);

  const fitCameraToStage = useCallback(
    (view: 'iso' | 'front' | 'side' | 'top' = 'iso', overrideMode?: ViewportStageMode) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const cadGroup = cadGroupRef.current;
      const robotGroup = robotGroupRef.current;
      if (!camera || !controls || !cadGroup) return;

      const mode = overrideMode ?? stageModeRef.current;
      const targetObj =
        mode === 'robot' && robotGroup && robotGroup.children.length > 0
          ? rootStageRef.current!
          : cadGroup;

      targetObj.updateMatrixWorld(true);
      const box = new THREE.Box3();
      targetObj.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.visible) {
          if (obj.name === 'ReachEnvelopeSphere' && !showReachDomeRef.current) return;
          box.expandByObject(obj);
        }
      });
      if (box.isEmpty()) return;

      const center = new THREE.Vector3();
      const sphere = new THREE.Sphere();
      box.getCenter(center);
      box.getBoundingSphere(sphere);

      const radius = Math.max(sphere.radius, 0.08);
      const vFovRad = THREE.MathUtils.degToRad(camera.fov);
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * Math.max(0.5, camera.aspect));
      const limitingFov = Math.min(vFovRad, hFovRad);
      const dist = (radius / Math.sin(limitingFov / 2)) * (mode === 'robot' ? 1.08 : 1.16);

      const dir = new THREE.Vector3();
      if (view === 'iso') {
        if (mode === 'robot') dir.set(0.76, -1.16, 0.36);
        else dir.set(0.82, -1.08, 0.72);
      } else if (view === 'front') dir.set(0, -1, 0.1);
      else if (view === 'side') dir.set(1, 0, 0.1);
      else dir.set(0, -0.02, 1);

      dir.normalize();
      camera.position.copy(center).addScaledVector(dir, dist);
      camera.near = Math.max(0.002, radius * 0.008);
      camera.far = Math.max(60, radius * 140);
      camera.updateProjectionMatrix();
      controls.target.copy(center);
      controls.update();
    },
    []
  );

  // Initialize Three.js Phobos Hangar Bunker Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.005, 120);
    camera.up.set(0, 0, 1);
    camera.position.set(2.8, -3.5, 1.8);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.screenSpacePanning = true;
    controlsRef.current = controls;

    // 1997 Phobos Bunker Lighting: harsh industrial overhead tungsten + Mars blood-red rim + subtle nukage bounce
    const hemi = new THREE.HemisphereLight(0xffe8cc, 0x1a1514, 0.55);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff0d6, 1.6);
    keyLight.position.set(4.5, -5.0, 8.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.radius = 2.5;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x88b4cc, 0.45);
    fillLight.position.set(-4.5, 3.0, 3.0);
    scene.add(fillLight);

    const marsRimLight = new THREE.DirectionalLight(0xe8261a, 0.72);
    marsRimLight.position.set(-2.5, 4.5, 1.0);
    scene.add(marsRimLight);

    const rootStage = new THREE.Group();
    const robotGroup = new THREE.Group();
    const eoatMountGroup = new THREE.Group();
    const cadGroup = new THREE.Group();
    const overlayGroup = new THREE.Group();
    const floorGroup = new THREE.Group();

    eoatMountGroup.add(cadGroup, overlayGroup);
    rootStage.add(robotGroup, eoatMountGroup);
    scene.add(rootStage, floorGroup);

    const hoverMarker = new THREE.Group();
    hoverMarker.visible = false;
    hoverMarker.add(
      new THREE.Mesh(
        new THREE.RingGeometry(0.022, 0.034, 8),
        new THREE.MeshBasicMaterial({
          color: 0xe8261a,
          side: THREE.DoubleSide,
          depthTest: false,
        })
      ),
      new THREE.ArrowHelper(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 0, 0),
        0.085,
        0xffd452,
        0.022,
        0.013
      )
    );
    scene.add(hoverMarker);

    rootStageRef.current = rootStage;
    robotGroupRef.current = robotGroup;
    eoatMountGroupRef.current = eoatMountGroup;
    cadGroupRef.current = cadGroup;
    overlayGroupRef.current = overlayGroup;
    floorGroupRef.current = floorGroup;
    hoverMarkerRef.current = hoverMarker;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverPartId: string | null = null;

    const getHit = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickMeshesRef.current, false);
      return hits[0] ?? null;
    };

    const handlePointerMove = (ev: PointerEvent) => {
      const hit = getHit(ev);

      if (pickFaceModeRef.current) {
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
        return;
      }

      hoverMarker.visible = false;

      const info = hit ? meshPartMapRef.current.get(hit.object) : undefined;
      const nextId = info?.partId ?? null;
      if (nextId !== lastHoverPartId) {
        lastHoverPartId = nextId;
        onHoverPartRef.current(nextId);
        if (nextId) {
          const part = modelRef.current.parts.find((p) => p.id === nextId);
          const summary = massPropsRef.current.partSummaries.find((s) => s.partId === nextId);
          const mat = part ? MATERIAL_BY_ID[part.materialId] : undefined;
          setHoveredPartLabel({
            name: part?.name ?? info!.name,
            material: mat?.shortName ?? 'Aluminum',
            massKg: summary?.massKg ?? 0,
          });
        } else {
          setHoveredPartLabel(null);
        }
      }
    };

    const handlePointerLeave = () => {
      hoverMarker.visible = false;
      if (lastHoverPartId !== null) {
        lastHoverPartId = null;
        onHoverPartRef.current(null);
        setHoveredPartLabel(null);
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
        const cadGrp = cadGroupRef.current!;
        cadGrp.updateMatrixWorld(true);
        const invMat = cadGrp.matrixWorld.clone().invert();
        const localPt = hit.point.clone().applyMatrix4(invMat);
        const worldNormal = hit.face.normal
          .clone()
          .transformDirection(hit.object.matrixWorld)
          .normalize();
        const normalMat = new THREE.Matrix3().getNormalMatrix(invMat);
        const localNormal = worldNormal.clone().applyMatrix3(normalMat).normalize();

        const hitPt: Vec3 = [localPt.x, localPt.y, localPt.z];
        const normalVec: Vec3 = [localNormal.x, localNormal.y, localNormal.z];
        onPickFlangeFrameRef.current(createFlangeFrameFromFaceHit(hitPt, normalVec));
        onTogglePickFaceRef.current(false);
        hoverMarker.visible = false;
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);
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
    const clock = new THREE.Clock();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      if (stageModeRef.current === 'robot' && robotRigRef.current) {
        if (animateWristRef.current) {
          const j1 = Math.sin(t * 0.55) * 0.38;
          const j2 = 0.22 + Math.sin(t * 0.85) * 0.08;
          const j3 = -0.2 - Math.sin(t * 0.85) * 0.08;
          const j4 = Math.sin(t * 0.7) * 0.16;
          const j5 = Math.PI / 2 - 0.02 + Math.sin(t * 1.15) * 0.32;
          const j6 = Math.PI / 2 + Math.sin(t * 0.9) * 0.65;
          robotRigRef.current.setJointAngles(j1, j2, j3, j4, j5, j6);
        } else {
          robotRigRef.current.setJointAngles(0, 0.22, -0.2, 0, Math.PI / 2 - 0.02, Math.PI / 2);
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
      lastFitKeyRef.current = '';
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const lastFitKeyRef = useRef<string>('');

  // Build / swap scale-accurate Articulated Robot Rig
  useEffect(() => {
    const robotGroup = robotGroupRef.current;
    const eoatMountGroup = eoatMountGroupRef.current;
    const rootStage = rootStageRef.current;
    if (!robotGroup || !eoatMountGroup || !rootStage) return;

    rootStage.add(eoatMountGroup);
    eoatMountGroup.position.set(0, 0, 0);
    eoatMountGroup.quaternion.identity();

    disposeObjectTree(robotGroup);
    robotGroup.clear();
    robotRigRef.current = null;

    if (stageMode === 'robot' && activeRobot) {
      const rig = buildArticulatedRobotRig(activeRobot);
      rig.reachSphere.visible = showReachDome;
      robotGroup.add(rig.root);
      robotRigRef.current = rig;

      const flange = resolveEffectiveFlange(flangeFrame);
      const origin = new THREE.Vector3(...flange.originM);
      const xVec = new THREE.Vector3(...flange.xAxis);
      const yVec = new THREE.Vector3(...flange.yAxis);
      const zVec = new THREE.Vector3(...flange.zAxis);

      const mFlange = new THREE.Matrix4().makeBasis(xVec, yVec, zVec);
      mFlange.setPosition(origin);
      const mInv = mFlange.clone().invert();

      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scl = new THREE.Vector3();
      mInv.decompose(pos, quat, scl);

      eoatMountGroup.position.copy(pos);
      eoatMountGroup.quaternion.copy(quat);
      rig.flangeMount.add(eoatMountGroup);
    }
  }, [activeRobot, stageMode, flangeFrame, showReachDome]);

  useEffect(() => {
    if (robotRigRef.current) {
      robotRigRef.current.reachSphere.visible = showReachDome;
    }
  }, [showReachDome]);

  // Rebuild CAD Geometry meshes
  useEffect(() => {
    const cadGroup = cadGroupRef.current;
    if (!cadGroup) return;

    disposeObjectTree(cadGroup);
    cadGroup.clear();
    pickMeshesRef.current = [];
    meshPartMapRef.current.clear();
    partMaterialMapRef.current.clear();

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
        highlightedPartId === part.id
      );
      const mesh = new THREE.Mesh(geom, material);
      mesh.name = part.name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      cadGroup.add(mesh);

      partMaterialMapRef.current.set(part.id, material);
      if (part.included) {
        pickMeshesRef.current.push(mesh);
        meshPartMapRef.current.set(mesh, { partId: part.id, name: part.name });
      }

      if (displayMode === 'solid' && part.included && part.triangleCount < 60000) {
        const edgeGeom = new THREE.EdgesGeometry(geom, 28);
        const edgeMat = new THREE.LineBasicMaterial({
          color: 0x090a0c,
          transparent: true,
          opacity: 0.52,
        });
        cadGroup.add(new THREE.LineSegments(edgeGeom, edgeMat));
      }
    }
  }, [model, unit, displayMode]);

  useEffect(() => {
    for (const [partId, mat] of partMaterialMapRef.current.entries()) {
      const active = partId === highlightedPartId;
      mat.emissive.setHex(active ? 0xe8261a : 0x000000);
      mat.emissiveIntensity = active ? 0.55 : 0;
    }
  }, [highlightedPartId]);

  // Rebuild engineering overlays & Phobos iron grate deck
  useEffect(() => {
    const overlayGroup = overlayGroupRef.current;
    const floorGroup = floorGroupRef.current;
    const cadGroup = cadGroupRef.current;
    if (!overlayGroup || !floorGroup || !cadGroup) return;

    disposeObjectTree(overlayGroup);
    overlayGroup.clear();
    disposeObjectTree(floorGroup);
    floorGroup.clear();

    const cadBox = new THREE.Box3().setFromObject(cadGroup);
    const cadSize = new THREE.Vector3();
    const cadCenter = new THREE.Vector3();
    cadBox.getSize(cadSize);
    cadBox.getCenter(cadCenter);
    const maxDim = Math.max(cadSize.x, cadSize.y, cadSize.z, 0.15);

    const reachM = activeRobot ? activeRobot.reachMm * 0.001 : 2.0;
    const floorZ = stageMode === 'robot' ? 0 : cadBox.min.z - maxDim * 0.16;
    const gridSize =
      stageMode === 'robot'
        ? Math.max(4.4, Math.ceil(reachM * 2.5))
        : Math.max(0.8, Math.ceil(maxDim * 2.4 * 5) / 5);

    // Classic Phobos Bunker Industrial Rust/Iron Floor Grid
    const grid = new THREE.GridHelper(
      gridSize,
      stageMode === 'robot' ? 24 : 20,
      0x5c3628,
      0x292524
    );
    grid.rotation.x = Math.PI / 2;
    grid.position.set(
      stageMode === 'robot' ? 0 : cadCenter.x,
      stageMode === 'robot' ? 0 : cadCenter.y,
      floorZ
    );
    floorGroup.add(grid);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(gridSize * 1.4, gridSize * 1.4),
      new THREE.ShadowMaterial({ opacity: 0.58 })
    );
    shadowPlane.position.set(
      stageMode === 'robot' ? 0 : cadCenter.x,
      stageMode === 'robot' ? 0 : cadCenter.y,
      floorZ + 0.001
    );
    shadowPlane.receiveShadow = true;
    floorGroup.add(shadowPlane);

    const flange = resolveEffectiveFlange(flangeFrame);
    const origin = new THREE.Vector3(...flange.originM);
    const xVec = new THREE.Vector3(...flange.xAxis);
    const yVec = new THREE.Vector3(...flange.yAxis);
    const zVec = new THREE.Vector3(...flange.zAxis);

    const flangeBasisMatrix = new THREE.Matrix4().makeBasis(xVec, yVec, zVec);
    const flangeQuat = new THREE.Quaternion().setFromRotationMatrix(flangeBasisMatrix);

    const flangeToCad = (pF: Vec3): THREE.Vector3 =>
      origin
        .clone()
        .addScaledVector(xVec, pF[0])
        .addScaledVector(yVec, pF[1])
        .addScaledVector(zVec, pF[2]);

    if (showOverlays) {
      if (stageMode === 'eoat') {
        const flangeR = Math.max(0.032, Math.min(0.105, maxDim * 0.1));
        const flangeH = Math.max(0.012, flangeR * 0.28);

        const flangeAssembly = new THREE.Group();
        flangeAssembly.position.copy(origin);
        flangeAssembly.quaternion.copy(flangeQuat);

        const diskGeom = new THREE.CylinderGeometry(flangeR, flangeR, flangeH, 32);
        diskGeom.rotateX(Math.PI / 2);
        diskGeom.translate(0, 0, -flangeH * 0.5);
        flangeAssembly.add(
          new THREE.Mesh(
            diskGeom,
            new THREE.MeshStandardMaterial({ color: 0x2c2f34, metalness: 0.8, roughness: 0.26 })
          )
        );

        const rimGeom = new THREE.RingGeometry(flangeR * 0.96, flangeR * 1.07, 32);
        flangeAssembly.add(
          new THREE.Mesh(
            rimGeom,
            new THREE.MeshBasicMaterial({ color: 0xe6ad20, side: THREE.DoubleSide })
          )
        );

        const neckGeom = new THREE.CylinderGeometry(
          flangeR * 0.58,
          flangeR * 0.68,
          flangeH * 2.1,
          24
        );
        neckGeom.rotateX(Math.PI / 2);
        neckGeom.translate(0, 0, -flangeH * 2.05);
        flangeAssembly.add(
          new THREE.Mesh(
            neckGeom,
            new THREE.MeshStandardMaterial({ color: 0xb81e14, metalness: 0.3, roughness: 0.42 })
          )
        );

        const axisLen = Math.max(0.06, Math.min(0.24, maxDim * 0.18));
        flangeAssembly.add(
          new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), axisLen * 0.72, 0xe8261a, axisLen * 0.15, axisLen * 0.075),
          new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), axisLen * 0.72, 0x36e636, axisLen * 0.15, axisLen * 0.075),
          new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), axisLen * 1.15, 0xffd452, axisLen * 0.16, axisLen * 0.08)
        );
        overlayGroup.add(flangeAssembly);
      }

      // Combined Center of Gravity (CoG) Marker + Blood-Red Lever Vector
      const totalCogCad = flangeToCad(massProps.totalComFlangeM);
      const markerR = Math.max(0.009, Math.min(0.028, maxDim * 0.017));

      const cogSphere = new THREE.Mesh(
        new THREE.SphereGeometry(markerR, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0xe8261a, depthTest: false })
      );
      cogSphere.position.copy(totalCogCad);
      cogSphere.renderOrder = 22;
      overlayGroup.add(cogSphere);

      const cogRing = new THREE.Mesh(
        new THREE.SphereGeometry(markerR * 1.85, 12, 12),
        new THREE.MeshBasicMaterial({
          color: 0xffd452,
          wireframe: true,
          transparent: true,
          opacity: 0.5,
          depthTest: false,
        })
      );
      cogRing.position.copy(totalCogCad);
      cogRing.renderOrder = 21;
      overlayGroup.add(cogRing);

      const leverLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([origin, totalCogCad]),
        new THREE.LineBasicMaterial({ color: 0xe8261a, depthTest: false })
      );
      leverLine.renderOrder = 20;
      overlayGroup.add(leverLine);

      if (showInertiaEllipsoid && massProps.totalMassKg > 1e-4) {
        const m = massProps.totalMassKg;
        const rx = Math.max(0.02, Math.sqrt(Math.max(0, massProps.totalInertiaCom.ixx) / m) * 1.5);
        const ry = Math.max(0.02, Math.sqrt(Math.max(0, massProps.totalInertiaCom.iyy) / m) * 1.5);
        const rz = Math.max(0.02, Math.sqrt(Math.max(0, massProps.totalInertiaCom.izz) / m) * 1.5);

        const ellGroup = new THREE.Group();
        ellGroup.position.copy(totalCogCad);
        ellGroup.quaternion.copy(flangeQuat);
        ellGroup.scale.set(ry, rx, rz);

        ellGroup.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(1, 20, 14),
            new THREE.MeshBasicMaterial({
              color: 0xffd452,
              wireframe: true,
              transparent: true,
              opacity: 0.36,
              depthWrite: false,
            })
          )
        );
        overlayGroup.add(ellGroup);
      }
    }

    // Nukage-Green Workpiece Ghost
    if (showWorkpiece && workpiece.enabled && workpiece.massKg > 0) {
      const wpPosCad = flangeToCad([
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
      wpGroup.position.copy(wpPosCad);
      wpGroup.quaternion.copy(flangeQuat);

      wpGroup.add(
        new THREE.Mesh(
          wpGeom,
          new THREE.MeshStandardMaterial({
            color: 0x36e636,
            transparent: true,
            opacity: 0.14,
            depthWrite: false,
            roughness: 0.4,
          })
        ),
        new THREE.LineSegments(
          new THREE.EdgesGeometry(wpGeom),
          new THREE.LineBasicMaterial({
            color: 0x36e636,
            transparent: true,
            opacity: 0.78,
          })
        )
      );
      overlayGroup.add(wpGroup);
    }

    const fitKey = `${model.id}|${unit}|${stageMode}|${stageMode === 'robot' ? activeRobot?.id ?? 'none' : 'eoat'}`;
    if (lastFitKeyRef.current !== fitKey) {
      lastFitKeyRef.current = fitKey;
      fitCameraToStage('iso', stageMode);
    }
  }, [
    flangeFrame,
    massProps,
    workpiece,
    activeRobot,
    stageMode,
    showOverlays,
    showWorkpiece,
    showInertiaEllipsoid,
    model,
    unit,
    fitCameraToStage,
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

  const peakPct = activeEval?.maxUtilizationPct ?? 0;
  const passedAll = activeEval?.passedAll ?? false;

  return (
    <div
      className="flex h-[560px] w-full flex-col overflow-hidden bg-[#0e0b0a] lg:h-full"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Top 1997 UAC Hangar Bay Viewport Control Strip */}
      <div className="doom-steel-dark flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#0d0e0f] px-2.5 py-1.5">
        {/* Left switches */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={!activeRobot}
            onClick={() => setStageMode('robot')}
            className={`flex items-center gap-1 px-2 py-1 font-pixel text-[9px] uppercase disabled:opacity-40 ${
              stageMode === 'robot' ? 'doom-btn-blood' : 'doom-btn'
            }`}
          >
            <Bot className="h-3 w-3" />
            <span>ROBOT BAY</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStageMode('eoat');
              setAnimateWrist(false);
            }}
            className={`flex items-center gap-1 px-2 py-1 font-pixel text-[9px] uppercase ${
              stageMode === 'eoat' ? 'doom-btn-blood' : 'doom-btn'
            }`}
          >
            <Box className="h-3 w-3" />
            <span>EOAT CAD</span>
          </button>

          {stageMode === 'robot' && activeRobot && (
            <>
              <div className="mx-0.5 h-5 w-[2px] border-l border-[#0e0f10] border-r border-[#494d54]" />
              <button
                type="button"
                onClick={() => setAnimateWrist((v) => !v)}
                className={`flex items-center gap-1 px-2 py-1 font-pixel text-[9px] uppercase ${
                  animateWrist ? 'doom-btn-brass' : 'doom-btn'
                }`}
              >
                {animateWrist ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span>{animateWrist ? 'HALT' : 'CYCLE'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowReachDome((v) => !v)}
                className={`flex items-center gap-1 px-2 py-1 font-pixel text-[9px] uppercase ${
                  showReachDome ? 'doom-btn-active' : 'doom-btn'
                }`}
                title="Toggle spherical reach envelope"
              >
                <Globe className="h-3 w-3" />
                <span>REACH</span>
              </button>
            </>
          )}

          {stageMode === 'eoat' && (
            <>
              <div className="mx-0.5 h-5 w-[2px] border-l border-[#0e0f10] border-r border-[#494d54]" />
              {(['solid', 'xray', 'wireframe'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDisplayMode(m)}
                  className={`px-2 py-1 font-pixel text-[8.5px] uppercase ${
                    displayMode === m ? 'doom-btn-active' : 'doom-btn'
                  }`}
                >
                  {m === 'wireframe' ? 'WIRE' : m === 'xray' ? 'XRAY' : 'SOLID'}
                </button>
              ))}
            </>
          )}
        </div>

        {/* Right switches */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowOverlays((v) => !v)}
            className={`p-1.5 ${showOverlays ? 'doom-btn-active' : 'doom-btn'}`}
            title="Toggle CoG Vector & Flange"
          >
            <Target className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setShowInertiaEllipsoid((v) => !v)}
            className={`p-1.5 ${showInertiaEllipsoid ? 'doom-btn-active' : 'doom-btn'}`}
            title="Toggle 3D Inertia Ellipsoid"
          >
            <Activity className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setShowWorkpiece((v) => !v)}
            className={`p-1.5 ${showWorkpiece ? 'doom-btn-active' : 'doom-btn'}`}
            title="Toggle Workpiece Ghost"
          >
            <Box className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setCrtOverlay((v) => !v)}
            className={`px-2 py-1 font-pixel text-[8.5px] uppercase ${
              crtOverlay ? 'doom-btn-active' : 'doom-btn'
            }`}
            title="Toggle 1997 CRT Scanline Filter"
          >
            CRT
          </button>
          <button
            type="button"
            onClick={() => fitCameraToStage('iso')}
            className="doom-btn p-1.5"
            title="Reset Camera Fit"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => onTogglePickFace(!pickFaceMode)}
            className={`flex items-center gap-1 px-2 py-1 font-pixel text-[9px] uppercase ${
              pickFaceMode ? 'doom-btn-blood' : 'doom-btn-brass'
            }`}
          >
            <Crosshair className="h-3 w-3" />
            <span className="hidden sm:inline">{pickFaceMode ? 'PICKING' : 'PICK FACE'}</span>
          </button>
        </div>
      </div>

      {/* Main 3D Phobos Bunker Canvas */}
      <div
        className="relative flex-1 overflow-hidden"
        style={{
          background:
            'radial-gradient(ellipse at 50% 44%, #211613 0%, #141111 54%, #090808 100%)',
        }}
      >
        <div
          ref={mountRef}
          className={`h-full w-full ${
            pickFaceMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
          }`}
        />

        {crtOverlay && (
          <div className="crt-scanlines pointer-events-none absolute inset-0 z-10 opacity-70" />
        )}

        {/* Top-left Phobos Hangar Stencil Readout */}
        <div className="pointer-events-none absolute left-2.5 top-2.5 z-10">
          {hoveredPartLabel && !pickFaceMode ? (
            <div className="doom-inset border-[#e8261a] px-2.5 py-1 font-mono text-[11px] text-[#ffd452]">
              TARGET: <strong className="text-[#ff4233]">{hoveredPartLabel.name}</strong> //{' '}
              {hoveredPartLabel.material} // {hoveredPartLabel.massKg.toFixed(2)} KG
            </div>
          ) : stageMode === 'robot' && activeRobot && !pickFaceMode ? (
            <div className="doom-inset px-2.5 py-1 font-mono text-[11px] text-[#36e636]">
              UNIT: <strong className="text-[#ffd452]">{activeRobot.oem} {activeRobot.model}</strong>{' '}
              // R={activeRobot.reachMm}MM // D6={activeRobot.d6OffsetMm}MM
            </div>
          ) : null}
        </div>

        {pickFaceMode && (
          <div className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2 doom-btn-blood px-3 py-1 font-pixel text-[9.5px] uppercase">
            CLICK ROBOT MOUNTING PLATE ON 3D EOAT
          </div>
        )}

        {/* Drag-and-Drop Curtain */}
        {dragActive && (
          <div className="pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center border-2 border-dashed border-[#e8261a] bg-[#0a0808]/95">
            <Upload className="h-9 w-9 text-[#e8261a]" />
            <p className="mt-2 font-pixel text-sm uppercase doom-num-brass">
              DROP EOAT CAD FILE INTO BAY
            </p>
            <p className="mt-1 font-mono text-xs text-[#36e636]">
              .STEP · .STP · .IGES · .IGS · .STL · .OBJ · .3MF · .GLB
            </p>
          </div>
        )}

        {isLoading && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0a0808]/92">
            <div className="h-7 w-7 animate-spin border-2 border-[#e8261a] border-t-[#ffd452]" />
            <p className="mt-3 font-pixel text-xs uppercase doom-num-brass">
              TESSELLATING CAD B-REP…
            </p>
            <p className="mt-1 font-mono text-[11px] text-[#36e636]">
              OPENCASCADE WASM ENGINE ACTIVE
            </p>
          </div>
        )}

        {errorMessage && (
          <div className="absolute bottom-3 left-3 right-3 z-20 doom-inset border-[#e8261a] bg-[#240605] px-3 py-2 font-mono text-xs text-[#ff7366]">
            ERROR: {errorMessage}
          </div>
        )}
      </div>

      {/* ========================================================================
          CLASSIC 1997 DOOM STBAR — RIVETED STEEL BOTTOM TELEMETRY STATUS BAR
         ======================================================================== */}
      <div className="doom-steel doom-bevel grid shrink-0 grid-cols-5 items-stretch divide-x-2 divide-[#141618] border-t-2 border-[#636870]">
        {/* STBAR Bay 1: TOTAL PAYLOAD */}
        <div className="flex flex-col items-center justify-center px-2 py-1.5 text-center">
          <div className="font-pixel text-[18px] leading-none doom-num-red sm:text-[21px]">
            {massProps.totalMassKg.toFixed(1)}
          </div>
          <div className="mt-1 font-pixel text-[8px] uppercase tracking-wider text-[#b5afa2] doom-shadow">
            PAYLOAD KG
          </div>
        </div>

        {/* STBAR Bay 2: PEAK LOAD % */}
        <div className="flex flex-col items-center justify-center px-2 py-1.5 text-center">
          <div
            className={`font-pixel text-[18px] leading-none sm:text-[21px] ${
              !passedAll || peakPct > 100.001
                ? 'doom-num-red'
                : peakPct >= 70
                  ? 'doom-num-brass'
                  : 'doom-num-nukage'
            }`}
          >
            {peakPct.toFixed(0)}%
          </div>
          <div className="mt-1 font-pixel text-[8px] uppercase tracking-wider text-[#b5afa2] doom-shadow">
            WRIST LOAD
          </div>
        </div>

        {/* STBAR Bay 3 (CENTER): ICONIC REACTIVE PIXEL-ART DOOM HELMET PORTRAIT */}
        <div className="flex items-center justify-center bg-[#232528] px-1.5 py-1">
          <DoomStatusFace utilizationPct={peakPct} passedAll={passedAll} />
        </div>

        {/* STBAR Bay 4: COG Lz / Lr */}
        <div className="flex flex-col items-center justify-center px-2 py-1.5 text-center">
          <div className="font-pixel text-[14px] leading-none doom-num-brass sm:text-[16px]">
            {massProps.cogLzMm.toFixed(0)}/{massProps.cogLrMm.toFixed(0)}
          </div>
          <div className="mt-1 font-pixel text-[8px] uppercase tracking-wider text-[#b5afa2] doom-shadow">
            COG LZ/LR MM
          </div>
        </div>

        {/* STBAR Bay 5: J6 INERTIA + 3x3 TENSOR BUTTON */}
        <div className="flex flex-col items-center justify-center gap-1 px-2 py-1.5 text-center">
          <div className="font-pixel text-[14px] leading-none doom-num-red sm:text-[16px]">
            {massProps.totalInertiaFlange.izz.toFixed(2)}
            <span className="ml-0.5 font-mono text-[9px] text-[#b5afa2]">KG·M²</span>
          </div>
          <button
            type="button"
            onClick={onOpenPhysicsAudit}
            className="doom-btn flex items-center gap-1 px-2 py-0.5 font-pixel text-[7.5px] uppercase text-[#ffd452]"
            title="Open exact 3x3 inertia tensor audit"
          >
            <Calculator className="h-2.5 w-2.5" />
            <span>3X3 TENSOR</span>
          </button>
        </div>
      </div>
    </div>
  );
};
