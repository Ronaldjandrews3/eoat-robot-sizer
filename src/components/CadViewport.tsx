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
  Moon,
  Pause,
  Play,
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
import {
  buildArticulatedRobotRig,
  type ArticulatedRobotRig,
} from '../engine/robotVisualizer';
import type {
  AssemblyMassProperties,
  CadUnit,
  FlangeFrame,
  LoadedCadModel,
  RobotSpec,
  Vec3,
  WorkpieceConfig,
} from '../types/cad';

type DisplayMode = 'solid' | 'xray' | 'wireframe';
type StudioTheme = 'light' | 'dark';
export type ViewportStageMode = 'robot' | 'eoat';

interface CadViewportProps {
  model: LoadedCadModel;
  unit: CadUnit;
  flangeFrame: FlangeFrame;
  workpiece: WorkpieceConfig;
  massProps: AssemblyMassProperties;
  activeRobot: RobotSpec | null;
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
  highlighted: boolean,
  studioTheme: StudioTheme
): THREE.MeshStandardMaterial {
  const matSpec = MATERIAL_BY_ID[materialId] ?? MATERIAL_BY_ID[DEFAULT_MATERIAL_ID];
  const isMetal = matSpec.category === 'metal';
  const isAssembly = matSpec.category === 'assembly';

  const color = new THREE.Color(cadColor[0], cadColor[1], cadColor[2]);
  if (!included) {
    color.setHex(0x94a3b8);
  }

  const emissive = highlighted ? new THREE.Color(0xea580c) : new THREE.Color(0x000000);
  const emissiveIntensity = highlighted ? 0.32 : 0;

  if (displayMode === 'wireframe') {
    return new THREE.MeshStandardMaterial({
      color: highlighted ? 0xea580c : included ? (studioTheme === 'light' ? 0x2563eb : 0x38bdf8) : 0x9ca3af,
      wireframe: true,
      roughness: 0.6,
      metalness: 0.1,
    });
  }

  if (displayMode === 'xray') {
    return new THREE.MeshStandardMaterial({
      color: included ? color : 0x9ca3af,
      emissive,
      emissiveIntensity,
      roughness: 0.3,
      metalness: isMetal ? 0.55 : 0.15,
      transparent: true,
      opacity: highlighted ? 0.68 : included ? 0.28 : 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity,
    roughness: isMetal ? 0.26 : isAssembly ? 0.34 : 0.56,
    metalness: isMetal ? 0.74 : isAssembly ? 0.48 : 0.06,
    envMapIntensity: isMetal ? 1.15 : 0.78,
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
  activeRobot,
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
  const [studioTheme, setStudioTheme] = useState<StudioTheme>('light');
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

  // Automatically switch to EOAT focus when user initiates 3D face picking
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
          // Exclude reach envelope sphere from auto-framing unless reach dome is explicitly enabled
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
      const dist = (radius / Math.sin(limitingFov / 2)) * (mode === 'robot' ? 1.12 : 1.18);

      const dir = new THREE.Vector3();
      if (view === 'iso') {
        if (mode === 'robot') dir.set(0.76, -1.18, 0.36);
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

  // Initialize Three.js Studio scene with RoomEnvironment PBR reflections & PCFSoftShadowMap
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
    renderer.toneMappingExposure = 1.06;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.screenSpacePanning = true;
    controlsRef.current = controls;

    // 3-Point Studio Lighting with Soft Shadow Key Light
    const hemi = new THREE.HemisphereLight(0xffffff, 0xb8c4d4, 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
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
    keyLight.shadow.radius = 3.5;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.55);
    fillLight.position.set(-4.5, 3.0, 3.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xfff1e0, 0.38);
    rimLight.position.set(1.0, 4.5, -2.0);
    scene.add(rimLight);

    // Scene Hierarchy:
    // rootStage
    //  ├── robotGroup (contains articulated robot rig when stageMode === 'robot')
    //  └── eoatMountGroup (re-parented onto robot.flangeMount in robot mode, or identity in eoat mode)
    //       ├── cadGroup (user's EOAT CAD solids)
    //       └── overlayGroup (flange plate, CoG marker, workpiece ghost, inertia ellipsoid)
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
        new THREE.RingGeometry(0.022, 0.034, 32),
        new THREE.MeshBasicMaterial({
          color: 0xea580c,
          side: THREE.DoubleSide,
          depthTest: false,
        })
      ),
      new THREE.ArrowHelper(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 0, 0),
        0.085,
        0xea580c,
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

      // Bidirectional 3D hover inspection for CAD bodies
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
        // Convert world hit point/normal back into CAD local coordinates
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
          // Smooth industrial wrist articulation demo (J1 gentle sweep + J2/J3 posture + J5 pitch + J6 twist)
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

  // Build / swap scale-accurate Articulated Robot Rig when activeRobot or stageMode changes
  const lastFitKeyRef = useRef<string>('');

  useEffect(() => {
    const robotGroup = robotGroupRef.current;
    const eoatMountGroup = eoatMountGroupRef.current;
    const rootStage = rootStageRef.current;
    if (!robotGroup || !eoatMountGroup || !rootStage) return;

    // Detach eoatMountGroup before disposing previous robot rig!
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

      // Mount EOAT assembly flush onto the robot's rotating J6 Flange Mount!
      // Transform eoatMountGroup so the EOAT's selected FlangeFrame maps exactly to (0,0,0) with +Z outward!
      const flange = resolveEffectiveFlange(flangeFrame);
      const origin = new THREE.Vector3(...flange.originM);
      const xVec = new THREE.Vector3(...flange.xAxis);
      const yVec = new THREE.Vector3(...flange.yAxis);
      const zVec = new THREE.Vector3(...flange.zAxis);

      // M_flange_in_cad = [x y z origin]
      // We want M_cad_in_flange = M_flange_in_cad^{-1}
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

  // Toggle Reach Envelope Dome visibility live without rebuilding rig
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
        highlightedPartId === part.id,
        studioTheme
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
          color: studioTheme === 'light' ? 0x1e293b : 0x090d14,
          transparent: true,
          opacity: studioTheme === 'light' ? 0.25 : 0.44,
        });
        cadGroup.add(new THREE.LineSegments(edgeGeom, edgeMat));
      }
    }
  }, [model, unit, displayMode, studioTheme]);

  // Fast highlight update when hovering BOM row or 3D part (no geometry rebuild!)
  useEffect(() => {
    for (const [partId, mat] of partMaterialMapRef.current.entries()) {
      const active = partId === highlightedPartId;
      mat.emissive.setHex(active ? 0xea580c : 0x000000);
      mat.emissiveIntensity = active ? 0.34 : 0;
    }
  }, [highlightedPartId]);

  // Rebuild engineering overlays (ISO Flange in EOAT mode, CoG, Workpiece, Inertia Ellipsoid) & Floor Grid/Shadow Plane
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

    // Studio Floor Grid + Soft Shadow Catcher Plane
    const reachM = activeRobot ? activeRobot.reachMm * 0.001 : 2.0;
    const floorZ = stageMode === 'robot' ? 0 : cadBox.min.z - maxDim * 0.16;
    const gridSize =
      stageMode === 'robot'
        ? Math.max(4.0, Math.ceil(reachM * 2.6))
        : Math.max(0.8, Math.ceil(maxDim * 2.4 * 5) / 5);

    const grid = new THREE.GridHelper(
      gridSize,
      stageMode === 'robot' ? 24 : 20,
      studioTheme === 'light' ? 0xc2cad6 : 0x2a3342,
      studioTheme === 'light' ? 0xdbe0e8 : 0x1a202b
    );
    grid.rotation.x = Math.PI / 2;
    grid.position.set(
      stageMode === 'robot' ? 0 : cadCenter.x,
      stageMode === 'robot' ? 0 : cadCenter.y,
      floorZ
    );
    floorGroup.add(grid);

    // Matte shadow-catcher floor plane (KeyShot / Shapr3D studio shadow!)
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(gridSize * 1.4, gridSize * 1.4),
      new THREE.ShadowMaterial({
        opacity: studioTheme === 'light' ? 0.14 : 0.35,
      })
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
      // Only show standalone mock flange collar in EOAT-only mode (in Robot mode, the real robot flange is bolted there!)
      if (stageMode === 'eoat') {
        const flangeR = Math.max(0.032, Math.min(0.105, maxDim * 0.1));
        const flangeH = Math.max(0.012, flangeR * 0.28);

        const flangeAssembly = new THREE.Group();
        flangeAssembly.position.copy(origin);
        flangeAssembly.quaternion.copy(flangeQuat);

        const diskGeom = new THREE.CylinderGeometry(flangeR, flangeR, flangeH, 40);
        diskGeom.rotateX(Math.PI / 2);
        diskGeom.translate(0, 0, -flangeH * 0.5);
        flangeAssembly.add(
          new THREE.Mesh(
            diskGeom,
            new THREE.MeshStandardMaterial({ color: 0x1f242b, metalness: 0.8, roughness: 0.28 })
          )
        );

        const rimGeom = new THREE.RingGeometry(flangeR * 0.96, flangeR * 1.07, 40);
        flangeAssembly.add(
          new THREE.Mesh(
            rimGeom,
            new THREE.MeshBasicMaterial({ color: 0x2563eb, side: THREE.DoubleSide })
          )
        );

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

        const axisLen = Math.max(0.06, Math.min(0.24, maxDim * 0.18));
        flangeAssembly.add(
          new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), axisLen * 0.72, 0xdc2626, axisLen * 0.15, axisLen * 0.075),
          new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), axisLen * 0.72, 0x16a34a, axisLen * 0.15, axisLen * 0.075),
          new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), axisLen * 1.15, 0x2563eb, axisLen * 0.16, axisLen * 0.08)
        );
        overlayGroup.add(flangeAssembly);
      }

      // Combined Center of Gravity (CoG) Marker + Signal Vermilion Lever Vector
      const totalCogCad = flangeToCad(massProps.totalComFlangeM);
      const markerR = Math.max(0.009, Math.min(0.028, maxDim * 0.017));

      const cogSphere = new THREE.Mesh(
        new THREE.SphereGeometry(markerR, 24, 24),
        new THREE.MeshBasicMaterial({ color: 0xea580c, depthTest: false })
      );
      cogSphere.position.copy(totalCogCad);
      cogSphere.renderOrder = 22;
      overlayGroup.add(cogSphere);

      const cogRing = new THREE.Mesh(
        new THREE.SphereGeometry(markerR * 1.75, 16, 16),
        new THREE.MeshBasicMaterial({
          color: 0xea580c,
          transparent: true,
          opacity: 0.22,
          depthTest: false,
        })
      );
      cogRing.position.copy(totalCogCad);
      cogRing.renderOrder = 21;
      overlayGroup.add(cogRing);

      const leverLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([origin, totalCogCad]),
        new THREE.LineBasicMaterial({ color: 0xea580c, depthTest: false })
      );
      leverLine.renderOrder = 20;
      overlayGroup.add(leverLine);

      // 3D Radius-of-Gyration Inertia Ellipsoid (shows rotational mass distribution in 3D!)
      if (showInertiaEllipsoid && massProps.totalMassKg > 1e-4) {
        const m = massProps.totalMassKg;
        // Radii of gyration along X, Y, Z axes around CoM (scaled x1.6 for visual clarity)
        const rx = Math.max(0.02, Math.sqrt(Math.max(0, massProps.totalInertiaCom.ixx) / m) * 1.5);
        const ry = Math.max(0.02, Math.sqrt(Math.max(0, massProps.totalInertiaCom.iyy) / m) * 1.5);
        const rz = Math.max(0.02, Math.sqrt(Math.max(0, massProps.totalInertiaCom.izz) / m) * 1.5);

        const ellGroup = new THREE.Group();
        ellGroup.position.copy(totalCogCad);
        ellGroup.quaternion.copy(flangeQuat);
        ellGroup.scale.set(ry, rx, rz);

        const ellMesh = new THREE.Mesh(
          new THREE.SphereGeometry(1, 24, 16),
          new THREE.MeshBasicMaterial({
            color: 0xea580c,
            wireframe: true,
            transparent: true,
            opacity: 0.26,
            depthWrite: false,
          })
        );
        ellGroup.add(ellMesh);
        overlayGroup.add(ellGroup);
      }
    }

    // Workpiece Ghost Overlay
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
            color: 0x059669,
            transparent: true,
            opacity: studioTheme === 'light' ? 0.1 : 0.16,
            depthWrite: false,
            roughness: 0.4,
          })
        ),
        new THREE.LineSegments(
          new THREE.EdgesGeometry(wpGeom),
          new THREE.LineBasicMaterial({
            color: studioTheme === 'light' ? 0x047857 : 0x34d399,
            transparent: true,
            opacity: 0.62,
          })
        )
      );
      overlayGroup.add(wpGroup);
    }

    // Re-fit camera smoothly when model, unit, stageMode, or activeRobot class changes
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
    studioTheme,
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

  const isLight = studioTheme === 'light';
  const pillSurface = isLight
    ? 'border-[#d8dde6]/90 bg-white/90 text-[#374151] shadow-[0_2px_10px_rgba(15,23,42,0.06)]'
    : 'border-white/10 bg-[#141820]/90 text-slate-300 shadow-[0_2px_12px_rgba(0,0,0,0.35)]';

  return (
    <div
      className="relative flex h-[500px] w-full flex-col overflow-hidden lg:h-full"
      style={{
        background: isLight
          ? 'radial-gradient(circle at 50% 38%, #f5f7fa 0%, #e3e8f0 100%)'
          : 'radial-gradient(circle at 50% 38%, #1a202a 0%, #0d1016 100%)',
      }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* 3D WebGL Studio Canvas */}
      <div
        ref={mountRef}
        className={`h-full w-full ${
          pickFaceMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* Top-Left: Primary Stage Switcher (Mounted on Robot vs EOAT CAD) + Motion Controls */}
      <div className="pointer-events-auto absolute left-3.5 top-3.5 flex flex-wrap items-center gap-1.5">
        <div className={`flex items-center rounded-lg border p-0.5 backdrop-blur-md ${pillSurface}`}>
          <button
            type="button"
            disabled={!activeRobot}
            onClick={() => setStageMode('robot')}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-40 ${
              stageMode === 'robot'
                ? isLight
                  ? 'bg-[#111315] text-white'
                  : 'bg-white text-[#111315]'
                : 'opacity-70 hover:opacity-100'
            }`}
            title="View your EOAT CAD bolted directly onto the scale-accurate recommended robot"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>Robot Cell</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStageMode('eoat');
              setAnimateWrist(false);
            }}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
              stageMode === 'eoat'
                ? isLight
                  ? 'bg-[#111315] text-white'
                  : 'bg-white text-[#111315]'
                : 'opacity-70 hover:opacity-100'
            }`}
            title="Close-up CAD inspection of your EOAT, flange face, and inertia"
          >
            <Box className="h-3.5 w-3.5" />
            <span>EOAT Focus</span>
          </button>
        </div>

        {/* Robot Motion & Reach Envelope Controls (in Robot Cell mode) */}
        {stageMode === 'robot' && activeRobot && (
          <div className={`flex items-center gap-0.5 rounded-lg border p-0.5 backdrop-blur-md ${pillSurface}`}>
            <button
              type="button"
              onClick={() => setAnimateWrist((v) => !v)}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                animateWrist
                  ? 'bg-[#ea580c] text-white'
                  : 'opacity-80 hover:opacity-100'
              }`}
              title="Articulate J1-J6 joints to test EOAT clearance & wrist sweep"
            >
              {animateWrist ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              <span>{animateWrist ? 'Stop' : 'Articulate'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowReachDome((v) => !v)}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                showReachDome
                  ? isLight
                    ? 'bg-[#eff6ff] text-[#1d4ed8]'
                    : 'bg-blue-500/20 text-blue-300'
                  : 'opacity-65 hover:opacity-100'
              }`}
              title="Toggle rated spherical reach envelope"
            >
              <Globe className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Reach</span>
            </button>
          </div>
        )}

        {/* Display Mode (in EOAT Focus mode) */}
        {stageMode === 'eoat' && (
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
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                  displayMode === m.id
                    ? isLight
                      ? 'bg-[#111315] text-white'
                      : 'bg-white text-[#111315]'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Top-Right: Overlays, Pick Flange Face, Studio Light/Dark & Camera Fit */}
      <div className="pointer-events-auto absolute right-3.5 top-3.5 flex items-center gap-1.5">
        <div className={`flex items-center gap-0.5 rounded-lg border p-0.5 backdrop-blur-md ${pillSurface}`}>
          <button
            type="button"
            onClick={() => setShowOverlays((v) => !v)}
            className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
              showOverlays
                ? isLight
                  ? 'bg-[#fff7ed] text-[#c2410c]'
                  : 'bg-orange-500/20 text-orange-300'
                : 'opacity-50 hover:opacity-100'
            }`}
            title="Toggle CoG Vector & Flange Marker"
          >
            <Target className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowInertiaEllipsoid((v) => !v)}
            className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
              showInertiaEllipsoid
                ? isLight
                  ? 'bg-[#fff7ed] text-[#c2410c]'
                  : 'bg-orange-500/20 text-orange-300'
                : 'opacity-50 hover:opacity-100'
            }`}
            title="Toggle 3D Radius-of-Gyration Inertia Ellipsoid"
          >
            <Activity className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowWorkpiece((v) => !v)}
            className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
              showWorkpiece
                ? isLight
                  ? 'bg-[#ecfdf5] text-[#047857]'
                  : 'bg-emerald-500/20 text-emerald-300'
                : 'opacity-50 hover:opacity-100'
            }`}
            title="Toggle Workpiece Ghost"
          >
            <Box className="h-3.5 w-3.5" />
          </button>

          <div className={`mx-0.5 h-3.5 w-px ${isLight ? 'bg-[#e5e7eb]' : 'bg-white/10'}`} />

          <button
            type="button"
            onClick={() => setStudioTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            className="rounded-md p-1 opacity-70 transition hover:opacity-100"
            title={`Switch to ${isLight ? 'Dark' : 'Light'} Studio`}
          >
            {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => fitCameraToStage('iso')}
            className="rounded-md p-1 opacity-70 transition hover:opacity-100"
            title="Reset Camera Fit"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>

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
          <span className="hidden sm:inline">{pickFaceMode ? 'Click Face' : 'Pick Flange'}</span>
        </button>
      </div>

      {/* Live Hover CAD Body Callout Pill (Bidirectional 3D Inspection) */}
      {hoveredPartLabel && !pickFaceMode && (
        <div
          className="pointer-events-none absolute left-3.5 top-14 rounded-md border px-2.5 py-1 text-[11px] backdrop-blur-md"
          style={{
            backgroundColor: isLight ? 'rgba(17,19,21,0.88)' : 'rgba(255,255,255,0.92)',
            borderColor: 'transparent',
            color: isLight ? '#ffffff' : '#111315',
          }}
        >
          <span className="font-mono font-semibold">{hoveredPartLabel.name}</span>
          <span className="mx-1.5 opacity-45">·</span>
          <span className="opacity-80">{hoveredPartLabel.material}</span>
          <span className="mx-1.5 opacity-45">·</span>
          <span className="font-mono font-semibold text-[#fb923c]">
            {hoveredPartLabel.massKg.toFixed(2)} kg
          </span>
        </div>
      )}

      {/* Mounted Robot Scale Caption Badge (in Robot Cell mode) */}
      {stageMode === 'robot' && activeRobot && !pickFaceMode && !hoveredPartLabel && (
        <div
          className={`pointer-events-none absolute left-3.5 top-14 flex items-center gap-2 rounded-md border px-2.5 py-1 text-[11px] backdrop-blur-md ${pillSurface}`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#10b981]" />
          <span className="font-medium">
            Scale preview:{' '}
            <strong className={isLight ? 'text-[#111315]' : 'text-white'}>
              {activeRobot.oem} {activeRobot.model}
            </strong>
          </span>
          <span className="font-mono text-[10px] opacity-65">
            R={activeRobot.reachMm} mm · d₆={activeRobot.d6OffsetMm} mm
          </span>
        </div>
      )}

      {/* Pick Face Prompt */}
      {pickFaceMode && (
        <div className="pointer-events-none absolute left-1/2 top-14 -translate-x-1/2 rounded-full bg-[#111315] px-4 py-1.5 text-[11.5px] font-medium text-white shadow-lg">
          Click the flat robot mounting plate on your EOAT to snap the J6 flange
        </div>
      )}

      {/* Bottom Floating CAD Telemetry Island */}
      <div
        className="pointer-events-auto absolute bottom-3.5 left-1/2 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-3 rounded-xl border px-3.5 py-2 backdrop-blur-md transition sm:gap-4"
        style={{
          backgroundColor: isLight ? 'rgba(255,255,255,0.92)' : 'rgba(18,22,29,0.92)',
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
            {massProps.totalMassKg.toFixed(1)}{' '}
            <span className="text-[10.5px] font-normal opacity-60">kg</span>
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
            EOAT Size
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

      {/* OpenCASCADE Loading Overlay */}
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

      {/* Parse Error Banner */}
      {errorMessage && (
        <div className="absolute bottom-20 left-4 right-4 z-20 mx-auto max-w-lg rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800 shadow-lg">
          {errorMessage}
        </div>
      )}
    </div>
  );
};
