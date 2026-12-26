// Upgraded interactive 3D viewer for Robot Advance FAnRoC 2026–2027 (Open-Source MIT)
(() => {
  const CAR = ['rack', 'slide_in_r', 'slide_in_l', 'hook_r', 'hook_l', 'hook_latch_r', 'hook_latch_l', 'idler_r', 'idler_l', 'crossbar', 'drive_bracket', 'hook_servo', 'trolley'];
  const MID = ['slide_mid_r', 'slide_mid_l'];
  const ROLL = [0, 1, 2].map(k => [k ? 'roller' + k : 'roller', 'bands' + k, 'axle' + k, 'pulley' + k]);
  const AXIS = [0, -0.087347, 0.996178];

  const FORMEX5 = new Set(['deck', 'side_l', 'side_r']);
  const FORMEX3 = new Set(['ceiling', 'lift_guide', 'lift_hood', 'tier1_floor', 'tier1_front', 'tier1_guide_l', 'tier1_guide_r', 'hopper_back', 'hopper_floor', 'funnel_l', 'funnel_r', 'chute_servo_plate']);
  const PRINT3D = new Set(['roller', 'roller1', 'roller2', 'pulley0', 'pulley1', 'pulley2', 'scoop', 'tier1_gate', 'tier1_ramp', 'chute', 'chute_arm', 'chute_rod', 'chute_hinge_l', 'chute_hinge_r', 'link_lo', 'link_hi', 'holder', 'latch', 'rack', 'pinion', 'hook_r', 'hook_l', 'hook_latch_r', 'hook_latch_l', 'drive_bracket', 'climb_bracket']);
  const XRAY_HIDE = new Set(['side_l', 'slide_out_l', 'slide_mid_l', 'slide_in_l', 'wheel_l']);

  function getMat(n) {
    if (FORMEX5.has(n)) return 'formex5';
    if (FORMEX3.has(n)) return 'formex3';
    if (PRINT3D.has(n)) return 'print3d';
    return 'elec';
  }
  const MAT_LABELS = {
    formex5: 'Formex 5 mm (CNC)',
    formex3: 'Formex 3 mm (CNC / cắt tay)',
    print3d: 'In 3D (PLA / PETG)',
    elec:    'Điện tử & Cơ khí mua ngoài',
  };

  function bg() {
    const th = document.documentElement.dataset.theme;
    const dark = th === 'dark' || (th !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    return new THREE.Color(dark ? 0x162019 : 0xedf3ed);
  }

  async function build(el) {
    const msg = el.querySelector('.vmsg');
    if (!window.THREE || !THREE.OrbitControls) {
      if (msg) msg.textContent = 'Không tải được thư viện 3D Three.js.';
      return;
    }
    const base = el.dataset.model;
    const isAdv = base === 'm/robot';
    let meta, buf;
    try {
      meta = await (await fetch(base + '.json')).json();
      const r = await fetch(base + '.txt');
      if (!r.ok) throw new Error('fetch');
      const reader = r.body.getReader(), dec = new TextDecoder();
      let txt = '', got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        txt += dec.decode(value, { stream: true });
        got += value.length;
        if (msg) msg.textContent = 'Đang tải bản 3D… ' + Math.round(got / 1024) + ' KB';
      }
      const bin = atob(txt.trim());
      buf = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) buf[k] = bin.charCodeAt(k);
    } catch (e) {
      if (msg) msg.textContent = 'Không tải được bản 3D. Thử tải lại trang.';
      return;
    }

    const V = meta.verts, T3 = meta.tris * 3;
    const P = new Float32Array(buf.buffer, 0, V * 3);
    const N = new Float32Array(buf.buffer, V * 12, V * 3);
    const I = new Uint32Array(buf.buffer, V * 24, T3);

    const canvas = el.querySelector('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;

    const scene = new THREE.Scene();
    scene.background = bg();
    const root = new THREE.Group();
    root.rotation.x = -Math.PI / 2;
    scene.add(root);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7a6e, 0.85));
    const sun = new THREE.DirectionalLight(0xffffff, 0.78);
    sun.position.set(0.6, 1.1, 0.85);
    scene.add(sun);

    const parts = {};
    const allMeshes = [];
    for (const b of meta.bodies) {
      const [v0, vn] = b.v, [i0, inn] = b.i;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P.slice(v0 * 3, (v0 + vn) * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(N.slice(v0 * 3, (v0 + vn) * 3), 3));
      const idx = new Uint32Array(inn);
      for (let k = 0; k < inn; k++) idx[k] = I[i0 + k] - v0;
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: new THREE.Color(b.c), roughness: 0.6, metalness: 0.06 }));
      m.userData.partName = b.n;
      const grp = new THREE.Group();
      grp.add(m);
      root.add(grp);
      parts[b.n] = grp;
      allMeshes.push(m);
    }

    const [lo, hi] = meta.box;
    const c = lo.map((v, k) => (v + hi[k]) / 2);
    const size = Math.max(...hi.map((v, k) => v - lo[k]));
    const target = new THREE.Vector3(c[0], c[2], -c[1]);
    const camera = new THREE.PerspectiveCamera(32, 1, size / 100, size * 20);
    const controls = new THREE.OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.target.copy(target);
    const home = () => {
      camera.position.set(target.x + size * 1.18, target.y + size * 0.72, target.z + size * 1.52);
      controls.target.copy(target);
      controls.update();
    };
    home();
    root.updateMatrixWorld(true);

    // Rollers spin about their own centres
    const spinners = [];
    if (isAdv) {
      ROLL.forEach(names => {
        const g = parts[names[0]];
        if (!g) return;
        const box = new THREE.Box3().setFromObject(parts[names[1]] ? parts[names[1]].children[0] : g.children[0]);
        const local = root.worldToLocal(box.getCenter(new THREE.Vector3()));
        const piv = new THREE.Group();
        piv.position.copy(local);
        root.add(piv);
        for (const nn of names) {
          const gg = parts[nn];
          if (!gg) continue;
          root.remove(gg);
          gg.position.sub(local);
          piv.add(gg);
        }
        spinners.push([piv, -1]);
      });
    }

    // Pinion turns as rack moves (56.5 mm per revolution)
    let pin = null;
    if (parts.pinion) {
      const box = new THREE.Box3().setFromObject(parts.pinion.children[0]);
      const cc = root.worldToLocal(box.getCenter(new THREE.Vector3()));
      pin = new THREE.Group();
      pin.position.copy(cc);
      root.add(pin);
      root.remove(parts.pinion);
      parts.pinion.position.sub(cc);
      pin.add(parts.pinion);
    }

    // Tier 1 gate pivot
    let gateP = null, gateOn = false, gateA = 0;
    if (parts.tier1_gate) {
      gateP = new THREE.Group();
      gateP.position.set(0, -80.04, 119.76);
      root.add(gateP);
      root.remove(parts.tier1_gate);
      parts.tier1_gate.position.set(0, 80.04, -119.76);
      gateP.add(parts.tier1_gate);
    }

    // 3D Routed Wiring Harness inside Robot Advance (ThingBot Mèo -> M1..M4, S1..S5, PS2, 2x18650)
    let wireGroup = null;
    if (isAdv) {
      wireGroup = new THREE.Group();
      const addWire = (pts, colorHex, r = 2.0) => {
        const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
        wireGroup.add(new THREE.Mesh(
          new THREE.TubeGeometry(curve, 22, r, 6, false),
          new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 })
        ));
      };
      // Power (red/black): Battery (-55,-35,32) -> Switch -> ThingBot (0,-35,142)
      addWire([[-55,-35,36],[-88,-35,70],[-88,-35,138],[-28,-35,142]], 0xdc2626, 2.5);
      addWire([[-45,-35,36],[-80,-30,72],[-80,-30,136],[-20,-30,142]], 0x111827, 2.5);
      // PS2 6-pin cable: ThingBot -> Receiver (60,-35,142)
      addWire([[24,-35,144],[42,-35,144],[56,-35,144]], 0x2563eb, 2.2);
      // M1 & M2 (TT drive motors left/right)
      addWire([[-28,-15,138],[-90,10,120],[-92,55,70],[-105,60,42]], 0xef4444, 1.8);
      addWire([[ 28,-15,138],[ 90,10,120],[ 92,55,70],[ 105,60,42]], 0xef4444, 1.8);
      // M3 (25GA-370 intake motor back left)
      addWire([[-24,-10,138],[-90,30,135],[-92,95,105],[-115,95,78]], 0xf97316, 2.0);
      // M4 (JGY-370 6V worm climb motor right side)
      addWire([[ 28,-10,140],[ 90, 5,180],[ 92,35,280],[ 122,35,298]], 0xf97316, 2.2);
      // S1 (SG90 Tier 1 gate), S2 (MG996R Tier 2 chute), S3/S4 (Flag servos left), S5 (Trolley service loop!)
      addWire([[ 26,-45,142],[ 84,-68,122]], 0xeab308, 1.6);                          // S1
      addWire([[  0,-45,146],[  0,-60,210],[  0,-90,235]], 0xeab308, 1.8);           // S2
      addWire([[-30,-45,144],[-92,-80,155],[-118,-105,172]], 0xeab308, 1.8);         // S3/S4
      addWire([[ 24,-25,146],[ 86,-10,240],[ 65,-10,330],[ 12,-5,420]], 0xfacc15, 1.8); // S5 (service loop)
      root.add(wireGroup);
    }

    let spin = false, xrayOn = false, activeFilter = 'all', selectedPart = null, need = true, last = 0;

    function applyVisuals() {
      if (!isAdv) return;
      for (const [name, grp] of Object.entries(parts)) {
        const match = activeFilter === 'all' || getMat(name) === activeFilter;
        const dim = !match || (xrayOn && XRAY_HIDE.has(name));
        grp.traverse(o => {
          if (!o.isMesh) return;
          o.material.transparent = dim;
          o.material.opacity = dim ? 0.13 : 1;
          o.material.depthWrite = !dim;
          o.material.emissive.setHex(selectedPart === name ? 0x552200 : 0x000000);
        });
      }
      need = true;
    }

    // Click-to-inspect badge
    const badge = el.querySelector('.part-badge');
    const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
    let downPos = null;
    canvas.addEventListener('pointerdown', e => { downPos = [e.clientX, e.clientY]; });
    canvas.addEventListener('pointerup', e => {
      if (!isAdv || !downPos) return;
      if (Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]) > 6) { downPos = null; return; }
      downPos = null;
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(allMeshes, false);
      if (hits.length) {
        const pn = hits[0].object.userData.partName;
        selectedPart = pn;
        if (badge) {
          badge.hidden = false;
          badge.innerHTML = `<strong>${pn}</strong><span>${MAT_LABELS[getMat(pn)]}</span>`;
        }
      } else {
        selectedPart = null;
        if (badge) badge.hidden = true;
      }
      applyVisuals();
    });

    const fit = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      need = true;
    };
    new ResizeObserver(fit).observe(canvas);
    fit();
    controls.addEventListener('change', () => { need = true; });

    const loop = t => {
      const dt = Math.min(0.05, (t - last) / 1000 || 0);
      last = t;
      if (spin) {
        for (const [p, s] of spinners) p.rotation.x += s * dt * 6.0; // realistic ~57 RPM
        need = true;
      }
      if (gateP) {
        const tg = gateOn ? (-95 * Math.PI / 180) : 0;
        if (Math.abs(tg - gateA) > 1e-3) {
          gateA += Math.sign(tg - gateA) * Math.min(Math.abs(tg - gateA), dt * 2.8); // smooth SG90
          gateP.rotation.x = gateA;
          need = true;
        }
      }
      if (controls.update()) need = true;
      if (need) { renderer.render(scene, camera); need = false; }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    if (msg) msg.remove();

    const climb = el.querySelector('#climb');
    if (climb) {
      climb.addEventListener('input', () => {
        const s = +climb.value;
        for (const n of CAR) parts[n]?.position.set(0, AXIS[1] * s, AXIS[2] * s);
        for (const n of MID) parts[n]?.position.set(0, AXIS[1] * s / 2, AXIS[2] * s / 2);
        if (pin) pin.rotation.y = (s / 56.5) * Math.PI * 2;
        need = true;
      });
    }

    el.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const a = b.dataset.act;
      if (a === 'reset') {
        home();
        if (climb) { climb.value = 0; climb.dispatchEvent(new Event('input')); }
        selectedPart = null;
        if (badge) badge.hidden = true;
        applyVisuals();
      }
      if (a === 'spin') {
        spin = !spin;
        b.textContent = spin ? 'Dừng roller' : 'Bật roller';
        b.classList.toggle('active', spin);
      }
      if (a === 'gate') {
        gateOn = !gateOn;
        b.textContent = gateOn ? 'Đóng cửa tầng 1' : 'Mở cửa tầng 1';
        b.classList.toggle('active', gateOn);
      }
      if (a === 'xray') {
        xrayOn = !xrayOn;
        b.textContent = xrayOn ? 'Tắt mặt cắt X-Ray' : 'Mặt cắt X-Ray';
        b.classList.toggle('active', xrayOn);
        applyVisuals();
      }
      if (a === 'wires' && wireGroup) {
        wireGroup.visible = !wireGroup.visible;
        b.textContent = wireGroup.visible ? 'Ẩn dây điện 3D' : 'Hiện dây điện 3D';
        b.classList.toggle('active', wireGroup.visible);
        need = true;
      }
      if (a === 'filter') {
        activeFilter = b.dataset.val;
        el.querySelectorAll('button[data-act="filter"]').forEach(x => x.classList.toggle('active', x === b));
        applyVisuals();
      }
    });

    new MutationObserver(() => { scene.background = bg(); need = true; }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { io.unobserve(e.target); build(e.target); }
  }), { rootMargin: '300px' });
  document.querySelectorAll('.viewer').forEach(v => io.observe(v));
})();
