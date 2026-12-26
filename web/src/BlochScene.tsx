import { useEffect, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { gateRotation, rotateBlochVector, smoothstep, type GateRotation, type Vec3 } from "./quantum";

type BlochSceneProps = {
  keyVectors: Vec3[];
  probeKeyVectors?: Vec3[][];
  gateSequence: string[];
  gateErrorEpsilon: number;
  targetVector: Vec3 | null;
  solved: boolean;
  replayNonce: number;
  speed: number;
  reviewStep: number | null;
  resetView: number;
  onGate: (index: number) => void;
  onAnimationNearEnd: () => void;
  onAnimationComplete: () => void;
};

const COLORS = [0x28ebff, 0xffc25c, 0xde91ff];
const CORAL = 0xff486c;
const UP = new THREE.Vector3(0, 1, 0);
const RADIUS = 1;
const HOME = new THREE.Vector3(3.2, 2.25, 4.2);

function world([x, y, z]: Vec3) {
  return new THREE.Vector3(x, z, -y).multiplyScalar(RADIUS);
}

export default function BlochScene(props: BlochSceneProps) {
  const mount = useRef<HTMLDivElement>(null);
  const live = useRef(props);
  useLayoutEffect(() => { live.current = props; });

  useEffect(() => {
    const host = mount.current!;
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
    camera.position.copy(HOME);
    camera.lookAt(0, 0, 0);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minZoom = 0.7;
    controls.maxZoom = 1.65;
    controls.rotateSpeed = 0.75;
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(3, 5, 4);
    const globe = sphere();
    scene.add(new THREE.AmbientLight(0xeafaff, 1.45), light, globe);

    const glow = glowTexture();
    const target = arrow(CORAL, glow, true);
    const probes = COLORS.map((color) => arrow(color, glow));
    const bullseye = marker();
    const axis = rotationAxis();
    const trailGroup = new THREE.Group();
    scene.add(trailGroup, target, bullseye, axis, ...probes);

    let dirty = true;
    const resize = () => {
      const { width, height } = host.getBoundingClientRect();
      if (width < 1 || height < 1) return;
      const unit = 1.39 / Math.min(width, height);
      camera.left = -unit * width;
      camera.right = -camera.left;
      camera.bottom = -unit * height;
      camera.top = -camera.bottom;
      camera.updateProjectionMatrix();
      const size = Math.max(.18, 63 / Math.min(width, height));
      globe.children.forEach((item) => {
        if (item instanceof THREE.Sprite) item.scale.set(size * 2, size, 1);
      });
      renderer.setSize(width, height, false);
      dirty = true;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    let frame = 0;
    let previous: BlochSceneProps | undefined;
    let rotations: GateRotation[] = [];
    let tracks: Track[] = [];
    let playhead = 0;
    let lastTime = 0;
    let activeGate = -1;
    let playing = false;
    let revealed = false;
    let solvedAt = 0;

    function loadRun(p: BlochSceneProps) {
      disposeObjects(trailGroup);
      trailGroup.clear();
      rotations = p.gateSequence.map((name) => {
        const { axis, angle } = gateRotation(name);
        return { axis, angle: angle * (1 + p.gateErrorEpsilon) };
      });
      const inputs = p.probeKeyVectors ?? [p.keyVectors];
      tracks = inputs.map((states, i) => makeTrack(states, rotations, COLORS[i], trailGroup));
      target.visible = bullseye.visible = Boolean(p.targetVector);
      if (p.targetVector) {
        const point = world(p.targetVector);
        target.quaternion.setFromUnitVectors(UP, point.clone().normalize());
        bullseye.position.copy(point);
      }
      activeGate = -1;
      playhead = 0;
      playing = rotations.length > 0;
      revealed = false;
      solvedAt = lastTime = 0;
    }

    function showPosition(turns: number, inspecting: boolean) {
      const index = Math.min(rotations.length - 1, Math.floor(turns));
      const angleFraction = smoothstep(turns - index);
      probes.forEach((probe, i) => {
        const track = tracks[i];
        probe.visible = Boolean(track);
        if (!track) return;
        const state = turns >= rotations.length
          ? track.states[rotations.length]
          : rotateBlochVector(track.states[index], rotations[index], angleFraction);
        probe.quaternion.setFromUnitVectors(UP, world(state).normalize());
        track.trails.forEach((mesh, n) => {
          if (!mesh) return;
          const fraction = n < index ? 1 : n > index ? 0 : angleFraction;
          const triangles = mesh.geometry.index!.count / 3;
          mesh.geometry.setDrawRange(0, Math.round(triangles * fraction) * 3);
          mesh.visible = fraction > 0;
        });
      });
      const guideIndex = inspecting ? turns - 1 : index;
      axis.visible = guideIndex >= 0 && (playing || inspecting);
      if (axis.visible) axis.quaternion.setFromUnitVectors(UP, world(rotations[guideIndex].axis).normalize());
    }

    function render(time: number) {
      const p = live.current;
      if (!previous || p.replayNonce !== previous.replayNonce || p.keyVectors !== previous.keyVectors ||
        p.probeKeyVectors !== previous.probeKeyVectors || p.targetVector !== previous.targetVector) {
        loadRun(p);
        dirty = true;
      }
      if (previous && p.resetView !== previous.resetView) {
        controls.reset();
        dirty = true;
      }
      if (p.solved !== previous?.solved) {
        solvedAt = p.solved ? time : 0;
        dirty = true;
      }
      if (previous?.reviewStep !== p.reviewStep) dirty = true;
      previous = p;

      if (playing) {
        const count = rotations.length;
        const duration = Math.max(1450, count * 1000);
        if (lastTime) playhead = Math.min(count, playhead + (time - lastTime) * p.speed * count / duration);
        lastTime = time;
        const index = Math.min(count - 1, Math.floor(playhead));
        if (index !== activeGate) {
          activeGate = index;
          p.onGate(index);
        }
        if (!revealed && playhead >= count - 0.14) {
          revealed = true;
          p.onAnimationNearEnd();
        }
        if (playhead >= count) {
          playing = false;
          p.onAnimationComplete();
        }
        dirty = true;
      }
      if (dirty) showPosition(Math.min(rotations.length, p.reviewStep ?? playhead), p.reviewStep !== null);
      const moved = controls.update();
      const pulse = solvedAt > 0 && time - solvedAt < 850;
      if (dirty || moved || pulse) {
        bullseye.quaternion.copy(camera.quaternion);
        bullseye.scale.setScalar(1 + (pulse ? 0.45 * Math.sin((time - solvedAt) / 850 * Math.PI) : 0));
        renderer.render(scene, camera);
        dirty = false;
      }
      frame = requestAnimationFrame(render);
    }
    frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      disposeObjects(scene);
      renderer.dispose();
      host.removeChild(renderer.domElement);
    };
  }, []);

  return <div className="sceneMount" data-testid="bloch-scene" aria-label="Interactive Bloch sphere. Drag to orbit." ref={mount} />;
}

type Track = { states: Vec3[]; trails: Array<THREE.Mesh | null> };

// Every partial pulse follows its signed physical rotation, even for turns beyond 180°.
class PulseArc extends THREE.Curve<THREE.Vector3> {
  constructor(private start: Vec3, private rotation: GateRotation) {
    super();
  }

  getPoint(t: number, point = new THREE.Vector3()) {
    return point.copy(world(rotateBlochVector(this.start, this.rotation, t)));
  }

  // Angular speed is constant on the circle, so arc length is proportional to t.
  getPointAt(t: number, point?: THREE.Vector3) {
    return this.getPoint(t, point);
  }
}

function makeTrack(states: Vec3[], rotations: GateRotation[], color: number, group: THREE.Group): Track {
  const trails = rotations.map((rotation, i) => {
    if (Math.abs(rotation.angle) < 1e-9 || world(states[i]).cross(world(rotation.axis)).lengthSq() < 1e-12) return null;
    const arc = new PulseArc(states[i], rotation);
    const segments = Math.min(2048, Math.max(48, Math.ceil(Math.abs(rotation.angle) * 36)));
    const geometry = new THREE.TubeGeometry(arc, segments, 0.012, 7, false);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color, depthWrite: false, transparent: true, opacity: .9,
    }));
    mesh.renderOrder = 5;
    group.add(mesh);
    return mesh;
  });
  return { states, trails };
}

