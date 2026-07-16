/* ============================================================
   QA Automation ROI — interactivity
   Zero dependencies. rAF + IntersectionObserver only.
   Cost model is intentionally conservative (honesty sells):
   - only `pct` of cases are automated (default 80%)
   - maintenance overhead = 15% of manual hours, forever
   - upfront scripting = automated cases × 0.5 hr each
   ============================================================ */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const MAINT_SHARE = 0.17;         // suite maintenance as share of manual hours (upper-middle of the honest 10-20% range)
  const FRAMEWORK_HOURS = 80;       // SAMPLE DATA — fixed one-time build: harness, CI wiring, page objects, before test #1.
                                    // This fixed cost is why a BIGGER suite pays back FASTER (it spreads further) — and why
                                    // break-even now responds to suite size, not just to test speed and automation %.
  const SCRIPT_HRS_PER_CASE = 0.5;  // SAMPLE DATA — ~30 min to script one automated test case (on top of the framework)
  const AUTO_RUN_MIN = 30;          // SAMPLE DATA — automated full-regression runtime (minutes)
  const RUNNER_SECS = 28;           // hero demo duration (the "28 seconds")
  // Manual regression hours are DERIVED from suite size × how long one manual test takes.
  // This couples cost and workload so a bigger suite can't fake "never pays off"; break-even
  // then responds to how SLOW your manual testing is (min/test) and to how much you automate (%).
  const manualHours = (s) => (s.cases * s.minPerTest) / 60;

  /* ---------------- state + pub/sub ---------------- */
  const state = {
    team: 3, rate: 50, releases: 4, cases: 500, minPerTest: 2, pct: 0.8, mode: "hrs",
  };
  const subscribers = [];
  const onState = (fn) => { subscribers.push(fn); fn(state); };
  const setState = (patch) => {
    Object.assign(state, patch);
    subscribers.forEach((fn) => fn(state));
  };

  const clampInt = (v, min, max, fallback) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };

  const fmt = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  const fmtMoney = (n) => "$" + fmt(n);

  /* derived numbers used across sections */
  const derive = (s) => {
    const hrs = manualHours(s);
    const annualManualHrs = hrs * s.releases * 12;
    const savedHrs = Math.max(0, Math.round(annualManualHrs * (s.pct - MAINT_SHARE)));
    const savedCost = savedHrs * s.rate;
    const upfront = Math.round((FRAMEWORK_HOURS + s.cases * s.pct * SCRIPT_HRS_PER_CASE) * s.rate);
    const perReleaseManualCost = hrs * s.rate;
    const perReleaseAutoCost = perReleaseManualCost * (MAINT_SHARE + (1 - s.pct));
    const savePerRelease = perReleaseManualCost - perReleaseAutoCost;
    const breakEvenRelease = savePerRelease > 0 ? Math.ceil(upfront / savePerRelease) : Infinity;
    return { hrs, annualManualHrs, savedHrs, savedCost, upfront, perReleaseManualCost, perReleaseAutoCost, savePerRelease, breakEvenRelease };
  };

  /* ---------------- personalization inputs ----------------
     input event: apply only fully in-bounds values (typing "5" en route to
     "5000" must not snap the page to the minimum); blur: clamp + write back
     so the field and the model can never disagree. */
  const inputs = {
    team: $("#in-team"), rate: $("#in-rate"), releases: $("#in-releases"),
    cases: $("#in-cases"),
  };
  const bounds = {
    team: [1, 100, 3], rate: [10, 500, 50], releases: [1, 60, 4],
    cases: [20, 20000, 500],
  };
  Object.entries(inputs).forEach(([key, el]) => {
    const [min, max, fb] = bounds[key];
    el.addEventListener("input", () => {
      const n = parseInt(el.value, 10);
      if (Number.isFinite(n) && n >= min && n <= max) setState({ [key]: n });
    });
    el.addEventListener("change", () => {
      const clamped = clampInt(el.value, min, max, fb);
      el.value = String(clamped);
      setState({ [key]: clamped });
    });
  });

  // Workload input with an hrs <-> min/test toggle. minPerTest stays CANONICAL and
  // manualHours = cases*minPerTest/60 ALWAYS — so the two views can never diverge into
  // the "huge suite, tiny hours" inconsistency that used to fake "never pays off".
  const workloadInput = $("#in-workload");
  const wlBounds = { hrs: [1, 400], min: [0.5, 15] };
  const readWorkload = (commit) => {
    const [lo, hi] = wlBounds[state.mode];
    let v = parseFloat(workloadInput.value);
    if (!Number.isFinite(v)) { if (commit) syncWorkload(); return; }
    if (commit) v = Math.min(hi, Math.max(lo, v));
    else if (v < lo || v > hi) return; // live: ignore out-of-range mid-typing
    const minPerTest = state.mode === "hrs" ? (v * 60) / state.cases : v;
    setState({ minPerTest });
    if (commit) syncWorkload();
  };
  workloadInput.addEventListener("input", () => readWorkload(false));
  workloadInput.addEventListener("change", () => readWorkload(true));

  function syncWorkload() {
    if (state.mode === "hrs") {
      workloadInput.value = String(Math.max(1, Math.round(manualHours(state))));
      workloadInput.step = "1";
    } else {
      workloadInput.value = String(Math.round(state.minPerTest * 2) / 2);
      workloadInput.step = "0.5";
    }
    const [lo, hi] = wlBounds[state.mode];
    workloadInput.min = String(lo); workloadInput.max = String(hi);
    $$(".wl-btn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === state.mode)));
  }
  $$(".wl-btn").forEach((btn) => btn.addEventListener("click", () => {
    if (btn.dataset.mode !== state.mode) { state.mode = btn.dataset.mode; syncWorkload(); }
  }));
  // when cases changes in hrs mode, the shown hours must follow (unless the user is typing in it)
  onState(() => { if (document.activeElement !== workloadInput) syncWorkload(); });
  $("#inputs-form").addEventListener("submit", (e) => e.preventDefault());

  const pctSlider = $("#in-pct");
  pctSlider.addEventListener("input", () => {
    setState({ pct: parseInt(pctSlider.value, 10) / 100 });
    $("#pct-val").textContent = pctSlider.value + "%";
    $("#calc-pct-label").textContent = pctSlider.value + "%";
  });

  /* ---------------- shared stat spans ---------------- */
  $("#hero-runtime").textContent = `${RUNNER_SECS} seconds`; // single source: RUNNER_SECS
  onState((s) => {
    const hrs = manualHours(s);
    $$(".stat-hours-release").forEach((el) => (el.textContent = `${fmt(hrs)} hrs`));
    $$(".stat-hours-month").forEach((el) => (el.textContent = `${fmt(hrs * s.releases)} hrs`));
    $$(".stat-cases").forEach((el) => (el.textContent = fmt(s.cases)));
    const dh = $("#derived-alt");
    if (dh) dh.textContent = s.mode === "hrs"
      ? `${String(Math.round(s.minPerTest * 10) / 10)} min/test`
      : `${fmt(Math.round(hrs))} hrs/release`;
    // SAMPLE DATA — step weights of a typical manual cycle (sum = 1.00)
    const weights = [0.33, 0.44, 0.10, 0.13];
    $$(".timeline-step .step-time").forEach((el, i) => {
      const h = (hrs * weights[i]).toFixed(1).replace(/\.0$/, "");
      el.textContent = i === 0 ? `~${h} hrs / release` : `~${h} hrs`;
    });
  });

  /* ---------------- 1. hero test runner ---------------- */
  // SAMPLE DATA — realistic spec names for the streaming log
  const SPEC_AREAS = ["auth", "checkout", "search", "cart", "profile", "admin", "billing", "reports", "api", "onboarding", "settings", "inventory", "orders", "payments", "notifications"];
  const SPEC_ACTIONS = ["renders", "validates input on", "persists", "rejects invalid", "sorts", "filters", "paginates", "recovers after error in", "authorizes", "exports", "updates", "deletes from", "deep-links into", "localizes", "audits"];
  const specName = (i) => {
    const a = SPEC_AREAS[i % SPEC_AREAS.length];
    const b = SPEC_ACTIONS[(i * 7 + 3) % SPEC_ACTIONS.length];
    return `${a}/${a}-${(i % 97) + 1}.spec.js › ${b} ${a}`;
  };

  const runnerLog = $("#runner-log");
  const runnerCounter = $("#runner-counter");
  const runnerTimer = $("#runner-timer");
  const runnerAnnounce = $("#runner-announce");
  const replayBtn = $("#replay-btn");
  const MAX_ROWS = 11;
  let runnerRAF = null;

  const chime = (() => {
    let muted = true;
    let audioCtx = null; // one context, reused — Chrome caps concurrent contexts
    const btn = $("#mute-btn");
    btn.addEventListener("click", () => {
      muted = !muted;
      btn.setAttribute("aria-pressed", String(!muted));
      $(".mute-icon", btn).textContent = muted ? "🔇" : "🔊";
    });
    return () => {
      if (muted) return;
      try {
        audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.frequency.value = 880;
        g.gain.setValueAtTime(0.08, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.4);
        o.connect(g).connect(audioCtx.destination);
        o.start();
        o.stop(audioCtx.currentTime + 0.4);
      } catch { /* audio unavailable — chime is decorative */ }
    };
  })();

  function finishRun(total) {
    runnerCounter.textContent = `${fmt(total)} / ${fmt(total)} passed`;
    runnerTimer.textContent = `${RUNNER_SECS}.0s`;
    replayBtn.hidden = false;
    runnerAnnounce.textContent = `Simulated run complete: all ${fmt(total)} tests passed in ${RUNNER_SECS} seconds.`;
    chime();
  }

  function runSuite() {
    if (runnerRAF) cancelAnimationFrame(runnerRAF);
    const total = state.cases;
    runnerLog.innerHTML = "";
    runnerAnnounce.textContent = "";
    replayBtn.hidden = true;
    const t0 = performance.now();
    let shown = 0;

    if (REDUCED) { // no theater: final state immediately
      runnerLog.innerHTML = `<div class="run-row pass"><span class="run-status">✓</span><span class="run-name">full regression suite</span><span class="run-ms">${RUNNER_SECS}s</span></div>`;
      finishRun(total);
      return;
    }

    const frame = (now) => {
      const t = (now - t0) / 1000;
      const eased = Math.min(1, t / RUNNER_SECS);
      const done = Math.floor(eased * total);
      runnerCounter.textContent = `${fmt(done)} / ${fmt(total)} passed`;
      runnerTimer.textContent = t.toFixed(1) + "s";

      // stream at most ~14 visible rows/sec regardless of suite size
      const wantRows = Math.min(Math.floor(t * 14), total);
      while (shown < wantRows) {
        const row = document.createElement("div");
        row.className = "run-row pass";
        row.innerHTML = `<span class="run-status">✓</span><span class="run-name">${specName(shown)}</span><span class="run-ms">${(40 + ((shown * 37) % 900))}ms</span>`;
        runnerLog.appendChild(row);
        while (runnerLog.children.length > MAX_ROWS) runnerLog.firstChild.remove();
        shown++;
      }

      if (t < RUNNER_SECS) {
        runnerRAF = requestAnimationFrame(frame);
      } else {
        const doneRow = document.createElement("div");
        doneRow.className = "run-row pass";
        doneRow.innerHTML = `<span class="run-status">✓</span><span class="run-name"><strong>suite green — ship it</strong></span><span class="run-ms cursor"></span>`;
        runnerLog.appendChild(doneRow);
        while (runnerLog.children.length > MAX_ROWS) runnerLog.firstChild.remove();
        finishRun(total);
      }
    };
    runnerRAF = requestAnimationFrame(frame);
  }
  replayBtn.addEventListener("click", runSuite);

  // start once, when the hero runner scrolls into view
  const runnerOnce = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      runnerOnce.disconnect();
      runSuite();
    }
  }, { threshold: 0.4 });
  runnerOnce.observe($("#runner"));

  /* ---------------- 3. manual timeline reveal ---------------- */
  const stepObs = new IntersectionObserver((entries) => {
    entries.forEach((e) => e.isIntersecting && e.target.classList.add("lit"));
  }, { threshold: 0.35 });
  $$("[data-step]").forEach((el) => stepObs.observe(el));

  /* ---------------- 4. the race ----------------
     Re-runs on personalization changes (post-first-view) and pauses when
     scrolled out of view; restarting keeps every number derived from the
     CURRENT state instead of a stale capture. */
  const manualBar = $("#manual-bar");
  const autoBar = $("#auto-bar");
  const manualStatus = $("#manual-lane-status");
  const autoStatus = $("#auto-lane-status");
  const raceCaption = $("#race-caption");
  let raceRAF = null;
  let raceSeen = false;
  let raceVisible = false;

  function runRace() {
    if (raceRAF) cancelAnimationFrame(raceRAF);
    const AUTO_LAP_SECS = 2.2;                       // one automated suite pass, on screen
    const stateHours = manualHours(state);
    const ratio = (stateHours * 60) / AUTO_RUN_MIN;  // how many times faster automation is
    const manualSecs = AUTO_LAP_SECS * ratio;        // manual lane duration at the same scale

    if (REDUCED) {
      const shownProgress = 0.14;
      manualBar.style.width = shownProgress * 100 + "%";
      autoBar.style.width = "100%";
      const manualTest = Math.round(state.cases * shownProgress);
      const autoLaps = Math.max(1, Math.round(shownProgress * ratio)); // laps completed in the SAME elapsed time
      manualStatus.textContent = `test ${fmt(manualTest)} of ${fmt(state.cases)}`;
      autoStatus.textContent = `finished the full suite ×${autoLaps} in that time`;
      raceCaption.textContent = `automation runs the suite ~${Math.round(ratio)}× faster (${AUTO_RUN_MIN} min vs ${fmt(stateHours)} hrs)`;
      return;
    }

    const t0 = performance.now();
    let stallUntil = 0;
    let stalledTotal = 0;

    const frame = (now) => {
      const t = (now - t0) / 1000;

      // manual lane: crawls, with human micro-pauses
      let mt = t - stalledTotal;
      if (now < stallUntil) {
        mt = manualBar._mt ?? mt; // frozen during a stall
      } else if (Math.random() < 0.004) {
        stallUntil = now + 600 + Math.random() * 1200; // coffee, Slack, "wait, what was I testing?"
        stalledTotal += (stallUntil - now) / 1000;
      }
      manualBar._mt = mt;
      const mProg = Math.min(1, mt / manualSecs);
      manualBar.style.width = (mProg * 100).toFixed(2) + "%";
      manualStatus.textContent = `test ${fmt(Math.round(mProg * state.cases))} of ${fmt(state.cases)}`;

      // automated lane: laps forever
      const lap = Math.floor(t / AUTO_LAP_SECS);
      const lapProg = (t % AUTO_LAP_SECS) / AUTO_LAP_SECS;
      autoBar.style.width = (lapProg * 100).toFixed(2) + "%";
      autoStatus.textContent = lap === 0 ? "running…" : `finished ×${lap} — running again`;

      if (lap > 0) {
        raceCaption.textContent = `the suite has finished ${lap}× while manual is on test ${fmt(Math.round(mProg * state.cases))}`;
      }
      if (mProg < 1) {
        raceRAF = requestAnimationFrame(frame);
      } else {
        raceCaption.textContent = `manual finally done — automation finished ${Math.floor(t / AUTO_LAP_SECS)}× in the meantime`;
      }
    };
    raceRAF = requestAnimationFrame(frame);
  }

  const raceObs = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      raceVisible = e.isIntersecting;
      if (e.isIntersecting) {
        raceSeen = true;
        runRace();
      } else if (raceRAF) {
        cancelAnimationFrame(raceRAF); // no offscreen frame burning
        raceRAF = null;
      }
    });
  }, { threshold: 0.5 });
  raceObs.observe($("#race-track"));

  onState(() => { if (raceSeen && (raceVisible || REDUCED)) runRace(); });

  /* ---------------- 5. pipeline scrollytelling ---------------- */
  const stages = $$(".pipe-stage");
  const annotation = $("#pipe-annotation");
  const sentinels = $$(".pipe-sentinel");
  let annotationTimer = null;
  function setPipelineStage(target) {
    const idx = parseInt(target.dataset.stage, 10);
    stages.forEach((st, i) => {
      st.classList.toggle("active", i === idx);
      st.classList.toggle("done", i < idx);
    });
    sentinels.forEach((sn) => sn.classList.toggle("current", sn === target));
    clearTimeout(annotationTimer); // a fast scroll must not resurrect stale text
    annotation.style.opacity = "0";
    annotationTimer = setTimeout(() => {
      annotation.textContent = target.dataset.annotation;
      annotation.style.opacity = "1";
    }, 150);
  }
  // Center-line trigger: a thin band at viewport center means exactly one sentinel
  // is "active" at a time, so the stage tracks scroll in BOTH directions. (A plain
  // threshold observer never re-fired on scroll-up once a tall sentinel stayed visible.)
  const sentinelObs = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) setPipelineStage(e.target); });
  }, { rootMargin: "-45% 0px -45% 0px", threshold: 0 });
  sentinels.forEach((el) => sentinelObs.observe(el));

  /* ---------------- 6. bento cards: comparison is always visible (no tap-to-reveal) ---------------- */

  /* ---------------- 7. break-even chart ---------------- */
  const svg = $("#be-chart");
  const NS = "http://www.w3.org/2000/svg";
  const CHART = { w: 720, h: 360, padL: 64, padR: 96, padT: 24, padB: 40 };

  let chartModel = null; // latest scales for the hover layer
  const tip = $("#be-tip");

  function drawChart(s) {
    const d = derive(s);
    const releases = Math.max(8, Math.min(60, (Number.isFinite(d.breakEvenRelease) ? d.breakEvenRelease : 10) * 2));
    const manualAt = (n) => n * d.perReleaseManualCost;
    const autoAt = (n) => d.upfront + n * d.perReleaseAutoCost;
    const maxY = Math.max(manualAt(releases), autoAt(releases)) * 1.08;

    const X = (n) => CHART.padL + (n / releases) * (CHART.w - CHART.padL - CHART.padR);
    const Y = (v) => CHART.h - CHART.padB - (v / maxY) * (CHART.h - CHART.padT - CHART.padB);

    svg.innerHTML = "";
    tip.hidden = true; // model changed mid-hover: stale values must not linger
    const el = (tag, attrs, text) => {
      const node = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
      if (text != null) node.textContent = text;
      svg.appendChild(node);
      return node;
    };

    // recessive grid: 4 horizontal lines + y labels (whole dollars on small charts)
    const yLabel = (v) => (maxY < 20000 ? fmtMoney(Math.round(v)) : "$" + Math.round(v / 1000) + "k");
    for (let i = 0; i <= 4; i++) {
      const v = (maxY / 4) * i;
      el("line", { class: "be-grid", x1: CHART.padL, x2: CHART.w - CHART.padR, y1: Y(v), y2: Y(v), "stroke-dasharray": i === 0 ? "" : "3 5" });
      el("text", { class: "be-label", x: CHART.padL - 8, y: Y(v) + 4, "text-anchor": "end" }, yLabel(v));
    }
    // x labels: every quarter of the range
    for (let i = 0; i <= 4; i++) {
      const n = Math.round((releases / 4) * i);
      el("text", { class: "be-label", x: X(n), y: CHART.h - CHART.padB + 18, "text-anchor": "middle" }, n === 0 ? "release 0" : String(n));
    }

    const pts = (fn) => Array.from({ length: releases + 1 }, (_, n) => `${X(n)},${Y(fn(n))}`).join(" ");
    const manualLine = el("polyline", { class: "be-line be-line-manual", points: pts(manualAt) });
    const autoLine = el("polyline", { class: "be-line be-line-auto", points: pts(autoAt) });

    // direct labels at line ends (secondary encoding — identity is never color-alone)
    el("text", { class: "be-label", x: X(releases) + 6, y: Y(manualAt(releases)) + 4 }, "manual");
    el("text", { class: "be-label", x: X(releases) + 6, y: Y(autoAt(releases)) + 4 }, "automated");

    // crossover marker — three cases: in window, beyond window, never (the last
    // is unreachable while pct ≥ 40% > maintenance, but stays for model changes)
    const months = (d.breakEvenRelease / s.releases).toFixed(1).replace(/\.0$/, "");
    if (Number.isFinite(d.breakEvenRelease) && d.breakEvenRelease <= releases) {
      const bx = X(d.breakEvenRelease);
      const by = Y(manualAt(d.breakEvenRelease));
      el("circle", { class: "be-cross-ring", cx: bx, cy: by, r: 7 });
      el("circle", { class: "be-cross", cx: bx, cy: by, r: 4.5 });
      $("#be-callout").innerHTML =
        `break-even at release <strong>${d.breakEvenRelease}</strong> — about <strong>${months} month${months === "1" ? "" : "s"}</strong> at your cadence, then <strong>${fmtMoney(Math.round(d.savePerRelease))}</strong> recovered every release after.`;
    } else if (Number.isFinite(d.breakEvenRelease)) {
      $("#be-callout").innerHTML =
        `break-even at release <strong>${d.breakEvenRelease}</strong> — about <strong>${months} months</strong> at your cadence (beyond this chart), then <strong>${fmtMoney(Math.round(d.savePerRelease))}</strong> every release after. Slow payback is still payback.`;
    } else {
      $("#be-callout").textContent = "at these inputs automation doesn't pay back — rare, but honest math is honest.";
    }

    // draw-on-scroll: stroke-dashoffset animation
    [manualLine, autoLine].forEach((line) => {
      const len = line.getTotalLength();
      line.style.strokeDasharray = String(len);
      line.style.strokeDashoffset = String(len);
    });

    chartModel = { releases, manualAt, autoAt, X, Y };
  }

  /* hover layer: nearest-release tooltip + guide line (pointer + touch) */
  svg.addEventListener("pointermove", (ev) => {
    if (!chartModel) return;
    const { releases, manualAt, autoAt, X, Y } = chartModel;
    const rect = svg.getBoundingClientRect();
    const vx = ((ev.clientX - rect.left) / rect.width) * CHART.w;
    const span = CHART.w - CHART.padL - CHART.padR;
    const n = Math.round(Math.min(1, Math.max(0, (vx - CHART.padL) / span)) * releases);

    let guide = $(".be-guide", svg);
    if (!guide) {
      guide = document.createElementNS(NS, "line");
      guide.setAttribute("class", "be-guide");
      svg.appendChild(guide);
    }
    guide.setAttribute("x1", X(n)); guide.setAttribute("x2", X(n));
    guide.setAttribute("y1", CHART.padT); guide.setAttribute("y2", CHART.h - CHART.padB);

    tip.hidden = false;
    tip.innerHTML = `release ${n}<br><span class="tip-manual">manual ${fmtMoney(manualAt(n))}</span><br><span class="tip-auto">automated ${fmtMoney(autoAt(n))}</span>`;
    const px = (X(n) / CHART.w) * rect.width + (rect.left - svg.parentElement.getBoundingClientRect().left);
    const py = (Y(Math.max(manualAt(n), autoAt(n))) / CHART.h) * rect.height + (rect.top - svg.parentElement.getBoundingClientRect().top);
    tip.style.left = px + "px";
    tip.style.top = py + "px";
  });
  svg.addEventListener("pointerleave", () => {
    tip.hidden = true;
    $(".be-guide", svg)?.remove();
  });

  const animateChart = (instant) => {
    $$(".be-line", svg).forEach((line, i) => {
      line.style.transition = (REDUCED || instant) ? "none" : `stroke-dashoffset 1.6s ${i * 0.3}s ease-out`;
      line.style.strokeDashoffset = "0";
    });
  };
  const chartObs = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      chartObs.disconnect();
      animateChart(false);
    }
  }, { threshold: 0.4 });
  chartObs.observe(svg);

  let chartSeen = false;
  const chartSeenObs = new IntersectionObserver((entries) => {
    chartSeen = chartSeen || entries.some((e) => e.isIntersecting);
  });
  chartSeenObs.observe(svg);

  onState((s) => {
    drawChart(s);
    if (chartSeen) animateChart(true); // input tweaks update instantly; only first reveal animates
  });

  /* ---------------- 8. ROI calculator ---------------- */
  onState((s) => {
    const d = derive(s);
    $("#res-hours").textContent = fmt(d.savedHrs);
    $("#res-cost").textContent = fmtMoney(d.savedCost);
    const workdays = Math.round(d.savedHrs / 8);
    const engineerMonths = (d.savedHrs / 160).toFixed(1).replace(/\.0$/, "");
    const capacityPct = Math.min(100, Math.round((d.savedHrs / (s.team * 2080)) * 100)); // team's annual hours
    const buildHours = Math.round(FRAMEWORK_HOURS + s.cases * s.pct * SCRIPT_HRS_PER_CASE); // upfront in engineer-hours (framework + per-case)
    const buildWeeks = (buildHours / (s.team * 30)).toFixed(1).replace(/\.0$/, ""); // ~30 productive hrs/wk, split across the team
    $("#res-equiv").innerHTML =
      `That's <strong>${fmt(d.savedHrs)} hours</strong> = <strong>${fmt(workdays)} workdays</strong> = ` +
      `<strong>${engineerMonths} months</strong> of one engineer's time — about <strong>${capacityPct}%</strong> of your ` +
      `${s.team}-engineer team's annual capacity, reclaimed every year after maintenance. ` +
      `The upfront (~${fmtMoney(d.upfront)} ≈ ${fmt(buildHours)} engineer-hours) is a one-time build — roughly ` +
      `<strong>${buildWeeks} week${buildWeeks === "1" ? "" : "s"}</strong> split across your ${s.team} engineers.`;
    $("#closing-hours").textContent = fmt(d.savedHrs);
  });

  /* ---------------- 9. while-you've-been-reading ticker ---------------- */
  const mounted = Date.now();
  setInterval(() => {
    const secs = Math.floor((Date.now() - mounted) / 1000);
    const manualPerSec = state.cases / (manualHours(state) * 3600);
    const autoPerSec = state.cases / (AUTO_RUN_MIN * 60);
    const manualDone = manualPerSec * secs;
    $("#tick-seconds").textContent = secs === 1 ? "1 second" : `${fmt(secs)} seconds`;
    $("#tick-manual").textContent = manualDone < 10 ? manualDone.toFixed(1) : fmt(Math.round(manualDone));
    $("#tick-manual-s").textContent = manualDone.toFixed(1) === "1.0" ? "" : "s";
    $("#tick-auto").textContent = fmt(Math.round(autoPerSec * secs));
  }, 1000);

  /* ---------------- misc ---------------- */
  $("#yr").textContent = String(new Date().getFullYear());
})();
