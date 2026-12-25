import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  applyStationHighlight,
  buildDataRig,
  buildStudioEnvironment,
  getCameraPresetPose,
  toSelectionInfo,
  type BuiltDataRig,
} from '../lib/visual3d/sceneBuilder';
import type { Visual3DCameraPreset, Visual3DDataset, Visual3DSelectionInfo } from '../lib/visual3d/types';

export interface Scene3DCanvasHandle {
  captureSnapshot: () => string | null;
}

interface Scene3DCanvasProps {
  dataset: Visual3DDataset;
  cameraPreset: Visual3DCameraPreset;
  presetVersion: number;
  selectedId: string | null;
  onSelect: (info: Visual3DSelectionInfo | null) => void;
  onHover?: (info: Visual3DSelectionInfo | null) => void;
}

// Module-scope reusable math objects to guarantee zero GC allocations inside tick loop
const _pointer = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
_raycaster.layers.set(1);

function detectSoftwareWebGL(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export const Scene3DCanvas = forwardRef<Scene3DCanvasHandle, Scene3DCanvasProps>(function Scene3DCanvas(
  { dataset, cameraPreset, presetVersion, selectedId, onSelect, onHover },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Store callbacks & active state in refs so React re-renders never tear down WebGLRenderer
  const onSelectRef = useRef(onSelect);
  const onHoverRef = useRef(onHover);
  const datasetRef = useRef(dataset);
  const selectedIdRef = useRef(selectedId);
  const presetRef = useRef(cameraPreset);

  onSelectRef.current = onSelect;
  onHoverRef.current = onHover;
  datasetRef.current = dataset;
  selectedIdRef.current = selectedId;
  presetRef.current = cameraPreset;

  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    isSoftwareGl: boolean;
    maxAnisotropy: number;
    dataRig: BuiltDataRig | null;
    camTargetPos: THREE.Vector3 | null;
    camTargetLook: THREE.Vector3 | null;
    requestRender: () => void;
  } | null>(null);

  useImperativeHandle(ref, () => ({
    captureSnapshot: () => {
      const eng = engineRef.current;
      if (!eng) return null;
      eng.controls.update();
      // Draw immediately before reading drawing buffer (buffer clears after presentation)
      eng.renderer.render(eng.scene, eng.camera);
      return eng.renderer.domElement.toDataURL('image/png');
    },
  }));

  // One-time WebGLRenderer, RoomEnvironment, Studio Rig & Controls initialization
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = Math.max(container.clientWidth, 300);
    const initH = Math.max(container.clientHeight, 300);
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.2, 120);

    // Mandatory procedural RoomEnvironment reflections on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const studioRig = buildStudioEnvironment(scene, isSoftwareGl, maxAnisotropy);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minPolarAngle = 0.14;
    controls.minDistance = 5.5;
    controls.maxDistance = 68;
    controls.target.set(0, 1.65, 0.1);

    // Initial dataset rig
    const initialRig = buildDataRig(datasetRef.current, isSoftwareGl, maxAnisotropy, isSoftwareGl);
    scene.add(initialRig.group);
    const initialPose = getCameraPresetPose(presetRef.current, initialRig.stageWidth, initW / initH);
    camera.position.copy(initialPose.position);
    controls.target.copy(initialPose.target);
    controls.update();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Coalesced on-demand renderer + fenceSync pacing on software WebGL
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const eng = engineRef.current;
        let needsAnotherFrame = false;

        if (eng) {
          // Smooth exponential bar height transitions on GPU
          if (eng.dataRig) {
            for (const st of eng.dataRig.stations) {
              for (const bar of st.animatedBars) {
                const diff = Math.abs(bar.currentHeight - bar.targetHeight);
                if (diff > 0.003) {
                  bar.currentHeight = isSoftwareGl
                    ? bar.targetHeight
                    : THREE.MathUtils.damp(bar.currentHeight, bar.targetHeight, 8.5, dt);
                  bar.shaft.scale.y = bar.direction * Math.max(bar.minHeight, bar.currentHeight);
                  bar.crown.position.y = bar.baseY + bar.direction * Math.max(bar.minHeight, bar.currentHeight);
                  needsAnotherFrame = true;
                } else if (diff > 0) {
                  bar.currentHeight = bar.targetHeight;
                  bar.shaft.scale.y = bar.direction * Math.max(bar.minHeight, bar.currentHeight);
                  bar.crown.position.y = bar.baseY + bar.direction * Math.max(bar.minHeight, bar.currentHeight);
                }
              }
            }
          }

          // Smooth damped camera preset transitions (canceled automatically on user drag)
          if (eng.camTargetPos && eng.camTargetLook) {
            if (isSoftwareGl) {
              camera.position.copy(eng.camTargetPos);
              controls.target.copy(eng.camTargetLook);
              eng.camTargetPos = null;
              eng.camTargetLook = null;
            } else {
              camera.position.x = THREE.MathUtils.damp(camera.position.x, eng.camTargetPos.x, 6.5, dt);
              camera.position.y = THREE.MathUtils.damp(camera.position.y, eng.camTargetPos.y, 6.5, dt);
              camera.position.z = THREE.MathUtils.damp(camera.position.z, eng.camTargetPos.z, 6.5, dt);
              controls.target.x = THREE.MathUtils.damp(controls.target.x, eng.camTargetLook.x, 6.5, dt);
              controls.target.y = THREE.MathUtils.damp(controls.target.y, eng.camTargetLook.y, 6.5, dt);
              controls.target.z = THREE.MathUtils.damp(controls.target.z, eng.camTargetLook.z, 6.5, dt);

              const distPos = camera.position.distanceTo(eng.camTargetPos);
              const distLook = controls.target.distanceTo(eng.camTargetLook);
              if (distPos < 0.03 && distLook < 0.03) {
                camera.position.copy(eng.camTargetPos);
                controls.target.copy(eng.camTargetLook);
                eng.camTargetPos = null;
                eng.camTargetLook = null;
              } else {
                needsAnotherFrame = true;
              }
            }
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsAnotherFrame) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    engineRef.current = {
      renderer,
      scene,
      camera,
      controls,
      isSoftwareGl,
      maxAnisotropy,
      dataRig: initialRig,
      camTargetPos: null,
      camTargetLook: null,
      requestRender,
    };

    // Cancel any scripted camera glide the instant the user interacts
    const onControlStart = () => {
      if (engineRef.current) {
        engineRef.current.camTargetPos = null;
        engineRef.current.camTargetLook = null;
      }
    };
    const onControlChange = () => requestRender();
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // ResizeObserver keeps camera aspect crisp across mobile/tablet/desktop resizes & rotations
    let lastAspect = initW / initH;
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, Math.floor(entry.contentRect.width));
      const h = Math.max(200, Math.floor(entry.contentRect.height));
      const nextAspect = w / h;
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      const eng = engineRef.current;
      if (eng?.dataRig && Math.abs(nextAspect - lastAspect) > 0.18) {
        lastAspect = nextAspect;
        const pose = getCameraPresetPose(presetRef.current, eng.dataRig.stageWidth, nextAspect);
        eng.camTargetPos = pose.position;
        eng.camTargetLook = pose.target;
      }
      requestRender();
    });
    resizeObserver.observe(container);

    // Throttled pointer raycasting for hover & click inspection
    let lastHoverAt = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let hoveredId: string | null = null;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickStation = () => {
      const rig = engineRef.current?.dataRig;
      if (!rig || rig.hitBoxes.length === 0) return null;
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(rig.hitBoxes, false);
      if (hits.length === 0) return null;
      const idx = hits[0].object.userData.stationIndex as number | undefined;
      if (idx === undefined) return null;
      return rig.stations[idx] || null;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverAt < 50) return;
      lastHoverAt = now;
      updatePointer(ev);
      const st = pickStation();
      const nextId = st?.id ?? null;
      if (nextId !== hoveredId) {
        hoveredId = nextId;
        renderer.domElement.style.cursor = st ? 'pointer' : 'grab';
        const rig = engineRef.current?.dataRig;
        if (rig) {
          applyStationHighlight(rig.stations, selectedIdRef.current ?? hoveredId);
          requestRender();
        }
        onHoverRef.current?.(st ? toSelectionInfo(st.item, datasetRef.current) : null);
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownX = ev.clientX;
      pointerDownY = ev.clientY;
    };

    const onPointerUp = (ev: PointerEvent) => {
      // Ignore camera orbit drags; only trigger selection on crisp taps/clicks
      const moved = Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY);
      if (moved > 6) return;
      updatePointer(ev);
      const st = pickStation();
      if (st) {
        onSelectRef.current(toSelectionInfo(st.item, datasetRef.current));
      } else {
        onSelectRef.current(null);
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Trigger initial render frame
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      engineRef.current?.dataRig?.dispose();
      studioRig.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
  }, []);

  // Rebuild data rig seamlessly whenever mode / timeframe / data source changes
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;

    if (eng.dataRig) {
      eng.scene.remove(eng.dataRig.group);
      eng.dataRig.dispose();
    }

    const nextRig = buildDataRig(dataset, eng.isSoftwareGl, eng.maxAnisotropy, eng.isSoftwareGl);
    eng.scene.add(nextRig.group);
    eng.dataRig = nextRig;
    applyStationHighlight(nextRig.stations, selectedIdRef.current);

    // Gently re-frame camera when stage width changes noticeably
    const pose = getCameraPresetPose(presetRef.current, nextRig.stageWidth, eng.camera.aspect);
    eng.camTargetPos = pose.position;
    eng.camTargetLook = pose.target;
    eng.requestRender();
  }, [dataset]);

  // Apply explicit camera preset clicks
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !eng.dataRig || presetVersion === 0) return;
    const pose = getCameraPresetPose(cameraPreset, eng.dataRig.stageWidth, eng.camera.aspect);
    eng.camTargetPos = pose.position;
    eng.camTargetLook = pose.target;
    eng.requestRender();
  }, [cameraPreset, presetVersion]);

  // Update highlight ring & plaque when selected item changes
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !eng.dataRig) return;
    applyStationHighlight(eng.dataRig.stations, selectedId);
    eng.requestRender();
  }, [selectedId]);

  return <div ref={mountRef} className="w-full h-full touch-none select-none" />;
});
