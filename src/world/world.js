// 把所有东西组装成一个世界：灯光、桌面、棋盘、道具、特效。
import * as THREE from 'three';
import { bake, noise3D, WALNUT, TILEWOOD, GOBO, SOFTBOX } from '../gfx/bake.js';
import { noiseU, pieceMaterials, rifleMaterials, FINISHES } from '../gfx/materials.js';
import { buildHall } from './hall.js';
import { Board, C4 } from './board.js';
import { ChessSet } from './set.js';
import { Clock, Sheet, cable, pencil, softShadow, table, TABLE_Y } from './props.js';
import { Laser, Glow, blast, puff, Debris, Motes, Sparks } from './fx.js';
import { roundGeometry, SCALE } from './rifle.js';

/* 「复盘」涂装用的记谱贴图：R 通道红笔，G 通道墨水 */
function scriptTexture(fontReady) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024;
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  fontReady.then(() => {
    const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 1024);
    const L = ['1.d4  d5  2.c4  e6', '3.Nc3  Nf6  4.Bg5', 'Nbd7  5.cxd5  exd5', '6.Nxd5 ??  Nxd5', '7.Bxd8  Bb4+', '8.Qd2  Bxd2+  9.Kxd2'];
    c.font = '700 128px Caveat, cursive'; c.textBaseline = 'middle'; c.fillStyle = '#0f0';
    L.forEach((s, i) => { const y = 85 + i * 170.6; c.fillStyle = '#0f0'; c.fillText(s, 18 + ((i * 37) % 60), y); c.fillRect(0, y + 74, 1024, 2); });
    c.globalCompositeOperation = 'lighter'; c.strokeStyle = '#f00'; c.lineWidth = 11; c.beginPath(); c.ellipse(200, 85 + 3 * 170.6, 196, 74, -0.03, 0.3, 6.7); c.stroke();
    t.needsUpdate = true;
  });
  return t;
}

export function createWorld(renderer, fontReady) {
  noiseU.value = noise3D(32);
  const tex = {
    walnut: bake(renderer, WALNUT, 2048, 1408), tile: bake(renderer, TILEWOOD, 1024),
    gobo: bake(renderer, GOBO, 512, 512, { wrap: THREE.ClampToEdgeWrapping }), soft: bake(renderer, SOFTBOX, 128, 128, { wrap: THREE.ClampToEdgeWrapping }),
  };
  const hall = buildHall(renderer);
  const scene = new THREE.Scene();
  scene.environment = hall.env; scene.environmentIntensity = 0.95;
  scene.background = hall.bg; scene.backgroundIntensity = 0.8;

  /* 主光：窗外的太阳，带窗棂投影 */
  const key = new THREE.SpotLight(0xffdfb4, 6.4, 0, 0.29, 0.25, 0);
  key.position.set(-34, 30, -15); key.target.position.set(0.4, 0, 0.3); key.castShadow = true; key.map = tex.gobo;
  key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 25; key.shadow.camera.far = 70; key.shadow.bias = -0.00035; key.shadow.normalBias = 0.012; key.shadow.radius = 2.2;
  scene.add(key, key.target);
  const led = new THREE.PointLight(0xff2a14, 0, 5, 1.7); led.position.set(C4.x, 0.85, C4.z); scene.add(led); // 弃兵的红灯，也兼爆炸闪光
  const studio = new THREE.DirectionalLight(0xcfe0ff, 0); studio.position.set(6, 4, 7); scene.add(studio);

  const M = pieceMaterials(), script = scriptTexture(fontReady);
  const rw = rifleMaterials(script), rb = rifleMaterials(script);
  rw.apply(FINISHES[0]); rb.apply(FINISHES[1]);

  const board = new Board(tex, fontReady); scene.add(board.group);
  scene.add(table(tex));
  const set = new ChessSet(M, rw, rb); scene.add(set.group);

  const clock = new Clock({ brass: rw.brass }, fontReady);
  clock.group.position.set(-7.7, TABLE_Y, -1.5); clock.group.rotation.y = 0.62; scene.add(clock.group);
  const cs = softShadow(3.3, 1.0, 0.8, 0.75); cs.position.set(-7.7, TABLE_Y + 0.006, -1.5); cs.rotation.y = 0.62; scene.add(cs);
  const bs = softShadow(9.44, 9.44, 0.9, 0.8); bs.position.y = TABLE_Y + 0.004; scene.add(bs);
  scene.add(cable(new THREE.Vector3(-6.35, TABLE_Y + 0.12, -1.9), new THREE.Vector3(-4.86, -0.14, 0.5)));
  const sheet = new Sheet(fontReady); sheet.mesh.position.set(7.9, TABLE_Y, 1.9); sheet.mesh.rotation.y = -0.2; scene.add(sheet.mesh);
  const ss = softShadow(3.3, 4.6, 0.35, 0.45); ss.position.set(7.9, TABLE_Y + 0.003, 1.9); ss.rotation.y = -0.2; scene.add(ss);
  const pen = pencil(); pen.rotation.set(Math.PI / 2, 0, 0.5); pen.position.set(10.15, TABLE_Y + 0.088, 0.3); scene.add(pen);

  const lasers = [new Laser(), new Laser()]; lasers.forEach((l) => scene.add(l.group));
  const glow = new Glow([7, 0.4, 0.15], 0.5); scene.add(glow.mesh);
  const flash = new Glow([9, 5.4, 2.2], 0.9, 1); scene.add(flash.mesh);
  const boom = blast(), smoke = puff(), debris = new Debris(), sparks = new Sparks(); scene.add(boom.mesh, smoke.mesh, debris.mesh, sparks.mesh);
  const motes = new Motes(key); motes.u.gobo.value = tex.gobo; scene.add(motes.mesh);

  /* 飞出去的那发「兵」 */
  const bullet = new THREE.Group(); const bm = new THREE.Mesh(roundGeometry(32), rw.shot); bm.rotation.z = -Math.PI / 2; bullet.add(bm); bullet.scale.setScalar(SCALE * 1.35); bullet.visible = false; bm.castShadow = true; scene.add(bullet);
  const trail = new Laser(); trail.u.col.value.setRGB(1.1, 0.9, 0.6); trail.dot.mesh.visible = false; scene.add(trail.mesh);

  /* 下一手的提示圈 */
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, uniforms: { t: { value: 0 }, k: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 v; uniform float t,k; void main(){ float r=length(v), p=fract(t*.55); float a=smoothstep(.022,.0,abs(r-.42))*.95+smoothstep(.02,.0,abs(r-.42-p*.3))*(1.-p)*.7; gl_FragColor=vec4(vec3(1.5,1.2,.72),a*k); }',
  }));
  const dest = mark.clone(); dest.material = mark.material.clone();
  dest.material.fragmentShader = 'varying vec2 v; uniform float t,k; void main(){ vec2 q=abs(v); float m=max(q.x,q.y); float c=smoothstep(.47,.455,m)*smoothstep(.41,.425,m)*step(.25,min(q.x,q.y)); float d=smoothstep(.13,.11,length(v))*(.65+.35*sin(t*4.)); gl_FragColor=vec4(vec3(1.5,1.2,.72),(c+d*.8)*k); }';
  mark.position.y = dest.position.y = 0.012; mark.renderOrder = dest.renderOrder = 6; scene.add(mark, dest);

  return { scene, tex, key, led, studio, board, set, clock, sheet, lasers, glow, flash, boom, smoke, debris, sparks, motes, bullet, trail, mark, dest, rw, rb, M };
}
