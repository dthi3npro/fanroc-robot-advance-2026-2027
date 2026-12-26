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

    // 3D Routed Wiring Harness hugging exact inner walls (X=±92) & ceiling shelf (Z=143)
    // Dynamic S5 cable follows hook_servo live when #climb slider moves 0..240 mm!
    let wireGroup = null;
    let s5WireMesh = null;
    const wireMat = col => new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 });
    const buildTube = (pts, r = 1.6) => new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2]))),
      24, r, 6, false
    );
    const updateS5Wire = (climbS = 0) => {
      if (!s5WireMesh) return;
      const hy = -15.6 + AXIS[1] * climbS;
      const hz = 438.0 + AXIS[2] * climbS;
      // Neatly routed up inside right wall (X=92) -> across crossbar -> into hook_servo!
      const pts = [
        [ 38, -20, 146],
        [ 92, -16, 146],
        [ 92,  -8, 250 + climbS * 0.35],
        [ 92,  -4 + AXIS[1] * climbS * 0.7, 360 + AXIS[2] * climbS * 0.7],
        [ 86,   0 + AXIS[1] * climbS, 418 + AXIS[2] * climbS],
        [ 32,  -6 + AXIS[1] * climbS, 424 + AXIS[2] * climbS],
        [  0,  hy, hz],
      ];
      s5WireMesh.geometry.dispose();
      s5WireMesh.geometry = buildTube(pts, 1.5);
    };
    if (isAdv) {
      wireGroup = new THREE.Group();
      const addWire = (pts, col, r = 1.6) => wireGroup.add(new THREE.Mesh(buildTube(pts, r), wireMat(col)));
      // Power (+7.4V red & GND black): battery (-54,-37,35) -> power_switch (-92,-80,61) -> board (-36,-35,146)
      addWire([[-78,-42,36],[-92,-56,42],[-92,-76,60]], 0xdc2626, 2.2);
      addWire([[-92,-76,64],[-92,-62,102],[-92,-44,144],[-38,-38,146]], 0xdc2626, 2.2);
      addWire([[-74,-34,36],[-90,-34,76],[-90,-34,143],[-38,-32,146]], 0x111827, 2.2);
      // PS2 6-pin ribbon: board (+38,-22,147) -> receiver (+58,-22,147)
      addWire([[38,-22,147],[48,-22,147],[58,-22,147]], 0x2563eb, 2.0);
      // M1 (motor_l: -102,57,52) & M2 (motor_r: +102,57,52) hugging inner walls X=±92
      addWire([[-38,  0,145],[-92, 12,143],[-92, 44,100],[-96, 56, 62]], 0xef4444, 1.6);
      addWire([[ 38,  0,145],[ 92, 12,143],[ 92, 44,100],[ 96, 56, 62]], 0xef4444, 1.6);
      // M3 (intake_motor: -108,88,90) hugging left wall
      addWire([[-38, -6,145],[-92, 16,143],[-92, 68,118],[-102, 86, 92]], 0xf97316, 1.8);
      // M4 (climb_motor JGY-370: +122,28,303) hugging right wall up to motor
      addWire([[ 38, -8,146],[ 92, 10,152],[ 92, 24,240],[ 96, 28,292],[118, 28,300]], 0xf97316, 2.0);
      // S1 (gate_servo: 78,-80,114) tucked under front-right shelf
      addWire([[ 38,-44,145],[ 84,-56,142],[ 84,-76,124]], 0xeab308, 1.4);
      // S2 (chute_servo: -35,-118,203) neat loop up to chute servo
      addWire([[-22,-48,147],[-32,-84,158],[-35,-112,188]], 0xeab308, 1.5);
      // S3 (flag_servo: -86,-114,169) & S4 (latch_servo: -61,-150,351 routed up along parallelogram arm!)
      addWire([[-38,-44,146],[-84,-68,150],[-86,-106,168]], 0xeab308, 1.5);
      addWire([[-38,-48,147],[-92,-88,162],[-108,-122,210],[-108,-124,300],[-104,-132,358],[-68,-148,354]], 0xfacc15, 1.4);
      // S5 (hook_servo dynamic cable!)
      s5WireMesh = new THREE.Mesh(new THREE.BufferGeometry(), wireMat(0xfacc15));
      wireGroup.add(s5WireMesh);
      updateS5Wire(0);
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
        updateS5Wire(s);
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
