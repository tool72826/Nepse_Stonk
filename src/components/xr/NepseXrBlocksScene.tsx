import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { NepseStock, MarketSummary } from '../../data/nepseData';
import { LayoutMode, MetricMode, calculateLayout, BlockTransform } from './layoutCalculator';
import { createStockBlockTexture, createNepseMonolithTexture, createFloorGridTexture } from './blockTextures';
import { spatialAudio } from '../../utils/spatialAudio';
import { NepseSpatialFloor2D } from './NepseSpatialFloor2D';
import {
  computeStock30DayVolatility,
  computeUniverseVolatility,
  VOLATILITY_HEATMAP_LEGEND
} from '../../utils/volatilityCalculator';
import {
  Flame,
  ShieldAlert,
  Eye,
  RefreshCw,
  Bell,
  Maximize2,
  Minimize2
} from 'lucide-react';

interface SceneProps {
  stocks: NepseStock[];
  selectedSector: string | null;
  layoutMode: LayoutMode;
  metricMode: MetricMode;
  visualTheme: 'cyber' | 'himalayan' | 'slate';
  explodedView: number;
  selectedStock: NepseStock | null;
  onSelectStock: (stock: NepseStock | null) => void;
  marketSummary: MarketSummary;
  cameraPreset: 'iso' | 'top' | 'eye' | 'drone';
  cameraPresetNonce?: number;
  autoRotate: boolean;
  xrStereoMode: boolean;
  volatilityHeatmapOverlay?: boolean;
  onToggleVolatilityHeatmap?: () => void;
  onRefreshData?: () => void;
  isRefreshing?: boolean;
  lastUpdatedLabel?: string | null;
  onOpenMarketAlerts?: () => void;
  marketAlertCount?: number;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export const NepseXrBlocksScene: React.FC<SceneProps> = ({
  stocks,
  selectedSector,
  layoutMode,
  metricMode,
  visualTheme,
  explodedView,
  selectedStock,
  onSelectStock,
  marketSummary,
  cameraPreset,
  cameraPresetNonce = 0,
  autoRotate,
  xrStereoMode,
  volatilityHeatmapOverlay = false,
  onToggleVolatilityHeatmap,
  onRefreshData,
  isRefreshing = false,
  lastUpdatedLabel = null,
  onOpenMarketAlerts,
  marketAlertCount = 0,
  isFullscreen = false,
  onToggleFullscreen,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [hoveredStockData, setHoveredStockData] = useState<NepseStock | null>(null);

  const universeVolMetrics = useMemo(() => {
    return computeUniverseVolatility(stocks);
  }, [stocks]);

  // References for live updates without scene rebuilds
  const propsRef = useRef({
    stocks,
    selectedSector,
    layoutMode,
    metricMode,
    visualTheme,
    explodedView,
    selectedStock,
    onSelectStock,
    marketSummary,
    cameraPreset,
    cameraPresetNonce,
    autoRotate,
    xrStereoMode,
    volatilityHeatmapOverlay,
  });

  useEffect(() => {
    propsRef.current = {
      stocks,
      selectedSector,
      layoutMode,
      metricMode,
      visualTheme,
      explodedView,
      selectedStock,
      onSelectStock,
      marketSummary,
      cameraPreset,
      cameraPresetNonce,
      autoRotate,
      xrStereoMode,
      volatilityHeatmapOverlay,
    };
  }, [
    stocks,
    selectedSector,
    layoutMode,
    metricMode,
    visualTheme,
    explodedView,
    selectedStock,
    onSelectStock,
    marketSummary,
    cameraPreset,
    cameraPresetNonce,
    autoRotate,
    xrStereoMode,
    volatilityHeatmapOverlay,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. WebGL Support Guard & Context Validation
    let isSoftwareGl = false;
    let canvas: HTMLCanvasElement;
    try {
      canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl || (gl.isContextLost && gl.isContextLost())) {
        console.warn('WebGL context unavailable or disabled in this browser environment. Activating 2D Spatial Floor.');
        setWebglError(true);
        return;
      }

      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String((param && gl.getParameter(param)) || '');
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch (err) {
      console.warn('WebGL probe failed. Activating 2D Spatial Floor:', err);
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // 2. Renderer Setup with Safe Context Creation
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !isSoftwareGl,
        powerPreference: 'default',
        alpha: false,
        failIfMajorPerformanceCaveat: false,
      });
    } catch (err) {
      console.warn('WebGLRenderer context creation failed. Activating 2D Spatial Floor:', err);
      setWebglError(true);
      return;
    }

    // Runtime Context Loss Listener
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      console.warn('WebGL Context lost during runtime. Activating 2D Spatial Floor.');
      setWebglError(true);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    // 3. Scene & RoomEnvironment
    const scene = new THREE.Scene();
    const initialBg = visualTheme === 'himalayan' ? '#13233b' : '#040711';
    scene.background = new THREE.Color(initialBg);
    scene.fog = new THREE.FogExp2(initialBg, visualTheme === 'himalayan' ? 0.011 : 0.015);

    try {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      pmremGenerator.dispose();
    } catch {
      // RoomEnvironment fallback if PMREM not supported
    }

    // 4. Cameras
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.5, 300);
    camera.position.set(28, 26, 38);

    // Stereo Cameras for XR mode
    const cameraLeft = new THREE.PerspectiveCamera(45, (width / 2) / height, 0.5, 300);
    const cameraRight = new THREE.PerspectiveCamera(45, (width / 2) / height, 0.5, 300);

    // 5. Lighting
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.8);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.8);
    dirLight.position.set(30, 45, 25);
    dirLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      dirLight.shadow.mapSize.width = 1024;
      dirLight.shadow.mapSize.height = 1024;
      dirLight.shadow.camera.near = 0.5;
      dirLight.shadow.camera.far = 120;
      dirLight.shadow.camera.left = -35;
      dirLight.shadow.camera.right = 35;
      dirLight.shadow.camera.top = 35;
      dirLight.shadow.camera.bottom = -35;
      dirLight.shadow.bias = -0.0005;
      dirLight.shadow.normalBias = 0.02;
    }
    scene.add(dirLight);

    const rimLight = new THREE.PointLight(0x38bdf8, 2.5, 100);
    rimLight.position.set(-25, 20, -25);
    scene.add(rimLight);

    // 6. Floor Grid with procedural texture
    const floorGeo = new THREE.PlaneGeometry(160, 160);
    const floorTex = createFloorGridTexture();
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.8,
      metalness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.01;
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    // 7. Procedural Contact Shadow Texture
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const shadowCtx = shadowCanvas.getContext('2d')!;
    const shadowGrad = shadowCtx.createRadialGradient(64, 64, 8, 64, 64, 64);
    shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.7)');
    shadowGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.25)');
    shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    shadowCtx.fillStyle = shadowGrad;
    shadowCtx.fillRect(0, 0, 128, 128);
    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);

    // 8. Central NEPSE Monolith (Composite 3-12 Part Model - Directive 103)
    const monolithGroup = new THREE.Group();
    monolithGroup.name = 'NEPSE_MONOLITH';

    // Part 1: Stepped Octagonal Plinth Base
    const plinthBase = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.8, 0.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.85 })
    );
    plinthBase.position.y = 0.3;
    plinthBase.receiveShadow = !isSoftwareGl;
    monolithGroup.add(plinthBase);

    // Part 2: Main Fluted Column
    const colMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.4, 2.8, 16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 })
    );
    colMesh.position.y = 2.0;
    colMesh.castShadow = !isSoftwareGl;
    colMesh.receiveShadow = !isSoftwareGl;
    monolithGroup.add(colMesh);

    // Part 3: Golden / Brass Trim Rings
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.15, metalness: 0.95 });
    const ringLower = new THREE.Mesh(new THREE.TorusGeometry(4.35, 0.14, 12, 32), ringMat);
    ringLower.rotation.x = Math.PI / 2;
    ringLower.position.y = 0.65;
    monolithGroup.add(ringLower);

    const ringUpper = new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.14, 12, 32), ringMat);
    ringUpper.rotation.x = Math.PI / 2;
    ringUpper.position.y = 3.4;
    monolithGroup.add(ringUpper);

    // Part 4: Cylindrical Holographic Screen with Live NEPSE Index Texture
    let monolithTex = createNepseMonolithTexture(marketSummary.nepseIndex, marketSummary.nepseChangePercent);
    const screenMat = new THREE.MeshBasicMaterial({ map: monolithTex, transparent: true, opacity: 0.95 });
    const screenMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(4.28, 4.28, 1.8, 32, 1, true),
      screenMat
    );
    screenMesh.position.y = 2.0;
    monolithGroup.add(screenMesh);

    // Part 5: Top Beacon Spire with Floating Crystal
    const spireMesh = new THREE.Mesh(
      new THREE.ConeGeometry(1.8, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, metalness: 0.9, emissive: 0x0284c7, emissiveIntensity: 0.3 })
    );
    spireMesh.position.y = 4.7;
    monolithGroup.add(spireMesh);

    // Part 6: Contact Shadow for the Monolith
    const monolithShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, opacity: 0.6, depthWrite: false })
    );
    monolithShadow.rotation.x = -Math.PI / 2;
    monolithShadow.position.y = 0.01;
    monolithGroup.add(monolithShadow);

    scene.add(monolithGroup);

    // 9. Stock Blocks Setup (supports async hydration + live SSE updates)
    interface StockMeshItem {
      group: THREE.Group;
      stock: NepseStock;
      mainMesh: THREE.Mesh;
      capMesh: THREE.Mesh;
      capMat: THREE.MeshBasicMaterial;
      glowOutline: THREE.LineSegments;
      contactShadow: THREE.Mesh;
      targetPos: THREE.Vector3;
      targetScale: THREE.Vector3;
      currentScale: THREE.Vector3;
      bodyMat: THREE.MeshStandardMaterial;
      edgeMat: THREE.LineBasicMaterial;
      defaultBodyColor: number;
      defaultEdgeColor: number;
      defaultEmissive: number;
      defaultEmissiveIntensity: number;
    }

    const stockItems = new Map<string, StockMeshItem>();
    const raycastableMeshes: THREE.Object3D[] = [];
    const maxAnisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

    // Shared geometries across all stock blocks to avoid GPU buffer exhaustion
    const sharedBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const sharedCapGeo = new THREE.PlaneGeometry(1, 1);
    const sharedEdgeGeo = new THREE.EdgesGeometry(sharedBoxGeo);
    const sharedShadowGeo = new THREE.PlaneGeometry(1, 1);
    const sharedShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    const ensureStockMesh = (stock: NepseStock, transform: BlockTransform) => {
      const existing = stockItems.get(stock.symbol);
      const isPositive = stock.changePercent >= 0;
      const defaultBodyColor = isPositive ? 0x064e3b : 0x4c0519;
      const defaultEdgeColor = isPositive ? 0x34d399 : 0xfb7185;
      const defaultEmissive = isPositive ? 0x047857 : 0x9f1239;
      const defaultEmissiveIntensity = 0.08;

      if (existing) {
        const priceChanged =
          existing.stock.ltp !== stock.ltp || existing.stock.changePercent !== stock.changePercent;
        existing.stock = stock;
        (existing.group as any).stockData = stock;
        (existing.mainMesh as any).stockData = stock;
        (existing.capMesh as any).stockData = stock;
        existing.defaultBodyColor = defaultBodyColor;
        existing.defaultEdgeColor = defaultEdgeColor;
        existing.defaultEmissive = defaultEmissive;
        existing.targetPos.set(...transform.position);
        existing.targetScale.set(...transform.size);

        if (!propsRef.current.volatilityHeatmapOverlay) {
          const matchesSector = !propsRef.current.selectedSector || stock.sector === propsRef.current.selectedSector;
          existing.bodyMat.color.setHex(matchesSector ? defaultBodyColor : 0x1e293b);
          existing.bodyMat.emissive.setHex(matchesSector ? defaultEmissive : 0x0f172a);
          existing.bodyMat.emissiveIntensity = matchesSector ? defaultEmissiveIntensity : 0.02;
          existing.edgeMat.color.setHex(matchesSector ? defaultEdgeColor : 0x334155);
        }

        if (priceChanged) {
          existing.capMat.map = createStockBlockTexture(stock, maxAnisotropy);
          existing.capMat.needsUpdate = true;
        }
        return;
      }

      const group = new THREE.Group();
      group.name = `STOCK_${stock.symbol}`;
      group.position.set(transform.position[0], transform.position[1], transform.position[2]);
      (group as any).stockData = stock;

      const isVolActive = propsRef.current.volatilityHeatmapOverlay;
      const volData = computeStock30DayVolatility(stock);

      const bodyMat = new THREE.MeshStandardMaterial({
        color: isVolActive ? volData.colorNum : defaultBodyColor,
        roughness: 0.35,
        metalness: 0.25,
        emissive: isVolActive ? volData.emissiveNum : defaultEmissive,
        emissiveIntensity: isVolActive ? volData.emissiveIntensity : defaultEmissiveIntensity,
      });

      const edgeMat = new THREE.LineBasicMaterial({
        color: isVolActive ? volData.wireframeColorNum : defaultEdgeColor,
      });

      const mainMesh = new THREE.Mesh(sharedBoxGeo, bodyMat);
      (mainMesh as any).stockData = stock;
      group.add(mainMesh);
      raycastableMeshes.push(mainMesh);

      const topTex = createStockBlockTexture(stock, maxAnisotropy);
      const capMat = new THREE.MeshBasicMaterial({ map: topTex });
      const capMesh = new THREE.Mesh(sharedCapGeo, capMat);
      capMesh.rotation.x = -Math.PI / 2;
      capMesh.position.y = 0.505;
      (capMesh as any).stockData = stock;
      group.add(capMesh);

      const glowOutline = new THREE.LineSegments(sharedEdgeGeo, edgeMat);
      group.add(glowOutline);

      const contactShadow = new THREE.Mesh(sharedShadowGeo, sharedShadowMat);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.y = -transform.position[1] + 0.02;
      group.add(contactShadow);

      group.scale.set(transform.size[0], transform.size[1], transform.size[2]);
      contactShadow.scale.set(1.4, 1.4, 1.4);

      scene.add(group);

      stockItems.set(stock.symbol, {
        group,
        stock,
        mainMesh,
        capMesh,
        capMat,
        glowOutline,
        contactShadow,
        targetPos: new THREE.Vector3(...transform.position),
        targetScale: new THREE.Vector3(...transform.size),
        currentScale: new THREE.Vector3(...transform.size),
        bodyMat,
        edgeMat,
        defaultBodyColor,
        defaultEdgeColor,
        defaultEmissive,
        defaultEmissiveIntensity,
      });
    };

    const initLayout = calculateLayout(stocks, layoutMode, metricMode, explodedView);
    stocks.forEach((stock) => {
      const transform = initLayout.get(stock.symbol) || {
        position: [0, 1.5, 0] as [number, number, number],
        size: [2.7, 3.0, 2.7] as [number, number, number],
        color: '#10b981',
      };
      ensureStockMesh(stock, transform);
    });

    // 10. Smooth Orbit & Camera State Variables
    let isDragging = false;
    let prevMouseX = 0;
    let prevMouseY = 0;
    let theta = 0.75; // Azimuth
    let phi = 0.65; // Polar
    let radius = 55;
    let targetLookAt = new THREE.Vector3(0, 2, 0);
    let currentLookAt = new THREE.Vector3(0, 2, 0);

    const updateCameraPreset = (preset: 'iso' | 'top' | 'eye' | 'drone') => {
      if (preset === 'iso') {
        theta = 0.75;
        phi = 0.70;
        radius = 52;
        targetLookAt.set(0, 2, 0);
      } else if (preset === 'top') {
        theta = 0.01;
        phi = 0.08;
        radius = 65;
        targetLookAt.set(0, 0, 0);
      } else if (preset === 'eye') {
        theta = 1.2;
        phi = 1.25;
        radius = 32;
        targetLookAt.set(0, 3, 0);
      } else if (preset === 'drone') {
        theta = 0.5;
        phi = 0.85;
        radius = 60;
        targetLookAt.set(0, 1.5, 0);
      }
    };
    updateCameraPreset(cameraPreset);

    // 11. Mouse / Touch Orbit Controls
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      isDragging = true;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
    };

    const onMouseUp = () => {
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      radius = THREE.MathUtils.clamp(radius + e.deltaY * 0.04, 12, 120);
    };

    // 12. Raycasting for Hover & Click
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2(-999, -999);
    let hoveredSymbol: string | null = null;

    const onMouseMove = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (isDragging) {
        const deltaX = e.clientX - prevMouseX;
        const deltaY = e.clientY - prevMouseY;
        prevMouseX = e.clientX;
        prevMouseY = e.clientY;

        theta -= deltaX * 0.006;
        phi = THREE.MathUtils.clamp(phi - deltaY * 0.006, 0.05, Math.PI / 2 - 0.05);
      }
    };

    const onClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const clickX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const clickY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(new THREE.Vector2(clickX, clickY), camera);
      const intersects = raycaster.intersectObjects(raycastableMeshes, false);

      if (intersects.length > 0) {
        const clickedMesh = intersects[0].object as any;
        const clickedStock: NepseStock = clickedMesh.stockData;
        if (clickedStock) {
          propsRef.current.onSelectStock(clickedStock);
          spatialAudio.playSelect(clickedStock.changePercent >= 0);

          // Focus camera towards the clicked stock
          const item = stockItems.get(clickedStock.symbol);
          if (item) {
            targetLookAt.copy(item.targetPos);
            radius = 28;
            phi = 0.85;
          }
        }
      } else {
        // Clicked empty ground: reset selection if clicked off
        // (Only reset if not clicking on UI overlay)
        if (Math.abs(mouse.x) < 0.9 && Math.abs(mouse.y) < 0.9) {
          // keep or let user dismiss via drawer
        }
      }
    };

    const dom = renderer.domElement;
    dom.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    dom.addEventListener('mousemove', onMouseMove);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('click', onClick);

    // 13. Window & Container Resize Handler
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w <= 0 || h <= 0) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();

      cameraLeft.aspect = Math.max(0.1, (w / 2) / h);
      cameraLeft.updateProjectionMatrix();
      cameraRight.aspect = Math.max(0.1, (w / 2) / h);
      cameraRight.updateProjectionMatrix();
    };
    window.addEventListener('resize', onResize);
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => onResize());
      resizeObserver.observe(container);
    }

    // 14. Main Animation Loop (crash-safe rAF with adaptive software-GL throttling)
    let frameId = 0;
    let isDisposed = false;
    const clock = new THREE.Clock();
    let prevTheme = visualTheme;
    let prevPreset = cameraPreset;
    let prevPresetNonce = cameraPresetNonce;
    let prevLayout = layoutMode;
    let prevMetric = metricMode;
    let prevExploded = explodedView;
    let prevSector = selectedSector;
    let prevSelectedSymbol = selectedStock ? selectedStock.symbol : null;
    let prevVolatilityOverlay = !!volatilityHeatmapOverlay;
    let prevStocksRef: NepseStock[] = stocks;
    let prevNepseIndex = marketSummary.nepseIndex;
    let prevNepseChangePct = marketSummary.nepseChangePercent;
    let lastSoftwareRenderMs = 0;

    const applyThemeAtmosphere = (theme: 'cyber' | 'himalayan' | 'slate') => {
      const isHim = theme === 'himalayan';
      const bgColor = isHim ? '#13233b' : '#040711';
      scene.background = new THREE.Color(bgColor);
      scene.fog = new THREE.FogExp2(bgColor, isHim ? 0.011 : 0.015);
      hemiLight.color.setHex(isHim ? 0xf0f9ff : 0xe0f2fe);
      hemiLight.groundColor.setHex(isHim ? 0x1e293b : 0x0f172a);
      hemiLight.intensity = isHim ? 1.35 : 0.85;
      rimLight.color.setHex(isHim ? 0x7dd3fc : 0x38bdf8);
      rimLight.intensity = isHim ? 3.2 : 2.5;
    };

    const tick = () => {
      if (isDisposed) return;

      const nowMs = performance.now();
      if (isSoftwareGl && nowMs - lastSoftwareRenderMs < 48) {
        frameId = requestAnimationFrame(tick);
        return;
      }
      lastSoftwareRenderMs = nowMs;

      const delta = Math.min(clock.getDelta(), 0.1);
      const props = propsRef.current;

      // Handle Theme Updates
      if (prevTheme !== props.visualTheme) {
        prevTheme = props.visualTheme;
        applyThemeAtmosphere(props.visualTheme);
      }

      // Handle live NEPSE Monolith index texture updates
      if (
        prevNepseIndex !== props.marketSummary.nepseIndex ||
        prevNepseChangePct !== props.marketSummary.nepseChangePercent
      ) {
        prevNepseIndex = props.marketSummary.nepseIndex;
        prevNepseChangePct = props.marketSummary.nepseChangePercent;
        const nextTex = createNepseMonolithTexture(prevNepseIndex, prevNepseChangePct);
        screenMat.map = nextTex;
        screenMat.needsUpdate = true;
        monolithTex.dispose();
        monolithTex = nextTex;
      }

      // Handle Volatility Heatmap Overlay Toggle
      if (prevVolatilityOverlay !== props.volatilityHeatmapOverlay) {
        prevVolatilityOverlay = !!props.volatilityHeatmapOverlay;
        stockItems.forEach((item) => {
          if (props.volatilityHeatmapOverlay) {
            const vol = computeStock30DayVolatility(item.stock);
            item.bodyMat.color.setHex(vol.colorNum);
            item.bodyMat.emissive.setHex(vol.emissiveNum);
            item.bodyMat.emissiveIntensity = vol.emissiveIntensity;
            item.edgeMat.color.setHex(vol.wireframeColorNum);
          } else {
            const matchesSector = !props.selectedSector || item.stock.sector === props.selectedSector;
            item.bodyMat.color.setHex(matchesSector ? item.defaultBodyColor : 0x1e293b);
            item.bodyMat.emissive.setHex(matchesSector ? item.defaultEmissive : 0x0f172a);
            item.bodyMat.emissiveIntensity = matchesSector ? item.defaultEmissiveIntensity : 0.02;
            item.edgeMat.color.setHex(matchesSector ? item.defaultEdgeColor : 0x334155);
          }
        });
      }

      // Handle Camera Preset Changes (also triggers when re-clicking active preset via nonce)
      if (prevPreset !== props.cameraPreset || prevPresetNonce !== props.cameraPresetNonce) {
        prevPreset = props.cameraPreset;
        prevPresetNonce = props.cameraPresetNonce;
        updateCameraPreset(props.cameraPreset);
      }

      // Handle Selected Stock Changes
      const currentSelectedSymbol = props.selectedStock ? props.selectedStock.symbol : null;
      if (prevSelectedSymbol !== currentSelectedSymbol) {
        prevSelectedSymbol = currentSelectedSymbol;
        if (props.selectedStock) {
          const item = stockItems.get(props.selectedStock.symbol);
          if (item) {
            targetLookAt.copy(item.targetPos);
            radius = 28;
            phi = 0.85;
          }
        } else {
          targetLookAt.set(0, 2, 0);
          radius = 52;
        }
      }

      // Recompute transforms & hydrate/update meshes when stocks, layout, metric, exploded, or sector changed
      const stocksUpdated = prevStocksRef !== props.stocks;
      const sectorChanged = prevSector !== props.selectedSector;
      const layoutChanged =
        stocksUpdated ||
        prevLayout !== props.layoutMode ||
        prevMetric !== props.metricMode ||
        prevExploded !== props.explodedView ||
        sectorChanged;

      if (layoutChanged) {
        prevStocksRef = props.stocks;
        prevLayout = props.layoutMode;
        prevMetric = props.metricMode;
        prevExploded = props.explodedView;
        prevSector = props.selectedSector;

        const newTransforms = calculateLayout(
          props.stocks,
          props.layoutMode,
          props.metricMode,
          props.explodedView
        );

        let sectorSumX = 0;
        let sectorSumZ = 0;
        let sectorCount = 0;

        props.stocks.forEach((st) => {
          const trans = newTransforms.get(st.symbol) || {
            position: [0, 1.5, 0] as [number, number, number],
            size: [2.7, 3.0, 2.7] as [number, number, number],
            color: '#10b981',
          };
          ensureStockMesh(st, trans);

          if (props.selectedSector && st.sector === props.selectedSector) {
            sectorSumX += trans.position[0];
            sectorSumZ += trans.position[2];
            sectorCount++;
          }
        });

        // Spotlight selected sector cluster cleanly when user filters by sector
        if (sectorChanged && !props.selectedStock) {
          if (props.selectedSector && sectorCount > 0) {
            targetLookAt.set(sectorSumX / sectorCount, 2.5, sectorSumZ / sectorCount);
            radius = 36;
          } else if (!props.selectedSector) {
            targetLookAt.set(0, 2, 0);
            radius = 52;
          }
        }
      }

      // Auto-rotation in drone or idle mode
      if (props.autoRotate && !isDragging) {
        theta += delta * 0.12;
      }

      // Smooth Camera Damping (Directive 336)
      const targetCamX = targetLookAt.x + radius * Math.sin(phi) * Math.sin(theta);
      const targetCamY = targetLookAt.y + radius * Math.cos(phi);
      const targetCamZ = targetLookAt.z + radius * Math.sin(phi) * Math.cos(theta);

      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 4.5, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 4.5, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 4.5, delta);

      currentLookAt.x = THREE.MathUtils.damp(currentLookAt.x, targetLookAt.x, 5.0, delta);
      currentLookAt.y = THREE.MathUtils.damp(currentLookAt.y, targetLookAt.y, 5.0, delta);
      currentLookAt.z = THREE.MathUtils.damp(currentLookAt.z, targetLookAt.z, 5.0, delta);

      camera.lookAt(currentLookAt);

      // Monolith Gentle Beacon Animation
      spireMesh.rotation.y += delta * 0.4;
      spireMesh.position.y = 4.7 + Math.sin(clock.getElapsedTime() * 1.8) * 0.15;
      screenMesh.rotation.y -= delta * 0.15; // Slow cylindrical banner roll

      // Raycasting Hover Detection
      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(raycastableMeshes, false);
      let newHovered: string | null = null;
      if (intersects.length > 0) {
        const mesh = intersects[0].object as any;
        if (mesh.stockData) {
          newHovered = mesh.stockData.symbol;
        }
      }

      if (newHovered !== hoveredSymbol) {
        hoveredSymbol = newHovered;
        if (hoveredSymbol) {
          spatialAudio.playHover();
          dom.style.cursor = 'pointer';
          const match = stockItems.get(hoveredSymbol);
          if (match) {
            setHoveredStockData(match.stock);
          }
        } else {
          dom.style.cursor = 'default';
          setHoveredStockData(null);
        }
      }

      // Smooth Interpolation of Stock Blocks & Sector Visibility
      stockItems.forEach((item, sym) => {
        const isSelected = props.selectedStock?.symbol === sym;
        const isHovered = hoveredSymbol === sym;
        const matchesSector = !props.selectedSector || item.stock.sector === props.selectedSector;

        // Position damping
        const targetY = isHovered ? item.targetPos.y + 0.6 : item.targetPos.y;
        item.group.position.x = THREE.MathUtils.damp(item.group.position.x, item.targetPos.x, 6.0, delta);
        item.group.position.y = THREE.MathUtils.damp(item.group.position.y, targetY, 6.0, delta);
        item.group.position.z = THREE.MathUtils.damp(item.group.position.z, item.targetPos.z, 6.0, delta);

        // Scale damping with sector fading
        const targetScaleFactor = matchesSector ? (isHovered || isSelected ? 1.06 : 1.0) : 0.4;
        const targetSx = item.targetScale.x * targetScaleFactor;
        const targetSy = item.targetScale.y * (matchesSector ? 1.0 : 0.2);
        const targetSz = item.targetScale.z * targetScaleFactor;

        item.currentScale.x = THREE.MathUtils.damp(item.currentScale.x, targetSx, 6.0, delta);
        item.currentScale.y = THREE.MathUtils.damp(item.currentScale.y, targetSy, 6.0, delta);
        item.currentScale.z = THREE.MathUtils.damp(item.currentScale.z, targetSz, 6.0, delta);

        item.group.scale.copy(item.currentScale);

        // Keep contact shadow flush with floor y=0.02
        item.contactShadow.position.y = -item.group.position.y + 0.02;

        // Pulse selected outline
        if (isSelected) {
          const pulse = 1.0 + Math.sin(clock.getElapsedTime() * 6.0) * 0.05;
          item.glowOutline.scale.set(pulse, 1.0, pulse);
        } else {
          item.glowOutline.scale.set(1, 1, 1);
        }
      });

      // Rendering: Standard or Stereoscopic XR
      const renderW = renderer.domElement.clientWidth || container.clientWidth;
      const renderH = renderer.domElement.clientHeight || container.clientHeight;
      if (renderW > 0 && renderH > 0) {
        if (props.xrStereoMode) {
          const halfW = Math.floor(renderW / 2);
          const eyeSep = 0.8;
          const rightVec = new THREE.Vector3();
          camera.getWorldDirection(rightVec);
          rightVec.cross(camera.up).normalize().multiplyScalar(eyeSep);

          cameraLeft.position.copy(camera.position).sub(rightVec);
          cameraLeft.lookAt(currentLookAt);
          renderer.setViewport(0, 0, halfW, renderH);
          renderer.setScissor(0, 0, halfW, renderH);
          renderer.setScissorTest(true);
          renderer.render(scene, cameraLeft);

          cameraRight.position.copy(camera.position).add(rightVec);
          cameraRight.lookAt(currentLookAt);
          renderer.setViewport(halfW, 0, halfW, renderH);
          renderer.setScissor(halfW, 0, halfW, renderH);
          renderer.setScissorTest(true);
          renderer.render(scene, cameraRight);

          renderer.setScissorTest(false);
        } else {
          renderer.setViewport(0, 0, renderW, renderH);
          renderer.render(scene, camera);
        }
      }

      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);

      if (resizeObserver) resizeObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      dom.removeEventListener('mousemove', onMouseMove);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('click', onClick);
      window.removeEventListener('resize', onResize);

      // Clean shared geometry & material disposal
      sharedBoxGeo.dispose();
      sharedCapGeo.dispose();
      sharedEdgeGeo.dispose();
      sharedShadowGeo.dispose();
      sharedShadowMat.dispose();
      stockItems.forEach((item) => {
        item.bodyMat.dispose();
        item.capMat.dispose();
        item.edgeMat.dispose();
      });
      renderer.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []); // Run once on mount

  const activeTargetStock = hoveredStockData || selectedStock;
  const activeStockVol = activeTargetStock ? computeStock30DayVolatility(activeTargetStock) : null;

  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden select-none">
      {webglError ? (
        <NepseSpatialFloor2D
          stocks={stocks}
          selectedSector={selectedSector}
          layoutMode={layoutMode}
          metricMode={metricMode}
          selectedStock={selectedStock}
          onSelectStock={onSelectStock}
          marketSummary={marketSummary}
          explodedView={explodedView}
          cameraPreset={cameraPreset}
          autoRotate={autoRotate}
          xrStereoMode={xrStereoMode}
          visualTheme={visualTheme}
          volatilityHeatmapOverlay={volatilityHeatmapOverlay}
        />
      ) : (
        /* 3D WebGL Canvas */
        <div
          ref={mountRef}
          className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
        />
      )}

      {/* Floating 3D Volatility Heatmap In-Scene HUD (Top-Right) */}
      <div className="absolute top-4 right-5 z-20 flex flex-col items-end gap-2.5 pointer-events-none">
        {/* Toggle Button & High-Risk Counter */}
        <div className="flex items-center gap-2 pointer-events-auto">
          {onToggleVolatilityHeatmap && (
            <button
              type="button"
              onClick={() => {
                onToggleVolatilityHeatmap();
                spatialAudio.playTick();
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-medium flex items-center gap-2 shadow-lg backdrop-blur-md transition-all active:scale-95 cursor-pointer ${
                volatilityHeatmapOverlay
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-rose-950/30 ring-1 ring-rose-500/40'
                  : 'bg-stone-900/80 hover:bg-stone-850 text-stone-300 hover:text-white border-stone-800'
              }`}
              title="Toggle 3D 30-Day Volatility Standard Deviation Heatmap"
            >
              <Flame className={`w-3.5 h-3.5 ${volatilityHeatmapOverlay ? 'text-rose-400 animate-pulse' : 'text-stone-400'}`} />
              <span>3D Volatility Heatmap</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${
                  volatilityHeatmapOverlay
                    ? 'bg-rose-500 text-black'
                    : 'bg-stone-800 text-stone-400'
                }`}
              >
                {volatilityHeatmapOverlay ? 'Active' : 'Off'}
              </span>
            </button>
          )}
        </div>

        {/* Volatility Heatmap Legend & Aggregate Metrics (offset cleanly when right-side Quick Action rail is present) */}
        {volatilityHeatmapOverlay && (
          <div className="p-3 rounded-xl bg-stone-950/90 border border-stone-800/90 shadow-2xl backdrop-blur-md text-xs font-mono w-72 pointer-events-auto animate-in fade-in slide-in-from-top-2 duration-200 sm:mr-48">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-stone-800 text-[11px]">
              <span className="text-stone-400 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                <span>Risk Distribution (30D)</span>
              </span>
              <span className="text-stone-300 font-bold tabular-nums">
                Mean: <span className="text-amber-400">{universeVolMetrics.marketMeanStdDev.toFixed(1)}%</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 mb-2.5">
              {VOLATILITY_HEATMAP_LEGEND.map((tier) => (
                <div
                  key={tier.tier}
                  className="flex items-center gap-1.5 px-2 py-1 rounded bg-stone-900/70 border border-stone-800/60 text-[10px]"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0 shadow-sm"
                    style={{ backgroundColor: tier.color }}
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="font-bold text-stone-200 truncate">{tier.label}</span>
                    <span className="text-stone-400 text-[9px]">{tier.range}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[11px]">
              <span className="text-rose-300 text-[10px]">High/Extreme Risk Assets:</span>
              <span className="font-bold text-rose-400 tabular-nums">
                {universeVolMetrics.highRiskCount + universeVolMetrics.extremeRiskCount} / {universeVolMetrics.totalAssets}
              </span>
            </div>
          </div>
        )}

        {/* Live Hover/Select 30D Volatility Card */}
        {activeTargetStock && activeStockVol && (
          <div className="p-3 rounded-xl bg-stone-950/90 border border-stone-800/90 shadow-2xl backdrop-blur-md text-xs font-mono w-72 pointer-events-auto sm:mr-48">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-stone-800">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-white">{activeTargetStock.symbol}</span>
                <span className="text-[10px] text-stone-400 truncate max-w-[110px]">{activeTargetStock.sector}</span>
              </div>
              <span
                className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider"
                style={{
                  backgroundColor: `${activeStockVol.colorHex}20`,
                  color: activeStockVol.colorHex,
                  border: `1px solid ${activeStockVol.colorHex}50`,
                }}
              >
                {activeStockVol.riskTier} RISK
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] mb-2">
              <div className="p-1.5 rounded bg-stone-900/60 border border-stone-800/60">
                <span className="text-[9px] text-stone-500 uppercase block">30D Std Dev</span>
                <span
                  className="font-bold text-sm tabular-nums"
                  style={{ color: activeStockVol.colorHex }}
                >
                  {activeStockVol.stdDev30D.toFixed(1)}%
                </span>
              </div>
              <div className="p-1.5 rounded bg-stone-900/60 border border-stone-800/60">
                <span className="text-[9px] text-stone-500 uppercase block">Annualized Vol</span>
                <span className="font-bold text-sm text-stone-200 tabular-nums">
                  {activeStockVol.annualizedVol.toFixed(1)}%
                </span>
              </div>
            </div>

            <div className="text-[10px] text-stone-400 flex items-center justify-between">
              <span>52W: रू {activeTargetStock.low52w} - {activeTargetStock.high52w}</span>
              <button
                type="button"
                onClick={() => {
                  onSelectStock(activeTargetStock);
                  spatialAudio.playSelect(activeTargetStock.changePercent >= 0);
                }}
                className="text-sky-400 hover:text-sky-300 flex items-center gap-1 hover:underline cursor-pointer"
              >
                <Eye className="w-3 h-3" />
                <span>Inspect</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Persistent Floating Quick Action Menu (Docked Right Side of View) */}
      <aside
        aria-label="Quick Action Menu"
        className="absolute right-5 top-1/2 -translate-y-1/2 z-30 pointer-events-auto flex flex-col gap-1.5 w-44 p-2 rounded-2xl bg-stone-950/92 border border-stone-800/90 shadow-2xl backdrop-blur-md"
      >
        <div className="px-2 py-1 border-b border-stone-800/80 flex items-center justify-between">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-stone-400">
            Quick Action
          </span>
          {lastUpdatedLabel && (
            <span className="text-[9px] font-mono text-emerald-400 tabular-nums">
              {lastUpdatedLabel}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            if (onRefreshData) onRefreshData();
            spatialAudio.playTick();
          }}
          disabled={isRefreshing}
          className="w-full px-2.5 py-2 rounded-xl bg-stone-900/90 hover:bg-stone-800 border border-stone-800 hover:border-sky-500/40 text-left text-xs font-mono text-stone-200 hover:text-white flex items-center gap-2 transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
          title="Refresh live NEPSE market data, quotes, and floorsheet"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-sky-400 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span className="truncate">{isRefreshing ? 'Syncing...' : 'Refresh Data'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (onOpenMarketAlerts) onOpenMarketAlerts();
            spatialAudio.playTick();
          }}
          className="w-full px-2.5 py-2 rounded-xl bg-stone-900/90 hover:bg-stone-800 border border-stone-800 hover:border-amber-500/40 text-left text-xs font-mono text-stone-200 hover:text-white flex items-center justify-between gap-2 transition-all active:scale-95 cursor-pointer"
          title="View live volatility surges, block trades & regulatory alerts"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Bell className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">Market Alerts</span>
          </span>
          {marketAlertCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold tabular-nums shrink-0">
              {marketAlertCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            if (onToggleFullscreen) onToggleFullscreen();
            spatialAudio.playTransition();
          }}
          className={`w-full px-2.5 py-2 rounded-xl border text-left text-xs font-mono flex items-center gap-2 transition-all active:scale-95 cursor-pointer ${
            isFullscreen
              ? 'bg-sky-500/20 border-sky-500/50 text-sky-200 font-semibold'
              : 'bg-stone-900/90 hover:bg-stone-800 border-stone-800 hover:border-emerald-500/40 text-stone-200 hover:text-white'
          }`}
          title="Toggle Fullscreen Mode for the Spatial Market View"
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          )}
          <span className="truncate">{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Mode'}</span>
        </button>
      </aside>
    </div>
  );
};
