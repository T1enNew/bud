import { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildPlantModel, disposePlantModel, type ModelOptions } from './plant-model';
import { WIND, applyWind, windUniforms } from './plant-wind';

interface Props {
  model: ModelOptions;
}

interface Engine {
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  renderer: T.WebGLRenderer;
  env: T.Texture;
  pivot: T.Group;
  plantModel?: T.Group;
  wind: ReturnType<typeof windUniforms>;
  enterProgress: number;
  targetCamPos: T.Vector3;
  targetLookAt: T.Vector3;
  currentLookAt: T.Vector3;
}

const TARGET_FPS = 36;

/**
 * Auto-rotating, wind-swaying 3D plant stage built specifically for the Login /
 * Register showcase. Uses a transparent WebGL canvas so the 3D pot and foliage
 * blend smoothly into the botanical greenhouse backdrop without hard edges.
 */
export default function AuthPlantStage3D({ model }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof window === 'undefined') return;

    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'low-power',
      });
    } catch {
      setFallback(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setClearColor(0x000000, 0);

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(34, 1, 0.05, 30);
    camera.position.set(1.7, 1.18, 2.55);

    const hemi = new T.HemisphereLight('#FFF9EB', '#59705A', 2.45);
    scene.add(hemi);

    const sun = new T.DirectionalLight('#FFF0CF', 2.9);
    sun.position.set(3.2, 5.2, 3.8);
    scene.add(sun);

    const rim = new T.DirectionalLight('#CBE6DC', 1.45);
    rim.position.set(-3.2, 2.4, -2.6);
    scene.add(rim);

    const pmrem = new T.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();

    const pivot = new T.Group();
    scene.add(pivot);

    const wind = windUniforms();
    wind.uWindBend.value = WIND.breeze.bend;
    wind.uWindFlutter.value = WIND.breeze.flutter;

    const engine: Engine = {
      scene,
      camera,
      renderer,
      env,
      pivot,
      wind,
      enterProgress: 1,
      targetCamPos: new T.Vector3(1.7, 1.18, 2.55),
      targetLookAt: new T.Vector3(0, 0.44, 0),
      currentLookAt: new T.Vector3(0, 0.44, 0),
    };
    engineRef.current = engine;

    const canvas = renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    el.appendChild(canvas);

    const handleResize = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      renderer.render(scene, camera);
    };
    handleResize();
    const ro = new ResizeObserver(handleResize);
    ro.observe(el);

    const onLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    canvas.addEventListener('webglcontextlost', onLost);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let onScreen = true;
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!onScreen || document.hidden) return;
      if (now - last < 1000 / TARGET_FPS) return;
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;

      if (!reducedMotion) {
        pivot.rotation.y += dt * 0.38;
        wind.uWindTime.value += dt * WIND.breeze.speed;
      }

      if (engine.enterProgress < 1) {
        engine.enterProgress = Math.min(1, engine.enterProgress + dt * 2.4);
        const eased = 1 - Math.pow(1 - engine.enterProgress, 3);
        const s = 0.84 + eased * 0.16;
        pivot.scale.setScalar(s);
        pivot.position.y = (1 - eased) * -0.14;
      }

      const camLerp = Math.min(1, dt * 4.5);
      camera.position.lerp(engine.targetCamPos, camLerp);
      engine.currentLookAt.lerp(engine.targetLookAt, camLerp);
      camera.lookAt(engine.currentLookAt);

      renderer.render(scene, camera);
    };

    const io = new IntersectionObserver((entries) => {
      onScreen = entries.some((entry) => entry.isIntersecting);
    });
    io.observe(el);

    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      if (engine.plantModel) {
        pivot.remove(engine.plantModel);
        disposePlantModel(engine.plantModel);
      }
      env.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    if (engine.plantModel) {
      engine.pivot.remove(engine.plantModel);
      disposePlantModel(engine.plantModel);
    }

    const built = buildPlantModel(model);
    built.traverse((obj) => {
      if (!(obj instanceof T.Mesh)) return;
      const material = obj.material as T.MeshStandardMaterial;
      if (material?.userData?.glossy) {
        material.envMap = engine.env;
        material.envMapIntensity = 0.95;
        material.needsUpdate = true;
      }
    });
    applyWind(built.getObjectByName('plant'), engine.wind);

    // Measure the built plant + pot so every stage & species stays perfectly framed.
    const box = new T.Box3().setFromObject(built);
    const size = box.getSize(new T.Vector3());
    const center = box.getCenter(new T.Vector3());
    const maxDim = Math.max(size.y * 1.15, size.x, size.z, 1.05);
    const dist = Math.max(2.15, Math.min(3.95, maxDim * 2.15));

    engine.targetLookAt.set(0, center.y + 0.04, 0);
    engine.targetCamPos.set(dist * 0.48, center.y + dist * 0.34, dist * 0.88);

    engine.plantModel = built;
    engine.pivot.add(built);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      engine.enterProgress = 1;
      engine.pivot.scale.setScalar(1);
      engine.pivot.position.y = 0;
      engine.camera.position.copy(engine.targetCamPos);
      engine.currentLookAt.copy(engine.targetLookAt);
      engine.camera.lookAt(engine.currentLookAt);
    } else {
      engine.enterProgress = 0;
      engine.pivot.scale.setScalar(0.84);
      engine.pivot.position.y = -0.14;
    }

    engine.renderer.render(engine.scene, engine.camera);
  }, [
    model.stage,
    model.progress,
    model.health,
    model.form,
    model.fruitShape,
    model.fruitColor,
    model.flowerColor,
    model.decoration,
  ]);

  if (fallback) {
    return (
      <div className="auth-3d-fallback" aria-hidden="true">
        <svg viewBox="0 0 120 120" width="96" height="96">
          <path d="M60 96V46" stroke="#2D6A3E" strokeWidth="4" strokeLinecap="round" />
          <path
            d="M60 58c0-18 14-30 30-28-1 16-12 28-30 28Z"
            fill="#56A868"
            stroke="#2D6A3E"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M60 70c0-14-11-24-24-22 1 13 9 22 24 22Z"
            fill="#86C98E"
            stroke="#2D6A3E"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path d="M38 96h44" stroke="#9C6B3B" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  return <div ref={hostRef} className="auth-3d-canvas" />;
}
