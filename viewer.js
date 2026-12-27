// Upgraded interactive 3D viewer for Robot Advance V2 FAnRoC 2026–2027 (Full Luật V4 · Open-Source MIT)
(() => {
  const CAR = ['rack', 'rack_l', 'slide_in_r', 'slide_in_l', 'hook_r', 'hook_l', 'hook_latch_r', 'hook_latch_l', 'idler_r', 'idler_l', 'crossbar', 'drive_bracket', 'hook_servo', 'trolley_motor', 'trolley'];
  const MID = ['slide_mid_r', 'slide_mid_l'];
  const ROLL = [['roller', 'bands', 'axle', 'intake_gear_roller']];
  const AXIS = [0, -0.087347, 0.996178];

  const FORMEX5 = new Set(['deck', 'side_l', 'side_r']);
  const FORMEX3 = new Set(['ceiling', 'tier1_back', 'tier1_floor', 'tier1_front', 'tier1_guide_l', 'tier1_guide_r', 'hopper_back', 'hopper_floor', 'funnel_l', 'funnel_r', 'chute_servo_plate']);
  const PRINT3D = new Set(['bracket_fl', 'bracket_fr', 'bracket_bl', 'bracket_br', 'caster_mount_l', 'caster_mount_r', 'roller', 'intake_bracket', 'intake_gear_drive', 'intake_gear_roller', 'tier1_ramp', 'chute', 'chute_arm', 'chute_rod', 'chute_hinge_l', 'chute_hinge_r', 'link_lo', 'link_hi', 'holder', 'flag_sg90_mount', 'flag_jaw_l', 'flag_jaw_r', 'flag_pull_yoke', 'rack', 'rack_l', 'pinion', 'pinion_l', 'climb_gear_drive', 'climb_gear_driven', 'climb_ratchet_pawl', 'climb_ratchet_pawl_l', 'hook_r', 'hook_l', 'hook_latch_r', 'hook_latch_l', 'drive_bracket', 'climb_bracket', 'climb_bracket_l']);
  const XRAY_HIDE = new Set(['side_l', 'slide_out_l', 'slide_mid_l', 'slide_in_l', 'rack_l', 'wheel_fl', 'wheel_bl']);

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
    const isAdv = base === 'm/robot' || base === 'm/robot2w';
    const is2W = base === 'm/robot2w';
    const curAxis = is2W ? [0, -0.1738, 0.9848] : AXIS;
    if (el._cleanup) { el._cleanup(); el._cleanup = null; }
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
    // REUSE a single WebGLRenderer per viewer canvas (prevents WebGL context exhaustion & 3D lag when switching 4W <-> 2W!)
    let renderer = el._renderer;
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
      renderer.outputEncoding = THREE.sRGBEncoding;
      el._renderer = renderer;
    }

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
        spinners.push([piv, 1]); // +X rotation moves roller bottom (0,0,-R) toward +Y (pulling balls IN!)
      });
      // 36T drive gear on S1 servo (3.6:1 speed-up meshing with 10T roller gear: spins opposite at -1/3.6 speed)
      if (parts.intake_gear_drive) {
        const box = new THREE.Box3().setFromObject(parts.intake_gear_drive.children[0]);
        const local = root.worldToLocal(box.getCenter(new THREE.Vector3()));
        const piv = new THREE.Group();
        piv.position.copy(local);
        root.add(piv);
        root.remove(parts.intake_gear_drive);
        parts.intake_gear_drive.position.sub(local);
        piv.add(parts.intake_gear_drive);
        spinners.push([piv, -1 / 3.6]);
      }
    }

    // Pinion(s) + 1:1.67 climb reduction gear pair (12T -> 20T) turn smoothly in mesh with M1.5 240mm rack(s)
    let pin = null, pinL = null, climbDrivePin = null;
    if (parts.pinion) {
      const box = new THREE.Box3().setFromObject(parts.pinion.children[0]);
      const cc = root.worldToLocal(box.getCenter(new THREE.Vector3()));
      pin = new THREE.Group();
      pin.position.copy(cc);
      root.add(pin);
      root.remove(parts.pinion);
      parts.pinion.position.sub(cc);
      pin.add(parts.pinion);
      if (parts.climb_gear_driven) {
        root.remove(parts.climb_gear_driven);
        parts.climb_gear_driven.position.sub(cc);
        pin.add(parts.climb_gear_driven);
      }
    }
    if (parts.climb_gear_drive) {
      const box = new THREE.Box3().setFromObject(parts.climb_gear_drive.children[0]);
      const cc = root.worldToLocal(box.getCenter(new THREE.Vector3()));
      climbDrivePin = new THREE.Group();
      climbDrivePin.position.copy(cc);
      root.add(climbDrivePin);
      root.remove(parts.climb_gear_drive);
      parts.climb_gear_drive.position.sub(cc);
      climbDrivePin.add(parts.climb_gear_drive);
    }
    if (parts.pinion_l) {
      const box = new THREE.Box3().setFromObject(parts.pinion_l.children[0]);
      const cc = root.worldToLocal(box.getCenter(new THREE.Vector3()));
      pinL = new THREE.Group();
      pinL.position.copy(cc);
      root.add(pinL);
      root.remove(parts.pinion_l);
      parts.pinion_l.position.sub(cc);
      pinL.add(parts.pinion_l);
    }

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

    // Tier 1 gate pivot (Mega Tier 1 tall gate pivoted at Y=-111, Z=162)
    let gateP = null, gateOn = false, gateA = 0;
    if (parts.tier1_gate) {
      gateP = new THREE.Group();
      gateP.position.set(0, -111.0, 162.0);
      root.add(gateP);
      root.remove(parts.tier1_gate);
      parts.tier1_gate.position.set(0, 111.0, -162.0);
      gateP.add(parts.tier1_gate);
    }

    // 4-bar parallel flag arm:
    // - 4W (m/robot): clean single-piece Top-Collar Passive U-Fork + EVA pads (no small servo needed, no fake jaws!)
    // - 2W (m/robot2w): real blue SG90 servo right on holder opening BOTH hinged jaws (±36 deg) on steel M3 pins!
    let flagAnimOn = false, flagA = 0;
    const linkLoP = new THREE.Group(), linkHiP = new THREE.Group(), flagHeadP = new THREE.Group();
    const jawLP = new THREE.Group(), jawRP = new THREE.Group();
    const PIV_LO = is2W ? [-117.5, -123.8, 150.4] : [-117.5, -124.5, 168.0];
    const PIV_HI = is2W ? [-107.0, -127.3, 190.3] : [-107.0, -124.5, 208.0];
    const ARM_L = 225.0;
    const hasActiveJaws = !!(parts.flag_clamp_servo && parts.flag_jaw_l && parts.flag_jaw_r);
    if (isAdv && parts.link_lo && parts.link_hi && parts.holder) {
      linkLoP.position.set(...PIV_LO); root.add(linkLoP);
      root.remove(parts.link_lo); parts.link_lo.position.set(-PIV_LO[0], -PIV_LO[1], -PIV_LO[2]); linkLoP.add(parts.link_lo);
      linkHiP.position.set(...PIV_HI); root.add(linkHiP);
      root.remove(parts.link_hi); parts.link_hi.position.set(-PIV_HI[0], -PIV_HI[1], -PIV_HI[2]); linkHiP.add(parts.link_hi);
      root.add(flagHeadP);
      for (const fn of ['holder', 'flag_eva_pads', 'flag_sg90_mount', 'flag_clamp_servo', 'flag_pins', 'flag']) {
        if (!parts[fn]) continue;
        root.remove(parts[fn]);
        flagHeadP.add(parts[fn]);
      }
      if (hasActiveJaws) {
        const jy = is2W ? -159.9 : -141.0, jz = is2W ? 374.1 : 394.0;
        jawLP.position.set(-101.0, jy, jz); flagHeadP.add(jawLP);
        root.remove(parts.flag_jaw_l); parts.flag_jaw_l.position.set(101.0, -jy, -jz); jawLP.add(parts.flag_jaw_l);
        jawRP.position.set(-79.0, jy, jz); flagHeadP.add(jawRP);
        root.remove(parts.flag_jaw_r); parts.flag_jaw_r.position.set(79.0, -jy, -jz); jawRP.add(parts.flag_jaw_r);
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
      const hy = -15.6 + curAxis[1] * climbS;
      const hz = (is2W ? 426.0 : 438.0) + curAxis[2] * climbS;
      // Routed from raised ThingBot board (Z=222) up right wall -> across crossbar -> into hook_servo!
      const pts = [
        [ 38,   6, 222],
        [ 92,   6, 222],
        [ 92,  -4 + curAxis[1] * climbS * 0.5, 320 + curAxis[2] * climbS * 0.5],
        [ 86,   0 + curAxis[1] * climbS, 412 + curAxis[2] * climbS],
        [ 32,  -6 + curAxis[1] * climbS, 418 + curAxis[2] * climbS],
        [  0,  hy, hz],
      ];
      s5WireMesh.geometry.dispose();
      s5WireMesh.geometry = buildTube(pts, 1.5);
    };
    if (isAdv) {
      wireGroup = new THREE.Group();
      const addWire = (pts, col, r = 1.6) => wireGroup.add(new THREE.Mesh(buildTube(pts, r), wireMat(col)));
      // Power (+7.4V red & GND black): 2x18650 battery on top shelf (0,72,226) -> power_switch -> ThingBot board (0,12,222)
      addWire([[-36, 72,224],[-92, 40,220],[-92,-76, 65]], 0xdc2626, 2.2);
      addWire([[-92,-76, 65],[-92,-30,150],[-92,  0,220],[-38, 10,222]], 0xdc2626, 2.2);
      addWire([[-30, 72,222],[-36, 40,222],[-36, 16,222]], 0x111827, 2.2);
      // PS2 6-pin ribbon: raised board (+38,16,223) -> receiver (+58,16,223)
      addWire([[38,16,223],[48,16,223],[58,16,223]], 0x2563eb, 2.0);
      // M1..M4 + S1..S5 wiring tailored cleanly to 4W Mecanum vs 2W Dual-Rack!
      if (is2W) {
        // 2W: M1/M2 rear drive TT, M3 front roller TT, M4 top trolley TT (dynamic!)
        addWire([[-38, 22,221],[-92,  34,215],[-92, 58, 90],[-100, 62, 32]], 0xef4444, 1.5);
        addWire([[ 38, 22,221],[ 92,  34,215],[ 92, 58, 90],[ 100, 62, 32]], 0xef4444, 1.5);
        addWire([[ 38, -2,222],[ 92,-46,210],[ 96,-106,120],[114,-126, 88]], 0xf97316, 1.6); // M3 front roller TT
        // S1 chute, S2 flag arm, S3 dedicated blue SG90 on holder, S4 left rack MG996R, S5 right rack MG996R
        addWire([[-22, -4,222],[-32,-68,218],[-35,-112,205]], 0xeab308, 1.5);
        addWire([[-38, -2,222],[-88,-68,210],[-86,-106,174]], 0xeab308, 1.5);
        addWire([[-38, 16,222],[-92, 24,228],[-96, 36,300],[-120, 38,324]], 0xfacc15, 1.6); // S4 left rack
        addWire([[ 38, 16,222],[ 92, 24,228],[ 96, 36,300],[ 120, 38,324]], 0xfacc15, 1.6); // S5 right rack
      } else {
        // 4W Mecanum: M1..M4 4x DC TT wheels
        addWire([[-38,  8,221],[-92, -18,215],[-92,-62, 90],[-100,-68, 32]], 0xef4444, 1.5);
        addWire([[ 38,  8,221],[ 92, -18,215],[ 92,-62, 90],[ 100,-68, 32]], 0xef4444, 1.5);
        addWire([[-38, 22,221],[-92,  34,215],[-92, 58, 90],[-100, 62, 32]], 0xf97316, 1.5);
        addWire([[ 38, 22,221],[ 92,  34,215],[ 92, 58, 90],[ 100, 62, 32]], 0xf97316, 1.5);
        addWire([[ 38, -2,222],[ 92,-46,210],[ 96,-106,120],[112,-124, 88]], 0xeab308, 1.5);
        addWire([[-22, -4,222],[-32,-68,218],[-35,-112,205]], 0xeab308, 1.5);
        addWire([[-38, -2,222],[-88,-68,210],[-86,-106,174]], 0xeab308, 1.5);
        addWire([[ 38, 16,222],[ 92, 24,228],[ 96, 36,300],[120, 38,324]], 0xfacc15, 1.6);
      }
      // S5 (hook_servo MG996R 360 bar-trolley dynamic cable!)
      s5WireMesh = new THREE.Mesh(new THREE.BufferGeometry(), wireMat(0xfacc15));
      wireGroup.add(s5WireMesh);
      updateS5Wire(0);
      // Optional TCS34725 color sensor I2C wire (front intake mouth)
      addWire([[0, 0, 222], [0, -64, 214], [0, -110, 174]], 0x0ea5e9, 1.3);
      root.add(wireGroup);
    }

    let spin = 0, xrayOn = false, activeFilter = 'all', selectedPart = null, need = true, last = 0;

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

    let rafId = 0, alive = true, inView = true;
    const visIO = new IntersectionObserver(es => { inView = es[0].isIntersecting; if (inView) need = true; }, { threshold: 0.01 });
    visIO.observe(el);
    const loop = t => {
      if (!alive) return;
      rafId = requestAnimationFrame(loop);
      if (!inView || document.hidden) { last = t; return; }
      const dt = Math.min(0.05, (t - last) / 1000 || 0);
      last = t;
      if (spin !== 0) {
        for (const [p, s] of spinners) p.rotation.x += s * spin * dt * 6.0;
        need = true;
      }
      if (isAdv && parts.link_lo) {
        const tf = flagAnimOn ? ((hasActiveJaws ? 102 : 88) * Math.PI / 180) : 0;
        if (Math.abs(tf - flagA) > 1e-3) {
          flagA += Math.sign(tf - flagA) * Math.min(Math.abs(tf - flagA), dt * 2.0);
          const armA = Math.min(flagA, 88 * Math.PI / 180);
          linkLoP.rotation.x = armA;
          linkHiP.rotation.x = armA;
          flagHeadP.position.set(0, -ARM_L * Math.sin(armA), ARM_L * (Math.cos(armA) - 1));
          if (hasActiveJaws) {
            const jawT = Math.max(0, (flagA - 88 * Math.PI / 180) / (14 * Math.PI / 180));
            const jawRad = jawT * (36 * Math.PI / 180);
            jawLP.rotation.z = -jawRad;
            jawRP.rotation.z = jawRad;
          }
          need = true;
        }
      }
      if (controls.update()) need = true;
      if (need) { renderer.render(scene, camera); need = false; }
    };
    rafId = requestAnimationFrame(loop);
    if (msg) msg.style.display = 'none';

    const climb = el.querySelector('#climb');
    const onClimb = () => {
      const s = +climb.value;
      for (const n of CAR) parts[n]?.position.set(0, curAxis[1] * s, curAxis[2] * s);
      for (const n of MID) parts[n]?.position.set(0, curAxis[1] * s / 2, curAxis[2] * s / 2);
      if (pin) pin.rotation.y = (s / 56.5) * Math.PI * 2;
      if (climbDrivePin) climbDrivePin.rotation.y = -(s / 56.5) * Math.PI * 2 * (20 / 12);
      if (pinL) pinL.rotation.y = -(s / 56.5) * Math.PI * 2;
      updateS5Wire(s);
      need = true;
    };
    if (climb) { climb.value = 0; climb.addEventListener('input', onClimb); }

    const onClick = e => {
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
        spin = spin === 1 ? 0 : 1;
        b.textContent = spin === 1 ? 'Dừng hút bóng' : 'Hút bóng (S1)';
        b.classList.toggle('active', spin === 1);
        const revBtn = el.querySelector('button[data-act="outtake"]');
        if (revBtn) { revBtn.textContent = 'Nhả bóng (Đảo S1)'; revBtn.classList.remove('active'); }
      }
      if (a === 'outtake') {
        spin = spin === -1 ? 0 : -1;
        b.textContent = spin === -1 ? 'Dừng nhả bóng' : 'Nhả bóng (Đảo S1)';
        b.classList.toggle('active', spin === -1);
        const inBtn = el.querySelector('button[data-act="spin"]');
        if (inBtn) { inBtn.textContent = 'Hút bóng (S1)'; inBtn.classList.remove('active'); }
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
    };
    el.addEventListener('click', onClick);

    const mo = new MutationObserver(() => { scene.background = bg(); need = true; });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    el._fit = fit;
    el._cleanup = () => {
      alive = false;
      cancelAnimationFrame(rafId);
      visIO.disconnect();
      if (climb) climb.removeEventListener('input', onClimb);
      el.removeEventListener('click', onClick);
      mo.disconnect();
      controls.dispose();
      // Dispose geometries & materials ONLY; keep el._renderer alive to prevent WebGL context loss!
      scene.traverse(o => {
        if (o.isMesh) { o.geometry?.dispose(); o.material?.dispose(); }
      });
    };
  }

  window.switchAdvVariant = (modelPath) => {
    const el = document.getElementById('v-robot');
    if (!el || el.dataset.model === modelPath) return;
    el.dataset.model = modelPath;
    const msg = el.querySelector('.vmsg');
    if (msg) { msg.style.display = 'grid'; msg.textContent = 'Đang chuyển phiên bản 3D…'; }
    build(el);
  };

  const ensureBuild = el => {
    if (el._built) { if (el._fit) el._fit(); return; }
    el._built = true;
    build(el);
  };
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { io.unobserve(e.target); ensureBuild(e.target); }
  }), { rootMargin: '300px' });
  document.querySelectorAll('.viewer').forEach(v => { v._ensureBuild = () => ensureBuild(v); io.observe(v); });
})();
