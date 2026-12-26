// Upgraded interactive 3D viewer for Robot Advance V2 FAnRoC 2026–2027 (Full Luật V4 · Open-Source MIT)
(() => {
  const CAR = ['mast_sleeve_l', 'mast_sleeve_r', 'hook_r', 'hook_l', 'hook_latch_r', 'hook_latch_l', 'idler_r', 'idler_l', 'crossbar', 'drive_bracket', 'hook_servo', 'trolley'];
  const MID = [];
  const ROLL = [0, 1, 2].map(k => [k ? 'roller' + k : 'roller', 'bands' + k, 'axle' + k, 'pulley' + k]);
  const AXIS = [0, 0, 1];

  const FORMEX5 = new Set(['deck', 'side_l', 'side_r']);
  const FORMEX3 = new Set(['ceiling', 'lift_guide', 'lift_hood', 'tier1_floor', 'tier1_front', 'tier1_guide_l', 'tier1_guide_r', 'hopper_back', 'hopper_floor', 'funnel_l', 'funnel_r', 'chute_servo_plate']);
  const PRINT3D = new Set(['bracket_fl', 'bracket_fr', 'bracket_bl', 'bracket_br', 'roller', 'roller1', 'roller2', 'pulley0', 'pulley1', 'pulley2', 'scoop', 'intake_bracket', 'tier1_gate', 'tier1_ramp', 'tier1_link_rod', 'chute', 'chute_arm', 'chute_rod', 'chute_hinge_l', 'chute_hinge_r', 'link_lo', 'link_hi', 'holder', 'mast_sleeve_l', 'mast_sleeve_r', 'winch_spool', 'ratchet_gear', 'ratchet_pawl', 'hook_r', 'hook_l', 'hook_latch_r', 'hook_latch_l', 'drive_bracket', 'climb_bracket']);
  const XRAY_HIDE = new Set(['side_l', 'mast_l', 'mast_sleeve_l', 'wheel_fl', 'wheel_bl']);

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

    // Winch spool + ratchet gear rotate together as climb moves (75.4 mm belt per rev)
    let winchPiv = null;
    if (parts.winch_spool) {
      winchPiv = new THREE.Group();
      winchPiv.position.set(123, 16.0, 330.0);
      root.add(winchPiv);
      for (const wn of ['winch_spool', 'ratchet_gear']) {
        if (!parts[wn]) continue;
        root.remove(parts[wn]);
        parts[wn].position.set(-123, -16.0, -330.0);
        winchPiv.add(parts[wn]);
      }
    }
    let beltMesh = parts.climb_belt ? parts.climb_belt.children[0] : null;

    // Luật V4 Legal Start Bounding Box (300 x 300 x 850 mm wireframe)
    let legalBox = null;
    if (isAdv) {
      const boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(300, 300, 850));
      const boxMat = new THREE.LineBasicMaterial({ color: 0x06b6d4 });
      legalBox = new THREE.LineSegments(boxGeo, boxMat);
      legalBox.position.set(0, -22, 425);
      legalBox.visible = false;
      root.add(legalBox);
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

    // 4-bar parallel flag arm animation (keeps flag 100% vertical while dipping!)
    let flagAnimOn = false, flagA = 0;
    const linkLoP = new THREE.Group(), linkHiP = new THREE.Group(), flagHeadP = new THREE.Group();
    const PIV_LO = [-117.5, -124.5, 168.0], PIV_HI = [-107.0, -124.5, 208.0], ARM_L = 220.0;
    if (isAdv && parts.link_lo && parts.link_hi && parts.holder) {
      linkLoP.position.set(...PIV_LO); root.add(linkLoP);
      root.remove(parts.link_lo); parts.link_lo.position.set(-PIV_LO[0], -PIV_LO[1], -PIV_LO[2]); linkLoP.add(parts.link_lo);
      linkHiP.position.set(...PIV_HI); root.add(linkHiP);
      root.remove(parts.link_hi); parts.link_hi.position.set(-PIV_HI[0], -PIV_HI[1], -PIV_HI[2]); linkHiP.add(parts.link_hi);
      root.add(flagHeadP);
      for (const fn of ['holder', 'flag_eva_pads', 'flag']) {
        if (!parts[fn]) continue;
        root.remove(parts[fn]);
        flagHeadP.add(parts[fn]);
      }
    }

    // 3D Routed Wiring Harness hugging exact inner walls (X=±92) & fixed aluminum mast (Z=650)
    // Dynamic S5 cable follows hook_servo live when #climb winch pulls robot UP 0..120 mm!
    let wireGroup = null;
    let s5WireMesh = null;
    const wireMat = col => new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 });
    const buildTube = (pts, r = 1.6) => new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2]))),
      24, r, 6, false
    );
    const updateS5Wire = (climbS = 0) => {
      if (!s5WireMesh) return;
      const dz = -climbS;
      const hz = 643.0 + dz;
      // Routed up fixed right aluminum mast (X=96) -> across crossbar -> into hook_servo!
      const pts = [
        [ 38, -20, 146],
        [ 92, -16, 146],
        [ 96,   2, 340],
        [ 96,   2, 520 + dz * 0.5],
        [ 86,   0, 622 + dz],
        [ 32,  -6, 628 + dz],
        [  0, -15, hz],
      ];
      s5WireMesh.geometry.dispose();
      s5WireMesh.geometry = buildTube(pts, 1.5);
    };
    if (isAdv) {
      wireGroup = new THREE.Group();
      const addWire = (pts, col, r = 1.6) => wireGroup.add(new THREE.Mesh(buildTube(pts, r), wireMat(col)));
      // Power (+7.4V red & GND black): 2x18650 battery (-36,-15,58) -> power_switch (-92,-80,61) -> ThingBot board (-36,-35,146)
      addWire([[-58,-22,58],[-90,-52,60],[-92,-76,61]], 0xdc2626, 2.2);
      addWire([[-92,-76,65],[-92,-62,102],[-92,-44,144],[-38,-38,146]], 0xdc2626, 2.2);
      addWire([[-54,-12,58],[-90,-26,82],[-90,-34,143],[-38,-32,146]], 0x111827, 2.2);
      // PS2 6-pin ribbon: board (+38,-22,147) -> receiver (+58,-22,147)
      addWire([[38,-22,147],[48,-22,147],[58,-22,147]], 0x2563eb, 2.0);
      // M1..M4: 4x DC TT 1:48 Mecanum motors (FL, FR, BL, BR) neatly hugging inner walls X=±92
      addWire([[-38,-14,145],[-92,-28,140],[-92,-56, 70],[-100,-68, 32]], 0xef4444, 1.5); // M1 FL
      addWire([[ 38,-14,145],[ 92,-28,140],[ 92,-56, 70],[ 100,-68, 32]], 0xef4444, 1.5); // M2 FR
      addWire([[-38,  0,145],[-92, 16,140],[-92, 52, 72],[-100, 62, 32]], 0xf97316, 1.5); // M3 BL
      addWire([[ 38,  0,145],[ 92, 16,140],[ 92, 52, 72],[ 100, 62, 32]], 0xf97316, 1.5); // M4 BR
      // S1 (intake_servo MG996R 360: -112,88,90) hugging left inner wall
      addWire([[-38, -6,146],[-92, 18,143],[-92, 68,112],[-106, 86, 92]], 0xeab308, 1.5);
      // S2 (chute_servo MG996R 180 dual-linkage: -35,-118,203)
      addWire([[-22,-48,147],[-32,-84,158],[-35,-112,188]], 0xeab308, 1.5);
      // S3 (flag_servo MG996R 180: -86,-114,169)
      addWire([[-38,-44,146],[-84,-68,150],[-86,-106,168]], 0xeab308, 1.5);
      // S4 (winch_servo MG996R 360 + ratchet: +121,34,308) hugging right wall
      addWire([[ 38, -8,146],[ 92, 12,152],[ 92, 26,248],[ 96, 32,298],[114, 34,306]], 0xfacc15, 1.6);
      // S5 (hook_servo MG996R 360 bar-trolley dynamic cable!)
      s5WireMesh = new THREE.Mesh(new THREE.BufferGeometry(), wireMat(0xfacc15));
      wireGroup.add(s5WireMesh);
      updateS5Wire(0);
      // Optional TCS34725 color sensor I2C wire
      addWire([[0, 2, 145], [0, 20, 140], [0, 30, 128]], 0x0ea5e9, 1.3);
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
          gateA += Math.sign(tg - gateA) * Math.min(Math.abs(tg - gateA), dt * 2.8);
          gateP.rotation.x = gateA;
          need = true;
        }
      }
      if (isAdv && parts.link_lo) {
        const tf = flagAnimOn ? (76 * Math.PI / 180) : 0;
        if (Math.abs(tf - flagA) > 1e-3) {
          flagA += Math.sign(tf - flagA) * Math.min(Math.abs(tf - flagA), dt * 1.8);
          linkLoP.rotation.x = flagA;
          linkHiP.rotation.x = flagA;
          // Pure circular translation keeps flag 100% vertical!
          flagHeadP.position.set(0, -ARM_L * Math.sin(flagA), ARM_L * (Math.cos(flagA) - 1));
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
        const s = +climb.value; // 0..120 mm: 1-way belt winds onto ratchet winch, pulling chassis UP off floor!
        root.position.y = s; // in Three.js world Y = CAD Z (robot lifts UP off floor!)
        for (const n of CAR) parts[n]?.position.set(0, 0, -s); // hooks stay locked on the 650mm bar!
        if (winchPiv) winchPiv.rotation.x = -(s / 75.4) * Math.PI * 2;
        if (beltMesh) {
          const baseH = 292.0;
          beltMesh.scale.z = Math.max(0.2, (baseH - s) / baseH);
          beltMesh.position.z = 330.0 * (1 - beltMesh.scale.z);
        }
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
      if (a === 'flagdemo') {
        flagAnimOn = !flagAnimOn;
        b.textContent = flagAnimOn ? 'Dựng tay cờ' : 'Thử cắm cờ';
        b.classList.toggle('active', flagAnimOn);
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
      if (a === 'legal' && legalBox) {
        legalBox.visible = !legalBox.visible;
        b.textContent = legalBox.visible ? 'Ẩn khung luật V4' : 'Khung luật 300×300×850';
        b.classList.toggle('active', legalBox.visible);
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