function disposeObjects(group: THREE.Object3D) {
  const textures = new Set<THREE.Texture>();
  group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (material && "map" in material && material.map instanceof THREE.Texture) textures.add(material.map);
      material?.dispose();
    }
  });
  textures.forEach((texture) => texture.dispose());
}

function sphere() {
  const group = new THREE.Group();
  // A transparent shell with a brighter rim keeps the vectors legible through the grid.
  const shell = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 96, 64), new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 normalView;
      void main() {
        normalView = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 normalView;
      void main() {
        vec3 n = normalize(normalView);
        float edge = 1.0 - clamp(n.z, 0.0, 1.0);
        float light = pow(max(0.0, dot(n, normalize(vec3(-0.5,0.8,0.4)))), 18.0);
        vec3 ocean = mix(vec3(0.008,0.045,0.25), vec3(0.0,0.38,0.63), n.y * 0.45 + 0.45);
        vec3 tint = ocean + vec3(0.11,0.77,1.0)*pow(edge,2.1) + vec3(0.2,0.55,0.8)*light;
        gl_FragColor = vec4(tint, 0.24 + 0.65*pow(edge, 2.0) + 0.24*light);
        #include <colorspace_fragment>
      }`,
  }));
  shell.renderOrder = 2;
  group.add(shell);

  const guide = new THREE.LineBasicMaterial({ color: 0x61ceff, transparent: true, opacity: .31, depthWrite: false });
  const major = new THREE.LineBasicMaterial({ color: 0x8fe4ff, transparent: true, opacity: .62, depthWrite: false });
  const circle = (fn: (t: number) => Vec3, material = guide) => {
    const points = Array.from({ length: 160 }, (_, i) => world(fn(i / 160 * Math.PI * 2)));
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), material);
    line.renderOrder = 1;
    group.add(line);
  };
  for (const latitude of [-60, -30, 0, 30, 60]) {
    const z = Math.sin(latitude * Math.PI / 180);
    const r = Math.cos(latitude * Math.PI / 180);
    circle((t) => [r * Math.cos(t), r * Math.sin(t), z], latitude ? guide : major);
  }
  for (let lon = 0; lon < 180; lon += 30) {
    const angle = lon * Math.PI / 180;
    circle((t) => [Math.cos(angle) * Math.sin(t), Math.sin(angle) * Math.sin(t), Math.cos(t)]);
  }
  const axes: [Vec3, string, string][] = [
    [[1, 0, 0], "+x", "−x"], [[0, 1, 0], "+y", "−y"], [[0, 0, 1], "|0⟩", "|1⟩"],
  ];
  for (const [vector, positive, negative] of axes) {
    const point = world(vector);
    const endpoints = [point.clone().multiplyScalar(-1.18), point.clone().multiplyScalar(1.18)];
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(endpoints), major));
    for (const sign of [1, -1]) {
      const label = textSprite(sign > 0 ? positive : negative);
      label.position.copy(point).multiplyScalar(sign * 1.32);
      group.add(label);
    }
  }
  group.add(new THREE.Mesh(new THREE.SphereGeometry(.037), new THREE.MeshBasicMaterial({ color: 0xe5ffff })));
  return group;
}

function textSprite(text: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 240;
  canvas.height = 120;
  const ctx = canvas.getContext("2d")!;
  ctx.font = "bold 70px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.strokeStyle = "#020724";
  ctx.lineWidth = 9;
  ctx.strokeText(text, 120, 60);
  ctx.fillStyle = "#e4f5ff";
  ctx.fillText(text, 120, 60);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false }));
  sprite.scale.set(.39, .195, 1);
  sprite.renderOrder = 12;
  return sprite;
}

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "#fff");
  gradient.addColorStop(.23, "rgba(255,255,255,.46)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function arrow(color: number, glow: THREE.Texture, isTarget = false) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: .65, roughness: .28,
  });
  const radius = isTarget ? .011 : .018;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, .83, 18), material);
  shaft.position.y = .415;
  const head = new THREE.Mesh(new THREE.ConeGeometry(isTarget ? .044 : .055, .147, 24), material);
  head.position.y = .89;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(.04, 24, 16), material);
  tip.position.y = RADIUS;
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({
    color, map: glow, transparent: true, opacity: .8, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  }));
  flare.scale.setScalar(.34);
  flare.renderOrder = 8;
  flare.position.copy(tip.position);
  group.add(shaft, head, tip, flare);
  return group;
}

function marker() {
  const group = new THREE.Group();
  for (const [radius, width] of [[.078, .011], [.129, .005]]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + width, 64),
      new THREE.MeshBasicMaterial({ color: CORAL, transparent: true, depthTest: false, depthWrite: false }),
    );
    ring.renderOrder = 9;
    group.add(ring);
  }
  return group;
}

function rotationAxis() {
  const points = [new THREE.Vector3(0, -1.14, 0), new THREE.Vector3(0, 1.14, 0)];
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineDashedMaterial({ color: 0xffeca4, dashSize: .042, gapSize: .037, depthTest: false, transparent: true }),
  );
  line.computeLineDistances();
  line.renderOrder = 4;
  return line;
}
