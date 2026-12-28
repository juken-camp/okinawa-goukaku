// 既存の効果音。利用者がオンにした時だけ AudioContext を起動する。
export const FX = (() => {
  let ctx = null,
    master = null;
  const api = { enabled: false };

  function ensure() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx || ctx.state === 'closed') {
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 20;
      comp.ratio.value = 6;
      master = ctx.createGain();
      master.gain.value = 0.45;
      master.connect(comp);
      comp.connect(ctx.destination);
    }
    return ctx;
  }
  /* 単音（オシレーター） */
  function tone(o) {
    const t0 = ctx.currentTime + (o.at || 0);
    const dur = o.dur || 0.15;
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), t0 + dur);
    const g = ctx.createGain();
    const v = o.vol != null ? o.vol : 0.25;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }
  /* ノイズ（フィルター付き） */
  function noise(o) {
    const t0 = ctx.currentTime + (o.at || 0);
    const dur = o.dur || 0.12;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = o.ftype || 'bandpass';
    f.frequency.setValueAtTime(o.f || 2000, t0);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur);
    f.Q.value = o.q || 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.2, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  const S = {
    /* 汎用タップ：管制卓のキー音 */
    tap() {
      tone({ f: 1150, f2: 900, type: 'triangle', dur: 0.05, vol: 0.13 });
      noise({ f: 4200, dur: 0.03, vol: 0.05, q: 2 });
    },
    /* スライダー：値に応じて音程が上がる（チャージ感の核） */
    tick(r) {
      tone({ f: 520 + Math.max(0, Math.min(1, r)) * 1040, type: 'square', dur: 0.03, vol: 0.07 });
    },
    /* 成績ライン突破：段階が上がるほど和音も高くなる */
    milestone(level) {
      const root = [0, 0, 659, 784, 988, 1174][Math.max(0, Math.min(5, level))] || 659;
      [1, 1.25, 1.5].forEach((m, i) =>
        tone({
          f: root * m,
          type: i === 0 ? 'square' : 'triangle',
          dur: 0.16 + i * 0.05,
          vol: 0.12,
          at: i * 0.055,
        })
      );
      noise({ f: 5200 + level * 420, dur: 0.2, vol: 0.035, at: 0.1 });
    },
    /* 満点チャージ */
    max() {
      tone({ f: 1318, type: 'triangle', dur: 0.09, vol: 0.2 });
      tone({ f: 1760, type: 'triangle', dur: 0.18, vol: 0.2, at: 0.07 });
      noise({ f: 6000, dur: 0.2, vol: 0.06, at: 0.07 });
    },
    /* 評定5 */
    five() {
      tone({ f: 1568, type: 'triangle', dur: 0.08, vol: 0.13 });
      tone({ f: 2093, type: 'triangle', dur: 0.12, vol: 0.11, at: 0.06 });
    },
    /* 志望校ロックオン：ソナーピング＋確認チャープ */
    lock() {
      tone({ f: 1500, f2: 1420, dur: 0.22, vol: 0.2 });
      tone({ f: 1500, f2: 1420, dur: 0.3, vol: 0.07, at: 0.18 });
      tone({ f: 880, type: 'square', dur: 0.06, vol: 0.16, at: 0.12 });
      tone({ f: 1320, type: 'square', dur: 0.1, vol: 0.16, at: 0.19 });
    },
    /* シーン移動 */
    whoosh() {
      noise({ f: 600, f2: 2600, dur: 0.28, vol: 0.15, q: 1.2 });
    },
    back() {
      noise({ f: 2400, f2: 500, dur: 0.24, vol: 0.12, q: 1.2 });
    },
    /* FXモード起動音 */
    powerOn() {
      tone({ f: 220, f2: 880, type: 'sawtooth', dur: 0.4, vol: 0.11 });
      tone({ f: 659, type: 'triangle', dur: 0.18, vol: 0.15, at: 0.32 });
      tone({ f: 880, type: 'triangle', dur: 0.22, vol: 0.15, at: 0.4 });
      tone({ f: 1318, type: 'triangle', dur: 0.4, vol: 0.13, at: 0.48 });
      noise({ f: 5000, dur: 0.3, vol: 0.05, at: 0.42 });
    },
    /* ミッション開始 */
    launch() {
      tone({ f: 180, f2: 720, type: 'sawtooth', dur: 0.35, vol: 0.13 });
      noise({ f: 900, f2: 3200, dur: 0.4, vol: 0.11 });
    },
    clear() {
      tone({ f: 900, f2: 300, type: 'triangle', dur: 0.18, vol: 0.14 });
    },
    err() {
      tone({ f: 150, type: 'square', dur: 0.09, vol: 0.15 });
      tone({ f: 110, type: 'square', dur: 0.14, vol: 0.15, at: 0.11 });
    },
    /* 一括入力：9教科ラチェット（数字が大きいほど高音） */
    ratchet(n) {
      for (let i = 0; i < 9; i++)
        tone({ f: 480 + i * 95 + n * 45, type: 'square', dur: 0.035, vol: 0.08, at: i * 0.03 });
    },
    /* オール5 */
    perfect() {
      [1046, 1318, 1568, 2093].forEach((f, i) =>
        tone({ f, type: 'triangle', dur: 0.22, vol: 0.15, at: 0.02 + i * 0.07 })
      );
      noise({ f: 7000, dur: 0.35, vol: 0.06, at: 0.2 });
    },
    /* スキャン */
    scanStart() {
      noise({ f: 400, f2: 2800, dur: 0.4, vol: 0.13 });
      tone({ f: 1240, f2: 1180, dur: 0.2, vol: 0.13, at: 0.1 });
    },
    scanPing(hi) {
      tone({ f: hi ? 1680 : 1240, f2: hi ? 1600 : 1180, dur: 0.16, vol: 0.11 });
    },
    count(n) {
      const f = [0, 1174, 932, 784][n] || 784;
      tone({ f, type: 'square', dur: 0.1, vol: 0.17 });
      tone({ f: f * 1.005, type: 'triangle', dur: 0.12, vol: 0.09 });
    },
    /* スタンプ着弾：低音ドロップ＋衝撃ノイズ */
    stamp() {
      tone({ f: 170, f2: 50, dur: 0.22, vol: 0.5 });
      noise({ ftype: 'lowpass', f: 900, dur: 0.12, vol: 0.32 });
      noise({ f: 220, dur: 0.06, vol: 0.18, q: 0.7 });
    },
    /* 判定ランク別ファンファーレ */
    fanfare(rank) {
      if (rank === 'A') {
        [
          [523, 0],
          [659, 0.09],
          [784, 0.18],
          [1046, 0.27],
        ].forEach(([f, at]) => {
          tone({ f, type: 'square', dur: 0.16, vol: 0.11, at });
          tone({ f: f * 2, type: 'triangle', dur: 0.16, vol: 0.07, at });
        });
        [1046, 1318, 1568].forEach((f) => tone({ f, type: 'triangle', dur: 0.7, vol: 0.09, at: 0.4 }));
        noise({ f: 8000, dur: 0.6, vol: 0.05, at: 0.4 });
      } else if (rank === 'B') {
        [
          [587, 0],
          [740, 0.1],
          [880, 0.2],
        ].forEach(([f, at]) => tone({ f, type: 'triangle', dur: 0.2, vol: 0.14, at }));
        tone({ f: 1174, type: 'triangle', dur: 0.45, vol: 0.11, at: 0.3 });
      } else if (rank === 'C') {
        tone({ f: 660, type: 'triangle', dur: 0.18, vol: 0.14 });
        tone({ f: 784, type: 'triangle', dur: 0.3, vol: 0.12, at: 0.16 });
      } else {
        /* D/E：落胆させない「ここからだ」の上昇モチーフ */
        tone({ f: 330, type: 'triangle', dur: 0.22, vol: 0.15 });
        tone({ f: 392, type: 'triangle', dur: 0.22, vol: 0.14, at: 0.2 });
        tone({ f: 523, type: 'triangle', dur: 0.42, vol: 0.14, at: 0.4 });
      }
    },
    /* AA／AAA専用：Aファンファーレとは別の“上位解放”サウンド */
    achievement(level) {
      const notes = level >= 3 ? [523, 659, 784, 1046, 1318, 1568] : [587, 740, 880, 1174, 1480];
      notes.forEach((f, i) => {
        tone({ f, type: 'triangle', dur: 0.22, vol: 0.14, at: i * 0.075 });
        if (level >= 3) tone({ f: f * 2, type: 'sine', dur: 0.24, vol: 0.055, at: i * 0.075 });
      });
      const chord = level >= 3 ? [1046, 1318, 1568, 2093] : [880, 1174, 1480];
      chord.forEach((f) =>
        tone({ f, type: 'triangle', dur: level >= 3 ? 0.95 : 0.68, vol: 0.085, at: 0.43 })
      );
      noise({ f: 8500, dur: 0.72, vol: 0.055, at: 0.38 });
    },
    copy() {
      tone({ f: 1174, type: 'triangle', dur: 0.07, vol: 0.15 });
      tone({ f: 1760, type: 'triangle', dur: 0.12, vol: 0.15, at: 0.07 });
    },
  };

  api.ensure = () => {
    try {
      const c = ensure();
      if (c && c.state !== 'running' && c.resume) {
        const resumed = c.resume();
        if (resumed && resumed.catch) resumed.catch(() => {});
      }
    } catch (e) {}
  };
  api.play = (name, ...args) => {
    if (!api.enabled) return;
    try {
      const c = ensure();
      if (!c) return;
      const playNow = () => {
        if (!api.enabled || ctx !== c || c.state !== 'running') return;
        try {
          (S[name] || function () {})(...args);
        } catch (e) {}
      };
      if (c.state === 'running') playNow();
      else if (c.resume) {
        const resumed = c.resume();
        if (resumed && resumed.then) resumed.then(playNow).catch(() => {});
      }
    } catch (e) {}
  };
  return api;
})();
